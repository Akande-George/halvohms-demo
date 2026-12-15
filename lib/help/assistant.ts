/**
 * Halvo's "brain": finds the guide topic that best answers a typed question.
 *
 * It runs in the browser, uses only the guide topics (lib/help/topics.ts) and
 * cannot make anything up. Everything goes through answerQuestion(), so a real
 * AI assistant could replace this file later without changing the chat screen.
 *
 * How a topic is scored, in short:
 * 1. The question and each topic are cut into words: lower case, no punctuation,
 *    no small words ("how", "do", "the"), plurals and "-ing" endings trimmed,
 *    and words that mean the same thing merged ("invoice" counts as "bill").
 * 2. Each question word found in the topic earns points. A word in the title
 *    earns most, then the module, then the summary, then the steps. Rare words
 *    earn more than words that appear in many topics (like "patient").
 * 3. Topics that cover more of the question's words, and questions that cover
 *    the whole title, get a bonus. Signed in, topics the role cannot use lose some points.
 */
import { canUseTopic } from "./access";
import { QUESTION_PHRASES, SMALL_TALK, STOP_WORDS, SYNONYM_GROUPS } from "./assistant-words";
import { HELP_TOPICS } from "./topics";
import type { HelpTopic } from "./types";
import type { Who } from "@/lib/permissions";

export type SmallTalkKind = keyof typeof SMALL_TALK;

/** What Halvo says back. The chat screen turns this into words and buttons. */
export type HalvoReply =
  /** Found it: `topicId` is the answer, `relatedIds` are up to 3 other good matches */
  | { kind: "topic"; topicId: string; relatedIds: string[] }
  /** Nothing good enough: `nearIds` are up to 3 closest topics, maybe none */
  | { kind: "none"; nearIds: string[] }
  /** A greeting, thanks, "who are you" or "help" */
  | { kind: "smalltalk"; talk: SmallTalkKind };

// ─── Words ──────────────────────────────────────────────────────────────

/** Trim common English endings so "prescriptions" and "prescription" match. */
export function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us")) w = w.slice(0, -1);
  // "admitted" → "admitt" → "admit", "swapping" → "swapp" → "swap"
  if (/([^aeiouls])\1$/.test(w)) w = w.slice(0, -1);
  // "notice" and "notic(es)" become one word
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

/** Each stemmed synonym points at the first word of its group. */
const CANONICAL = new Map<string, string>();
for (const group of SYNONYM_GROUPS) {
  const head = stem(group[0]);
  for (const word of group) CANONICAL.set(stem(word), head);
}

/** Cut text into the words Halvo compares. "Record vital signs!" → ["record", "vital", "sign"]. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[''`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
    .map((w) => {
      const s = stem(w);
      return CANONICAL.get(s) ?? s;
    });
}

// ─── Topic index (built once) ───────────────────────────────────────────

/** How much a word is worth in each part of a topic. */
const FIELD_WEIGHT = { title: 6, module: 3, keywords: 3, summary: 2, steps: 1, goodToKnow: 0.5 } as const;
type Field = keyof typeof FIELD_WEIGHT;

interface IndexedTopic {
  topic: HelpTopic;
  fields: Record<Field, Set<string>>;
  titleWords: string[];
}

const INDEX: IndexedTopic[] = HELP_TOPICS.map((topic) => ({
  topic,
  titleWords: [...new Set(words(topic.title))],
  fields: {
    title: new Set(words(topic.title)),
    module: new Set(words(`${topic.module} ${topic.area}`)),
    keywords: new Set(words((topic.keywords ?? []).join(" "))),
    summary: new Set(words(topic.summary)),
    steps: new Set(words(topic.steps.join(" "))),
    goodToKnow: new Set(words(topic.goodToKnow.join(" "))),
  },
}));

/** Rare words are worth more: a word in every topic adds little, a word in one topic adds a lot. */
const RARITY = new Map<string, number>();
{
  const counts = new Map<string, number>();
  for (const t of INDEX) {
    const all = new Set(Object.values(t.fields).flatMap((s) => [...s]));
    all.forEach((w) => counts.set(w, (counts.get(w) ?? 0) + 1));
  }
  counts.forEach((n, w) => RARITY.set(w, Math.log(1 + INDEX.length / n)));
}

// ─── Scoring ────────────────────────────────────────────────────────────

/** A score needs to reach this to count as an answer. Below it, topics are only "near misses". */
export const MATCH_SCORE = 6;
/** Signed in, a topic the role cannot use keeps this share of its score. */
const NOT_MY_ROLE = 0.6;

/** Points one topic earns for the question's words. */
function scoreTopic(entry: IndexedTopic, query: string[]): number {
  let total = 0;
  let found = 0;
  for (const word of query) {
    // A word counts once, in the heaviest part of the topic where it appears
    const best = (Object.keys(FIELD_WEIGHT) as Field[]).find((f) => entry.fields[f].has(word));
    if (!best) continue;
    found += 1;
    const rarity = RARITY.get(word) ?? 1;
    total += FIELD_WEIGHT[best] * rarity;
    // A small extra when the word is also the topic's module ("shift" for the Roster topics)
    if (best !== "module" && entry.fields.module.has(word)) total += rarity;
  }
  if (found === 0) return 0;
  // Reward covering more of the question ("submit a claim" beats a topic with only "claim")
  total *= 0.5 + 0.5 * (found / query.length);
  // Reward covering the whole title ("Register a new patient" asked word for word)
  const inQuery = new Set(query);
  const titleShare = entry.titleWords.length ? entry.titleWords.filter((w) => inQuery.has(w)).length / entry.titleWords.length : 0;
  total += titleShare === 1 ? 10 : titleShare * 4;
  return total;
}

/** Swap known phrases ("log in", "master patient index") for the guide's own words. Questions only, never topic text. */
function questionWords(question: string): string[] {
  let text = question.toLowerCase();
  for (const [phrase, replacement] of QUESTION_PHRASES) text = text.replace(phrase, replacement);
  return [...new Set(words(text))];
}

/** Every topic with its score for the question, best first. `who` is the signed-in person, if any. */
export function rankTopics(question: string, who?: Who | null): { topic: HelpTopic; score: number }[] {
  const query = questionWords(question);
  if (query.length === 0) return [];
  return INDEX.map((entry) => {
    let score = scoreTopic(entry, query);
    // A topic the role cannot use drops back, unless the question names exactly that topic
    // (a cashier asking "how do I take vitals" still gets the vital signs topic, with who to try it as)
    const namesThisTopic = query.every((w) => entry.fields.title.has(w));
    if (who && !canUseTopic(who, entry.topic) && !namesThisTopic) score *= NOT_MY_ROLE;
    return { topic: entry.topic, score };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Small talk is only the whole message ("hi", "thanks"), never a word inside a real question. */
function smallTalk(question: string): SmallTalkKind | null {
  const text = question.trim();
  for (const kind of Object.keys(SMALL_TALK) as SmallTalkKind[]) {
    if (SMALL_TALK[kind].test(text)) return kind;
  }
  return null;
}

/**
 * Answer a typed question from the guide.
 * `who` is the signed-in person (leave out before sign-in): topics their role can use rank higher.
 */
export function answerQuestion(question: string, who?: Who | null): HalvoReply {
  const talk = smallTalk(question);
  if (talk) return { kind: "smalltalk", talk };
  const ranked = rankTopics(question, who);
  const best = ranked[0];
  if (!best || best.score < MATCH_SCORE) return { kind: "none", nearIds: ranked.slice(0, 3).map((r) => r.topic.id) };
  // Related: other topics that also scored well (at least 40% of the winner)
  const relatedIds = ranked
    .slice(1)
    .filter((r) => r.score >= Math.max(MATCH_SCORE / 2, best.score * 0.4))
    .slice(0, 3)
    .map((r) => r.topic.id);
  return { kind: "topic", topicId: best.topic.id, relatedIds };
}

/** The reply for a topic picked directly (a suggestion or a "Related" chip), with its own related topics. */
export function answerTopic(topicId: string, who?: Who | null): HalvoReply {
  const topic = findTopic(topicId);
  if (!topic) return { kind: "none", nearIds: [] };
  const fromTitle = answerQuestion(topic.title, who);
  const relatedIds = fromTitle.kind === "topic" ? [fromTitle.topicId, ...fromTitle.relatedIds].filter((id) => id !== topicId).slice(0, 3) : [];
  return { kind: "topic", topicId, relatedIds };
}

export function findTopic(id: string): HelpTopic | undefined {
  return HELP_TOPICS.find((t) => t.id === id);
}

// ─── Suggested questions ────────────────────────────────────────────────

export interface Suggestion {
  question: string;
  /** The topic this question should land on (checked by scripts/check-data.ts) */
  topicId: string;
}

/** Shown before anyone signs in. */
export const VISITOR_SUGGESTIONS: Suggestion[] = [
  { question: "How do I pick a role?", topicId: "try-the-demo" },
  { question: "How do I register a new patient?", topicId: "register-patient" },
  { question: "How do I submit a claim to the HMO?", topicId: "claim-create-submit" },
  { question: "How do I post a handover?", topicId: "chat-cards" },
];

/** Candidates for signed-in people, most useful first. Each role gets the first 4 it can use. */
export const ROLE_SUGGESTIONS: Suggestion[] = [
  { question: "How do I see my cleaning and porter jobs?", topicId: "my-tasks" },
  { question: "How do I see a patient and write a SOAP note?", topicId: "consultation" },
  { question: "How do I record vital signs?", topicId: "record-vital-signs" },
  { question: "How do I register a new patient?", topicId: "register-patient" },
  { question: "How do I dispense a prescription?", topicId: "dispense" },
  { question: "How do I enter a lab result?", topicId: "lab-collect-and-result" },
  { question: "How do I report a scan?", topicId: "imaging-reports" },
  { question: "How do I take a payment?", topicId: "take-payment" },
  { question: "How do I review a claim as the HMO?", topicId: "claim-review" },
  { question: "How do I create and submit a claim?", topicId: "claim-create-submit" },
  { question: "How do I admit a patient to a bed?", topicId: "admit-patient" },
  { question: "How do I book an operation?", topicId: "theatre-book" },
  { question: "How do I raise a purchase order?", topicId: "purchase-orders" },
  { question: "How do I approve leave?", topicId: "leave-approval" },
  { question: "How do I add a facility or ward?", topicId: "add-facility" },
  { question: "How do I post a handover?", topicId: "chat-cards" },
  { question: "How do I swap my shift?", topicId: "on-call-and-swaps" },
  { question: "How do I use the cafeteria till?", topicId: "cafeteria-till" },
  { question: "How do I ask for leave?", topicId: "my-leave-attendance" },
  { question: "How do I switch facility?", topicId: "facility-switcher" },
  { question: "How do I reset the demo?", topicId: "reset-demo-data" },
];

/** Up to 4 suggested questions: fitted to the role when signed in, general before. */
export function suggestionsFor(who?: Who | null): Suggestion[] {
  if (!who) return VISITOR_SUGGESTIONS;
  return ROLE_SUGGESTIONS.filter((s) => {
    const topic = findTopic(s.topicId);
    return !!topic && canUseTopic(who, topic);
  }).slice(0, 4);
}

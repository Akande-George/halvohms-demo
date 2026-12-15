/** Plain text search over the guide. Every word typed must appear somewhere in the topic. */
import type { HelpTopic } from "./types";

function haystack(topic: HelpTopic): string {
  return [topic.title, topic.module, topic.area, topic.summary, ...topic.steps, ...topic.goodToKnow, ...topic.tryAs].join(" ").toLowerCase();
}

export function topicMatches(topic: HelpTopic, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = haystack(topic);
  return words.every((w) => text.includes(w));
}

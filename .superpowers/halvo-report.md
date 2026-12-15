# Halvo guide assistant: build report

Design: `docs/superpowers/specs/2026-12-15-halvo-assistant-design.md` (approach A: answers only from the guide topics, in the browser, no AI, no API).

## Files

New
- `lib/help/assistant.ts`: the answer engine. `answerQuestion(question, who?)` returns a `HalvoReply` (`topic` with `topicId` + `relatedIds`, `none` with `nearIds`, or `smalltalk` with `talk`). Also `answerTopic(id, who?)` (for "Related" chips), `rankTopics`, `words`, `stem`, `suggestionsFor(who?)`, `VISITOR_SUGGESTIONS`, `ROLE_SUGGESTIONS`. Pure functions, no React, no storage.
- `lib/help/assistant-words.ts`: stop words, synonym groups and the small-talk patterns.
- `components/organisms/halvo/halvo.tsx`: mounts Halvo (Suspense + BrowserOnly + provider), hides it on `/print/*`, ties the button and panel into one Radix dialog.
- `components/organisms/halvo/halvo-provider.tsx`: the in-memory conversation (context), the typing pause, clearing on reset/sign-out/switch person.
- `components/organisms/halvo/halvo-button.tsx`: the fixed round "Ask Halvo" button (dialog trigger).
- `components/organisms/halvo/halvo-panel.tsx`: the chat dialog (header, log, question box).
- `components/organisms/halvo/halvo-reply.tsx`: turns a reply object into words and buttons.
- `components/organisms/halvo/halvo-links.tsx`: chat links (close the panel, fire `hashchange` on the same page), topic chips, suggested questions.
- `components/organisms/halvo/halvo-avatar.tsx`: Halvo's round logo avatar.
- `e2e/halvo.spec.ts`: end-to-end tests.

Changed
- `app/layout.tsx`: renders `<Halvo />` once, after the scroll area, inside `TooltipProvider`.
- `components/templates/app-shell.tsx` (main `pb-10` to `pb-24`), `components/templates/start-layout.tsx` (footer `pb-8` to `pb-24`), `app/guide/page.tsx` (`py-8` to `pt-8 pb-24`): room at the page bottom so the floating button never hides the last control.
- `components/organisms/cafeteria/till-panel.tsx`: the phone/tablet sticky order bar moved from `bottom-3` to `bottom-20`, so it sits above the button.
- `lib/help/topics-getting-started.ts`: new topic `ask-halvo` ("Ask Halvo", Getting started, resource "open", href `/help`).
- `scripts/check-data.ts`: new section "6. Halvo, the guide assistant".
- `PROGRESS.md`: "Halvo assistant" section.

## How scoring works

1. **Words.** Question and topic text are lower-cased, punctuation removed, stop words dropped ("how", "do", "I", "the", "help", "please"...), then stemmed (`ies`→`y`, `-ing`, `-ed`, plural `-s`, a doubled last consonant, a final `e`), so "admitted"/"admit" and "notices"/"notice" become one word. Then each word is mapped through the synonym groups to one head word (vitals/observations/obs/bp → vital; prescription → prescribe; invoice → bill; insurance/NHIA → hmo; admission → admit; swap/exchange; announcement → notice; medicine/medication → drug; scan/x-ray → imaging; rota/shift → roster; and more).
2. **Index (built once).** For each topic: word sets for title, module + area, summary, steps, good-to-know. A rarity weight per word: `log(1 + topics / topics containing the word)`, so "patient" is cheap and "partograph" is valuable.
3. **Points per question word**, counted once, in the heaviest field where it appears: title 6, module 3, summary 2, steps 1, good-to-know 0.5, times rarity. Plus 1 × rarity if the word is also the topic's module (breaks ties such as "swap my shift": Roster beats the chat-cards topic).
4. **Coverage.** The sum is multiplied by `0.5 + 0.5 × (share of question words found)`. Then a title bonus: +10 if every title word is in the question, otherwise +4 × the share of title words found.
5. **Role.** Signed in, a topic the role cannot use (`canUseTopic`) keeps 60% of its score, so usable topics rank first but a much better unusable answer can still win (it then says "Your role can't use this. Try it as …").
6. **Decision.** Best score ≥ 6 → `topic`; related = up to 3 next topics scoring at least 40% of the winner (and at least 3). Otherwise `none` with up to 3 near misses (any score > 0). Small talk is checked first and only when the whole message is small talk ("hi", "thanks", "who are you", "help"), so "help me register a patient" is still answered from the guide.

## Checks added

Data checks (`scripts/check-data.ts`, section 6), all passing:
- every topic's exact title answers with that topic (78 titles);
- 12 everyday questions land on the right topic (the 10 in the design plus "How do I prescribe medicines?" and "where do I see the invoice");
- gibberish ("xqzzv blorf", "asdfgh qwerty", "what is the weather today") and an empty question return `none`;
- small talk kinds; "help me register a patient" is still a topic answer;
- signed-in ranking: "urgent notice" gives `urgent-notices` to a visitor but `urgent-notices-tasks` to the cleaner;
- related topics never repeat the answer and are at most 3;
- every suggested question (visitor and role lists) lands on its own topic; every demo person gets 1–4 suggestions they can use; 4 general suggestions before sign-in;
- the "Ask Halvo" topic exists under Getting started with resource "open".

End-to-end (`e2e/halvo.spec.ts`, desktop, tablet and phone projects):
- start page, new browser: open Halvo, greeting + visitor suggestions, ask "how do I take vitals", see the numbered steps, "Pick a role to try this", "Read in the guide" → `/guide#record-vital-signs`; a gibberish question gets "I couldn't find that in the guide."; Start over clears it;
- signed in as the doctor Kehinde Oyelaran: ask about prescribing, press "Open this page", land on `/queue` with Halvo closed; reopen and the chat is still there; a "Related" chip shows that topic as the new answer;
- Esc closes and focus returns to the "Ask Halvo" button (and the question box has focus when it opens);
- Reset demo data (banner) clears the chat;
- phone: the chat fills the screen exactly, no sideways scroll (skipped on wider projects);
- the button does not overlap any role-picker button, checked after scrolling to the end of the start page.

## Commands run

- `npx tsx --tsconfig tsconfig.json scripts/check-data.ts`: all data checks passed, including the 12 new Halvo checks.
- `npx playwright test e2e/halvo.spec.ts` (after `npm run build`): first run 6 failures (a strict-mode clash between "Send" and a chip titled "...send an ambulance", and a question with no related topics). Fixed the test (`exact: true`, a question that has related topics): 16 passed, 2 skipped (the phone-only test on desktop and tablet).
- `E2E_PORT=3100 bash scripts/verify.sh`: exit 0. Lint clean, `tsc --noEmit` clean, data checks passed, production build OK, Playwright 167 passed, 4 skipped, 0 failed (3.0 min). "All checks passed."
- Screenshots of the chat on desktop (1280 × 800) and phone (412 × 860) were checked by eye with a temporary `next start -p 3114`, which was stopped afterwards. The user's dev server on port 3000 was left alone.

## Decisions the design left open

- **Clearing:** the chat clears on Reset demo data (and "Change hospital name", which rebuilds the data), on sign-out and when switching to a different person. Signing in from the start page (nobody → someone) keeps the chat, because a visitor may ask Halvo first and then pick a role. Detection is in the provider: it watches the session's person and the data's "seeded at" time, so no event wiring into the reset and sign-out code was needed.
- **Buttons follow the current person:** a reply stores only topic ids; "Open this page" / "Pick a role" / "Your role can't use this" are worked out when drawn, so they stay right after signing in.
- **Button label:** icon + "Ask Halvo" from the `lg` breakpoint (1024 px) up; icon only on phones and tablets, to cover less of the screen. `aria-label="Ask Halvo"` always.
- **Panel:** a modal Radix dialog (focus trap, Esc, focus return). 380 × 560 px (capped to the screen height) in the bottom-right from the `sm` breakpoint (640 px) up, full screen below. A light overlay; clicking outside closes it. The question box gets focus on open.
- **Topics with no page of their own** (href `/help`, such as the banner, reset and Ask Halvo topics) show only "Read in the guide", like the guide cards.
- **Same-page guide links:** a "Read in the guide" link while already on `/help` fires a `hashchange` so the guide opens the topic.
- **Long answers** scroll so the start of Halvo's reply is in view, not its end.
- **Typing pause** 400 ms; skipped when the device asks for reduced motion.
- **Not covering other screens:** pages got 6 rem bottom padding and the cafeteria's sticky order bar moved up; the full e2e suite (including responsive and messaging "Send") passes with the button in place.
- **"Cover"** is not a synonym for HMO (it collided with "On-call cover"); "approval" is not a synonym for pre-authorisation (it collided with leave approval).

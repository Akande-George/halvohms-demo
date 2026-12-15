# Halvo, the in-app guide assistant (design)

## Why
Buyers clicking through the demo should get to the right steps without leaving the page they are on. The "How to use" guide (77 topics in `lib/help/`) already holds the answers; Halvo puts it behind a chat bubble in the bottom-right corner, like an assistant.

## Approach (chosen by the owner: A)
- **A. Built-in guide assistant (chosen).** Runs in the browser, answers only from the guide topics, no API key, no cost, cannot make things up.
- B. Real Claude assistant: free wording, but needs a server route, an API key on Vercel, per-question cost and a per-visitor limit. Not now.
- C. A now, B later. Keep the reply engine behind one function (`answerQuestion`) so B could replace it later.

## What the person sees
- A round button "Ask Halvo" (icon + name on wide screens, icon only on phones, `aria-label="Ask Halvo"`) fixed bottom-right on every page: start page, `/guide`, and every page inside the app. Not on print pages. It must not cover the demo banner, the urgent bar, or the bottom of forms on a phone (leave page bottom padding or sit above any fixed footer).
- Clicking opens a chat panel (a dialog: about 380×560 px on tablet and up; full-screen sheet on phones). Header: "Halvo", subtitle "Your guide to the demo", close button. Esc closes, focus returns to the button, focus is kept inside while open.
- First message from Halvo: a short greeting ("Hi, I'm Halvo. Ask me how to do anything in the demo.") plus 3–4 suggested questions as buttons. When signed in, suggestions fit the role (from topics the role can use); before sign-in, general ones (pick a role, register a patient, HMO claim, post a handover).
- The person types a question (or taps a suggestion). Halvo shows a brief "Halvo is typing" (≈400 ms, none if reduced motion) then replies:
  - **Match:** the best topic: title, its summary, its numbered steps, "Try it as" names; buttons: **Open this page** (signed in and the role can use it), otherwise **Pick a role to try this** (before sign-in, goes to /) or "Your role can't use this. Try it as …" (signed in, role can't); and **Read in the guide** (`/help#id` signed in, `/guide#id` before). Then "Related:" up to 3 other matching topics as tappable chips (tapping one shows that topic as a reply).
  - **No match:** "I couldn't find that in the guide." plus up to 3 closest topics if any, and a link to browse the full guide.
  - **Small talk:** hi/hello, thanks, "who are you / what can you do", "help" → short friendly answers with suggestions.
- Signed in: topics the role can use rank above ones it cannot.
- The conversation stays while moving between pages (held in a provider in the root layout, in memory only). It is cleared on "Reset demo data"/sign-out or a "Start over" button in the header. No storage, so the data-layer rule is untouched; questions are not audited (they hold no patient data).
- Replies are announced to screen readers (`aria-live="polite"`); messages look like the staff chat bubbles (Halvo on the left with an avatar, the person on the right).

## How it answers (the builder decides details)
- `lib/help/assistant.ts`: `answerQuestion(question, user?)` → a reply object (kind: topic | none | smalltalk, topic ids, related ids). Pure function, unit-checkable.
- Score each topic: words of the question (lower-case, punctuation and stop words like "how/do/i/the/a" removed, simple plural/ing stemming) against title (heaviest), module, keywords/summary, then steps. A small synonym list for demo vocabulary (e.g. vitals ↔ vital signs ↔ observations, prescribe ↔ prescription, bill ↔ invoice, HMO ↔ insurance ↔ claim, admit ↔ admission, swap ↔ shift swap, notice ↔ announcement). A minimum score for "match"; otherwise "none" with near misses.

## Checks
- Data checks: asking each topic's exact title returns that topic first; about 10 natural questions land on the right topic ("how do I take vitals", "post a handover", "submit a claim to the HMO", "admit a patient", "swap my shift", "reset the demo", "register a new patient", "dispense a drug", "approve leave", "send an urgent notice"); gibberish returns "none"; signed-in ranking prefers usable topics.
- e2e: on the start page (new browser) open Halvo, ask a question, see steps and "Pick a role to try this"; signed in as a doctor, ask, press "Open this page" and land there; Esc closes and focus returns; phone: full-screen, no sideways scroll; the button does not cover the role picker's buttons.
- A guide topic "Ask Halvo" under Getting started.

## Not now
Real AI answers (approach B), voice, saving chats, answering about patient data.

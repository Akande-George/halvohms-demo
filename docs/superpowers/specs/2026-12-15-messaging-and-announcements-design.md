# Messaging and announcements: design

Date: 2026-12-15. Status: draft for approval.

## Why

This is for **showing buyers** that staff can talk to each other inside the
hospital system, and that conversations are tied to real hospital work, not
bolted on. The three pieces of work it must cover are **handovers**, **urgent
notices** and **shift swaps**.

## Goals

- A **Messages** page with one-to-one chats and automatic group chats:
  - **Department** group (everyone whose `departmentId` is that department)
  - **Facility** group (everyone assigned to that facility)
  - **Heads of departments** group, one per facility
- An **Announcements** page: notices aimed at the whole group, one facility or
  one department.
- **Urgent notices**: a red bar across the top of every page for the people it
  is aimed at, until each person taps "Got it". The sender sees who has read it.
- **Handovers**: a structured note (situation, background, assessment, what to
  do next), posted in the department group, optionally linked to one patient.
- **Shift swaps**: asking a colleague to swap on the roster also posts a swap
  card in the one-to-one chat with that colleague. They accept or decline from
  the card. When the roster manager approves or rejects, a line is added to the
  chat.
- Unread counts on the Messages and Announcements menu items.
- Seeded conversations, announcements, one urgent notice, a handover and a swap
  card, so the pages are full the moment a buyer opens them.

## Non-goals

- Live delivery between different computers. The demo stores everything in
  one browser; you see the other side by switching role. The data layer keeps
  the same function names a server would have, so live chat can come later.
- Attachments, voice notes, emoji reactions, editing sent messages, typing
  indicators.
- Chat with patients or HMOs. This is staff only.

## Anti-goals (would make it a failure even if it works)

- Patient details leaking to staff who may not see that patient. A handover
  linked to a patient shows the patient's name only to people who may open
  their chart; opening the link goes through the normal chart access check and
  is written to the audit log.
- Messages disappearing. Nothing is hard deleted (project rule). A sender can
  remove their own message; it is marked `entered-in-error` and shows as
  "Message removed".
- The swap card and the roster getting out of step. The card always reads the
  live swap record; it never keeps its own copy of the status.

## Constraints

- Next.js 16 client pages; all data through `lib/data/`, never localStorage
  directly. Types in `lib/types.ts`, permissions in `lib/permissions.ts`,
  seed in `lib/seed/`, zod for every form.
- Store times as UTC ISO strings, show them in Africa/Lagos.
- Every record has createdBy, createdAt, updatedBy, updatedAt, facilityId.
- Bump `SCHEMA_VERSION` in `lib/data/store.ts` so old browsers re-seed.
- Works on a tablet and a phone; empty and loading states on every list.

## Approaches considered

- **A. One inbox where handovers, swaps and urgent notices arrive as cards (chosen by the user).**
  One action shows up in two places (for example a roster swap appears in the
  chat), which is what impresses buyers and matches the project rule that
  actions create effects in other modules.
- **B. Plain chat only.** Quicker, but chat looks like an add-on and the three
  named workflows stay on separate pages.
- Live chat across computers was ruled out: it needs a real server, which the
  demo does not have.

## How it is built (builder's calls unless marked)

### Data (FHIR R4 `Communication`)

- `conversations` collection. `Conversation { id, facilityId, kind:
  "direct" | "department" | "facility" | "heads", memberIds? (direct only),
  departmentId? (department), title }`. Group members are **worked out live**
  from staff records, not stored, so a new nurse in Paediatrics is in the
  Paediatrics group at once.
- `communications` collection, shaped like FHIR `Communication`:
  `{ resourceType: "Communication", id, facilityId, category: "message" |
  "handover" | "swap" | "announcement" | "system", priority: "routine" | "urgent",
  conversationId?, audience? ({ scope: "group" | "facility" | "department",
  facilityId?, departmentId? }), senderId, sent, subjectPatientId?,
  aboutSwapId?, payload: { text?, handover?: { situation, background,
  assessment, recommendation } }, title? (announcements), recordStatus }`.
- `readReceipts`: who has read which communication and when
  (`{ communicationId, practitionerId, readAt, acknowledgedAt? }`). Used for unread counts and
  for "read by 12 of 40" on urgent notices.

### Who may do what (new permission resources `messages`, `announcements`)

- **Messages (view, create):** every staff role except cleaner and porter (task
  view only) and HMO rep (external).
- **Announcements view:** same roles as messages.
- **Announcements create:**
  - Group super admin: whole group, any facility, any department
  - Facility admin and Medical Director: their facility or a department in it
  - Heads (accessLevel "head"): their own department
- **Urgent notices:** same people as announcements create; it is an
  announcement with `priority: "urgent"`.
- **Handover:** anyone in that department group who can record nursing notes
  or clinical notes.
- **Heads of departments group:** heads, Medical Director and facility admin of
  that facility; the group super admin sees every facility's heads group.
- Staff only see group chats for facilities and departments they belong to
  (the facility switcher filters them like every other page).

### Screens

- `/messages`: list of chats on the left (groups first, then one-to-one, newest
  first, unread badge), the open chat on the right; on a phone the list and the
  chat are separate screens. "New chat" picks a colleague at your facilities.
  The composer has a "Handover" button in department groups.
- Cards in the chat:
  - **Handover card**: the four headings, the linked patient (name and MRN, a
    link to the chart if you may open it).
  - **Swap card**: shift date and type, reason, live status; Accept and
    Decline for the colleague while it is pending; conflicts shown before they
    accept, using the existing `swapConflicts`.
- `/announcements`: list with audience tag ("All facilities", "Ilorin",
  "Paediatrics, Ilorin"), urgent ones on top; "New announcement" for those
  allowed, with a "Mark as urgent" switch. The sender sees read counts.
- **Urgent bar** in the app shell, under the demo banner: title, sender, "Read"
  and "Got it". One bar at a time, oldest unread first.
- Menu: "Messages" and "Announcements" with unread counts.

### Links into other modules

- `requestSwap` posts the swap card in the direct chat (making the chat if
  needed). `respondToSwap` and `decideSwap` add a short line ("Approved by
  Matron Okafor"). The card's buttons call the existing `respondToSwap`.
- The handover's patient link opens the chart through the normal access check;
  the chart read is in the audit log. Posting a handover about a patient is
  also written to the audit log.
- The guided journey page is not changed in this piece of work.

### Seed

At least: a busy department group at Ilorin, a facility group per facility, a
heads group per facility, six one-to-one chats, two handovers, one pending swap
card, six announcements (group, facility, department), one unread urgent notice
("Oxygen plant maintenance tonight") with some staff already read.

### Phases (stop and test after each)

1. Types, permissions, data functions, seed, data checks.
2. Messages page (chats, groups, new chat, unread counts).
3. Announcements page and the urgent bar.
4. Handover and swap cards, roster links, end-to-end tests.

## Calls made after the builder check (my calls, for the user to check)

1. **Who is a head.** Two kinds exist in the code. A *department head* is
   the person named in `Department.headId` (they can head the same department
   at more than one facility). A *role head* is staff with `accessLevel:
   "head"` (Matron, Chief pharmacist, ...). The **heads group** at a facility
   holds both kinds working there, plus the Medical Director and facility
   admin. Department heads may announce to the departments they head;
   role heads may announce to their whole facility (a Matron reaches every
   ward that way).
2. **Handover cards and privacy.** People who may open the patient's chart
   see the whole card. Others in the group see "Handover about a patient you
   are not caring for" with no name, MRN or clinical text. The first time
   each person sees a full card, one "read" entry goes in the audit log
   (not on every screen refresh).
3. **"Read" and "Got it".** "Read" only opens the notice. Only **"Got it"**
   clears the bar and counts towards "acknowledged by 12 of 40". One record
   type (`readReceipts`) is enough, with an `acknowledgedAt` time for urgent
   notices.
4. **Who gets urgent notices.** Everyone at the target facility or
   department, **including cleaners and porters** (the bar also shows in
   their task view), because safety notices must reach them. HMO reps do not.
   Ordinary announcements stay as before (not cleaners, porters or HMO reps).
5. **Swap updates in the chat.** Approve, reject, accept, decline and cancel
   each add a **system line** to the two colleagues' chat ("Approved by
   Matron Okafor"), with `category: "system"` and no sender. The manager
   does not join the chat. System lines do not raise the unread count.
6. **Seed.** The schema version goes up, so the demo re-seeds. Only the
   seeded pending swap gets a card; older seeded swaps have none. No
   backfill step is needed.

## Left to the builder

Exact component split, icons, wording of seed messages, how many messages to
load before "Show older", styling of cards within the existing design system.

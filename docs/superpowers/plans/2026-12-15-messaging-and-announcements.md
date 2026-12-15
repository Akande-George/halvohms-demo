# Messaging and announcements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff chat (one-to-one, department, facility and heads groups), announcements, urgent notices with "Got it", handover cards and roster swap cards.

**Architecture:** Three new collections behind `lib/data/` (`conversations` for one-to-one chats only, `communications` shaped like FHIR `Communication`, `readReceipts`). Group chats are not stored: their ids are worked out from departments and facilities (`conv-dep-<departmentId>`, `conv-fac-<facilityId>`, `conv-heads-<facilityId>`) and their members from staff records, so new staff and new departments join automatically. Roster swap functions post cards and system lines into the two colleagues' chat.

**Tech Stack:** Next.js 16 client pages, TypeScript, zod, lucide-react, date-fns, Playwright, the project's `scripts/check-data.ts`.

**Spec:** `docs/superpowers/specs/2026-12-15-messaging-and-announcements-design.md`

## Global Constraints

- Pages never touch localStorage; only `lib/data/store.ts` does. Pages are client components wrapped in `RequirePermission`.
- Types in `lib/types.ts`, permissions in `lib/permissions.ts`, seed in `lib/seed/`, zod for every form.
- Store UTC ISO strings, display in Africa/Lagos (`lib/utils/time`).
- Every record has createdBy, createdAt, updatedBy, updatedAt, facilityId (use `insertRecord`). Never hard delete: removed messages are `entered-in-error`.
- Sentence-case headings, empty and loading states on every list, works on phone and tablet (`expectNoSidewaysScroll`).
- Bump `SCHEMA_VERSION` in `lib/data/store.ts` from 16 to 17.
- Messages and announcements: every role except `cleaner`, `porter`, `hmo-rep`. Urgent notices also reach cleaners and porters, never HMO reps.
- Only "Got it" acknowledges an urgent notice; "Read" only opens it.
- After each phase: `bash scripts/verify.sh`, fix, commit, add a section to `PROGRESS.md`, then **stop for the user to test**.

## Review Focus

1. **Someone moves out of a department.** Group membership is live, so they stop seeing that group's chat at once. Test in Task 2.
2. **Facility switcher set to one facility.** Only that facility's groups show; one-to-one chats always show. Test in Task 2.
3. **A handover about a patient the reader may not open.** The card is hidden and no audit "read" is written; a reader who may open it gets exactly one "read" entry. Test in Task 2.
4. **An empty, whitespace-only or 2,000-character message.** Refused with a friendly message (trimmed, 1–1000 characters). Test in Task 2.
5. **The same urgent notice acknowledged twice, or by someone it was not aimed at.** Counted once; an outsider is refused. Test in Task 4.

---

## File structure

| File | Responsibility |
|---|---|
| `lib/types.ts` (modify) | `Conversation`, `Communication`, `ReadReceipt`, `Audience`, `HandoverNote`; three new `Database` collections |
| `lib/permissions.ts` (modify) | resources `messages`, `announcements` and role maps |
| `lib/data/messaging-schemas.ts` | zod: message, handover, announcement |
| `lib/data/messaging-groups.ts` | who is in which group, who is a head, who an announcement reaches, where a person may announce |
| `lib/data/messages.ts` | chats: list, read, send, remove, handover, unread |
| `lib/data/announcements.ts` | announcements and urgent notices |
| `lib/data/swap-messages.ts` | swap cards and system lines (called by `roster-swaps.ts`) |
| `lib/seed/messaging.ts` | seeded chats, handovers, swap card, announcements, urgent notice |
| `components/organisms/messages/*` | Messages page parts |
| `components/organisms/announcements/*` | Announcements page parts and the urgent bar |
| `app/(app)/messages/page.tsx`, `app/(app)/announcements/page.tsx` | pages |
| `e2e/messaging.spec.ts` | browser tests |

---

## Phase 1: data and permissions

### Task 1: Types, permissions, groups and seed

**Files:**
- Modify: `lib/types.ts` (new types near `ShiftSwapRequest` ~line 1419; `Database` ~line 1700)
- Modify: `lib/permissions.ts` (`RESOURCES`, each role in `PERMISSIONS`)
- Modify: `lib/seed/context.ts` (~line 87: empty arrays), `lib/seed/index.ts` (call `seedMessaging(ctx)` last), `lib/data/store.ts` (`SCHEMA_VERSION = 17`), `lib/data/index.ts` (exports)
- Create: `lib/data/messaging-groups.ts`, `lib/seed/messaging.ts`
- Test: `scripts/check-data.ts` (new section "Messaging and announcements" at the end, before the final exit)

**Interfaces:**
- Produces (types):
  ```ts
  type ConversationKind = "direct" | "department" | "facility" | "heads";
  interface Conversation extends BaseRecord { facilityId: ID; kind: "direct"; memberIds: [ID, ID] }
  type Audience = { scope: "group" } | { scope: "facility"; facilityId: ID } | { scope: "department"; facilityId: ID; departmentId: ID };
  interface HandoverNote { situation: string; background: string; assessment: string; recommendation: string }
  interface Communication extends BaseRecord {
    resourceType: "Communication";
    facilityId: ID | null;                 // null for whole-group announcements
    category: "message" | "handover" | "swap" | "announcement" | "system";
    priority: "routine" | "urgent";
    conversationId?: ID;                   // chats: stored id or "conv-dep-…" / "conv-fac-…" / "conv-heads-…"
    audience?: Audience;                   // announcements only
    senderId?: ID;                         // absent for "system"
    sent: ISODateTime;
    title?: string;                        // announcements
    text?: string;
    handover?: HandoverNote;
    subjectPatientId?: ID;
    aboutSwapId?: ID;
  }
  interface ReadReceipt extends BaseRecord { practitionerId: ID; communicationId?: ID; conversationId?: ID; readAt: ISODateTime; acknowledgedAt?: ISODateTime }
  ```
  `Database` gains `conversations: Conversation[]; communications: Communication[]; readReceipts: ReadReceipt[]`.
- Produces (`messaging-groups.ts`):
  - `groupId(kind: "department" | "facility" | "heads", id: ID): ID` → `conv-dep-<id>`, `conv-fac-<id>`, `conv-heads-<id>`
  - `parseGroupId(conversationId: ID): { kind: Exclude<ConversationKind, "direct">; refId: ID } | null`
  - `canMessage(p: Practitioner): boolean` (role has `messages` view)
  - `departmentMembers(departmentId: ID): Practitioner[]` — active staff with that `departmentId`, or its `headId`, who `canMessage`
  - `facilityMembers(facilityId: ID): Practitioner[]`
  - `isHeadAt(p: Practitioner, facilityId: ID): boolean` — works there and is: `headId` of a department there, or `accessLevel === "head"`, or `medicalDirectorOf === facilityId`, or role `facility-admin`
  - `headsMembers(facilityId: ID): Practitioner[]` (group super admins can also read and post but are not listed)
  - `groupMembers(conversationId: ID): Practitioner[]`
  - `isInGroup(p: Practitioner, conversationId: ID): boolean` (true for group super admin on any heads group)
  - `audienceMembers(a: Audience, opts: { urgent: boolean }): Practitioner[]` — urgent adds cleaners and porters at the target; never HMO reps
  - `announceTargets(p: Practitioner): Audience[]` — group super admin: group + every facility + every department; facility admin and Medical Director: their facility + its departments; role heads (`accessLevel "head"`): their facilities; department heads: departments they head (reuse `headedDepartments` from `teams.ts`). Deduplicated.

- [ ] **Step 1: Write the failing checks** in `scripts/check-data.ts`:
  ```ts
  // ─── Messaging and announcements ───
  D.resetDemoData();
  const msgSeed = buildSeed();
  check("seed has chats", msgSeed.conversations.length >= 6 && msgSeed.communications.some((c) => c.category === "message"));
  check("seed has two handovers", msgSeed.communications.filter((c) => c.category === "handover").length >= 2);
  check("seed has a swap card", msgSeed.communications.some((c) => c.category === "swap" && !!c.aboutSwapId));
  check("seed has six announcements and an urgent one",
    msgSeed.communications.filter((c) => c.category === "announcement").length >= 6 &&
    msgSeed.communications.some((c) => c.category === "announcement" && c.priority === "urgent"));
  const noChat = (["cleaner", "porter", "hmo-rep"] as const).filter((r) => can(r, "messages", "view"));
  check("cleaners, porters and HMO reps have no chat", noChat.length === 0, noChat.join(", "));
  check("nurses can chat", can("nurse", "messages", "create"));
  const ilrHeads = D.headsMembers("fac-ilr");
  check("Ilorin heads group has the Matron, a department head and the Medical Director",
    ilrHeads.some((p) => p.role === "nurse" && p.accessLevel === "head") && ilrHeads.some((p) => !!p.medicalDirectorOf) && ilrHeads.length >= 4);
  check("a staff-level nurse is not in the heads group", !ilrHeads.some((p) => p.role === "nurse" && (p.accessLevel ?? "staff") === "staff"));
  const urgentReach = D.audienceMembers({ scope: "facility", facilityId: "fac-ilr" }, { urgent: true });
  check("urgent notices reach porters", urgentReach.some((p) => p.role === "porter"));
  check("ordinary notices do not reach porters", !D.audienceMembers({ scope: "facility", facilityId: "fac-ilr" }, { urgent: false }).some((p) => p.role === "porter"));
  check("no notice reaches HMO reps", !urgentReach.some((p) => p.role === "hmo-rep"));
  ```
- [ ] **Step 2: Run** `npx tsx --tsconfig tsconfig.json scripts/check-data.ts` — expected: fails (missing types and functions).
- [ ] **Step 3: Add the types**, the three collections, empty arrays in `context.ts`, `SCHEMA_VERSION = 17`.
- [ ] **Step 4: Permissions.** Add `"messages"` and `"announcements"` to `RESOURCES` (comment: announcement *posting* is decided by `announceTargets`, not the map). Give `messages: VC, announcements: V` to every role in `PERMISSIONS` except `cleaner`, `porter`, `hmo-rep`; `everything()` already covers the admins.
- [ ] **Step 5: Write `lib/data/messaging-groups.ts`** with the signatures above; export from `lib/data/index.ts`.
- [ ] **Step 6: Write `lib/seed/messaging.ts`** `seedMessaging(ctx: SeedContext): void`, following `lib/seed/quality.ts` (fixed choices, no randomness, times relative to `ctx.now`, `stamp()`). Look staff up by role, facility and department in `ctx.db.practitioners`. Content:
  - Ilorin Internal medicine department group: 8+ messages over the last day, one from the head.
  - Facility groups (Ilorin, Lagos, Offa): 2–3 messages each. Ilorin heads group: 4 messages (bed pressure, oxygen, theatre list).
  - Six one-to-one chats (doctor↔nurse, nurse↔nurse, pharmacist↔doctor, lab scientist↔doctor, cashier↔front desk, Matron↔nurse), 2–5 messages each.
  - Two handovers in the Ilorin Internal medicine group, each about an inpatient there, all four headings filled with realistic clinical text.
  - The seeded pending swap (`lib/seed/operations.ts` ~line 293) gets a `swap` card in a direct chat between its two colleagues.
  - Six announcements: one group-wide (group super admin), one per facility (facility admin or Medical Director), two department ones (department heads). One urgent at Ilorin: title "Oxygen plant maintenance tonight", text about using cylinders from 10pm to 2am, sent 3 hours ago by the Ilorin facility admin, with acknowledged `ReadReceipt`s for about a third of its audience.
- [ ] **Step 7: Run the check script** — every new line ✓, no older check broken.
- [ ] **Step 8: Commit** `git commit -m "Messaging: types, permissions, groups and seed"`.

### Task 2: Chat data functions

**Files:**
- Create: `lib/data/messaging-schemas.ts`, `lib/data/messages.ts`
- Modify: `lib/data/index.ts`
- Test: `scripts/check-data.ts` (same section)

**Interfaces:**
- Consumes: Task 1.
- Produces:
  ```ts
  // messaging-schemas.ts
  messageSchema = z.object({ text: z.string().trim().min(1, "Type a message").max(1000, "Keep it under 1000 characters") })
  shiftHandoverSchema = z.object({ situation, background, assessment, recommendation: z.string().trim().min(3).max(600), patientId: z.string().optional() })
  type HandoverInput = z.infer<typeof shiftHandoverSchema>

  // messages.ts
  interface ChatSummary { id: ID; kind: ConversationKind; title: string; subtitle: string; facilityId: ID; lastMessage?: { text: string; sent: ISODateTime }; unread: number; memberCount: number }
  interface MessageView {
    id: ID; category: Communication["category"]; sent: ISODateTime; mine: boolean; removed: boolean;
    sender?: { id: ID; name: string; label: string };   // label = personLabel()
    text?: string;
    handover?: { note: HandoverNote; patient?: { id: ID; name: string; mrn: string } } | { hidden: true };
    swapId?: ID;
  }
  getConversations(scope?: FacilityScope): ChatSummary[]   // groups first (department, heads, facility), then direct chats by newest
  getMessages(conversationId: ID): MessageView[]            // oldest first; PermissionError if not a member
  sendMessage(conversationId: ID, input: { text: string }): Communication
  startDirectChat(colleagueId: ID): Conversation           // reuses an existing one
  chatColleagues(search?: string): { id: ID; name: string; label: string }[]  // can message, shares a facility, not me
  removeMessage(id: ID): Communication                      // sender only → entered-in-error
  postHandover(conversationId: ID, input: HandoverInput): Communication       // department groups only
  canPostHandover(conversationId: ID): boolean
  markConversationRead(conversationId: ID): void
  getUnreadMessageCount(): number
  ```
  Rules:
  - Direct chats only between two people who `canMessage` and share a facility.
  - Group titles: "Internal medicine, Ilorin", "Heads of departments, Lagos", "All staff, Offa" (facility short name from the facility record).
  - `getConversations(scope)` filters groups to the facility scope (default: session's active facility); direct chats always show.
  - Unread = messages from others (not `system`) sent after my `ReadReceipt.readAt` for that conversation.
  - Handover visibility uses `canAccessPatient`. `markConversationRead` writes one `logAudit({ action: "read", resourceType: "Communication", resourceId, patientId, facilityId, summary })` per handover the reader sees in full for the first time, remembered with a `ReadReceipt` carrying `communicationId`.
  - `postHandover` needs `nursing-notes` or `clinical-notes` create and logs a "create" audit event when `patientId` is set.
  - Removed messages come back with `removed: true` and no text or handover.
  - ID prefixes: `conv`, `comm`, `rr`.

- [ ] **Step 1: Write the failing checks:**
  ```ts
  signIn("nurse");
  const nurse = D.getCurrentUser()!;
  const chats = D.getConversations("fac-ilr");
  const deptChat = chats.find((c) => c.kind === "department")!;
  check("a nurse sees her department group", !!deptChat && D.isInGroup(nurse, deptChat.id));
  check("a nurse sees her facility group", chats.some((c) => c.kind === "facility"));
  check("a staff nurse does not see the heads group", !chats.some((c) => c.kind === "heads"));
  check("groups come before one-to-one chats", chats.findIndex((c) => c.kind === "direct") > chats.findIndex((c) => c.kind !== "direct"));
  check("one facility selected shows only its groups", chats.filter((c) => c.kind !== "direct").every((c) => c.facilityId === "fac-ilr"));
  blocked("an empty message is refused", () => D.sendMessage(deptChat.id, { text: "   " }));
  blocked("a 2000-character message is refused", () => D.sendMessage(deptChat.id, { text: "a".repeat(2000) }));
  const sent = D.sendMessage(deptChat.id, { text: "Bed 4 needs a new drip set" });
  check("a message is saved and shown last", D.getMessages(deptChat.id).at(-1)?.id === sent.id);
  D.removeMessage(sent.id);
  const removedView = D.getMessages(deptChat.id).find((m) => m.id === sent.id)!;
  check("a removed message stays, marked removed, without text", removedView.removed && !removedView.text);
  blocked("another facility's group is closed", () => D.getMessages(D.groupId("facility", "fac-ofa")));
  const colleague = D.chatColleagues().find((c) => /Doctor|Medical officer/.test(c.label))!;
  const dm = D.startDirectChat(colleague.id);
  check("starting the same chat twice reuses it", D.startDirectChat(colleague.id).id === dm.id);
  D.sendMessage(dm.id, { text: "Please review bed 7" });
  D.signInAs(colleague.id);
  check("the colleague has an unread message", D.getUnreadMessageCount() >= 1);
  D.markConversationRead(dm.id);
  check("reading the chat clears its unread count", D.getConversations().find((c) => c.id === dm.id)!.unread === 0);
  ```
  Review Focus 1 (moving department): as the group super admin, change another Internal medicine nurse's `departmentId` with the HR staff-update function (find its name in `lib/data/` with `grep -n "export function update" lib/data/hr*.ts lib/data/staff*.ts`), sign in as that nurse, assert `!D.getConversations().some((c) => c.id === deptChat.id)` and `blocked(... D.getMessages(deptChat.id))`.

  Review Focus 3 (hidden handover): as an Ilorin doctor, `postHandover` in the Internal medicine group about a patient the chosen nurse may not open (one registered only at Lagos). Sign in as that nurse: assert `"hidden" in view.handover!` and that `D.getAuditEvents({ patientId })` gained no "read" event from her after `markConversationRead`. Sign in as a doctor who may open the patient: the view has `patient.name`, and calling `markConversationRead` twice adds exactly one "read" event.
- [ ] **Step 2: Run the check script** — fails.
- [ ] **Step 3: Implement** `messaging-schemas.ts` and `messages.ts`.
- [ ] **Step 4: Run the check script** — all ✓.
- [ ] **Step 5: Run** `bash scripts/verify.sh` — "All checks passed."
- [ ] **Step 6: Commit** `"Messaging: chat data functions"`; add "Messaging, phase 1" to `PROGRESS.md`; commit. **Stop for the user to test.**

## Phase 2: Messages page

### Task 3: Messages page

**Files:**
- Create: `app/(app)/messages/page.tsx`, `components/organisms/messages/messages-desk.tsx`, `chat-list.tsx`, `chat-thread.tsx`, `message-bubble.tsx`, `composer.tsx`, `new-chat-dialog.tsx`
- Modify: `lib/nav.ts` (new group "Communication" after "Overview": Messages → `/messages`, resource `messages`, icon `MessagesSquare`), `components/organisms/sidebar.tsx` (count for `/messages` from `getUnreadMessageCount()`, read with its own `useData` because it is not part of `DashboardStats`)
- Test: `e2e/messaging.spec.ts`; add `/messages` to the page list in `e2e/responsive.spec.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces: `MessageBubble({ message }: { message: MessageView })`; Task 7 adds card rendering inside it.

Layout: two columns from `md:`; on a phone the list shows first and a chosen chat shows the thread with a "Back to chats" button. The chosen chat id is in the URL (`/messages?chat=<id>`) so cards and tests can link to it. Thread: newest at the bottom, sender name and label on others' messages, Lagos time, "Message removed" in grey italics, a "Remove" action on my own messages (confirm through `ConfirmProvider`). Composer: textarea labelled "Message", button "Send", Enter sends, Shift+Enter adds a line, zod errors under the box. Call `markConversationRead` when a thread opens and when new messages arrive. Empty states: "No chats yet" and "No messages yet. Say hello." Loading: the existing skeleton pattern. "New chat" dialog: search box labelled "Search colleagues" over `chatColleagues`.

- [ ] **Step 1: Write the failing e2e tests** (names from `lib/seed/staff.ts`):
  ```ts
  test("a nurse reads her department group and messages a doctor", async ({ page }) => {
    await signInAs(page, NURSE_ILR_MED);
    await open(page, "/messages");
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: /Internal medicine, Ilorin/ })).toBeVisible();
    await main.getByRole("button", { name: "New chat" }).click();
    await page.getByRole("dialog").getByLabel("Search colleagues").fill(DOCTOR_ILR_SURNAME);
    await page.getByRole("dialog").getByRole("button", { name: new RegExp(DOCTOR_ILR_SURNAME) }).click();
    await main.getByLabel("Message").fill("Bed 7 is ready for review");
    await main.getByRole("button", { name: "Send" }).click();
    await expect(main).toContainText("Bed 7 is ready for review");
    await expectNoSidewaysScroll(page);
  });
  test("cleaners have no Messages menu", async ({ page }) => {
    await signInAs(page, CLEANER_ILR);
    await expect(page.getByRole("navigation").getByRole("link", { name: "Messages" })).toHaveCount(0);
  });
  ```
- [ ] **Step 2: Run** `npx playwright test e2e/messaging.spec.ts` — FAIL (no page).
- [ ] **Step 3: Build the page and components.**
- [ ] **Step 4: Run** the e2e file — PASS on every screen size.
- [ ] **Step 5:** `bash scripts/verify.sh`; commit `"Messages page"`; `PROGRESS.md`; **stop for the user to test.**

## Phase 3: Announcements and urgent bar

### Task 4: Announcement data functions

**Files:**
- Create: `lib/data/announcements.ts`; Modify: `lib/data/messaging-schemas.ts`, `lib/data/index.ts`
- Test: `scripts/check-data.ts`

**Interfaces:**
- Produces:
  ```ts
  announcementSchema = z.object({ title: z.string().trim().min(3).max(120), text: z.string().trim().min(3).max(2000), audience: /* zod union matching Audience */, urgent: z.boolean() })
  type AnnouncementInput = z.infer<typeof announcementSchema>
  interface AnnouncementView { id: ID; title: string; text: string; urgent: boolean; sent: ISODateTime; sender: { name: string; label: string }; audienceLabel: string; read: boolean; acknowledged: boolean; counts?: { acknowledged: number; total: number } } // counts only for the sender and group or facility admins
  getAnnouncements(scope?: FacilityScope): AnnouncementView[]   // aimed at me; unacknowledged urgent first, then newest
  postAnnouncement(input: AnnouncementInput): Communication      // audience must be in announceTargets(me)
  canAnnounce(): boolean
  announceTargetsForMe(): { audience: Audience; label: string }[]
  markAnnouncementRead(id: ID): void
  acknowledgeAnnouncement(id: ID): void                          // urgent only; idempotent; refused if I am not in its audience
  getMyUrgentNotices(): AnnouncementView[]                      // my unacknowledged urgent ones, oldest first; needs only a signed-in user
  getUnreadAnnouncementCount(): number
  ```
  Audience labels: "All facilities", facility short name ("Ilorin"), "<Department>, <facility>".

- [ ] **Step 1: Write the failing checks:**
  ```ts
  D.resetDemoData();
  const oxygenSeed = buildSeed().communications.find((c) => c.title === "Oxygen plant maintenance tonight")!;
  const seedAcks = buildSeed().readReceipts.filter((r) => r.communicationId === oxygenSeed.id && r.acknowledgedAt).length;
  signIn("porter");
  const oxygen = D.getMyUrgentNotices().find((n) => n.title === "Oxygen plant maintenance tonight");
  check("a porter at Ilorin sees the oxygen notice", !!oxygen);
  blocked("a porter cannot open the announcements list", () => D.getAnnouncements());
  D.acknowledgeAnnouncement(oxygen!.id);
  D.acknowledgeAnnouncement(oxygen!.id);
  check("acknowledging removes the bar", !D.getMyUrgentNotices().some((n) => n.id === oxygen!.id));
  signIn("facility-admin");
  const counts = D.getAnnouncements().find((a) => a.id === oxygen!.id)!.counts!;
  check("acknowledging twice counts once", counts.acknowledged === seedAcks + 1, `${counts.acknowledged}`);
  signIn("hmo-rep");
  blocked("an HMO rep cannot acknowledge a hospital notice", () => D.acknowledgeAnnouncement(oxygen!.id));
  signIn("nurse");
  check("a staff nurse cannot announce", !D.canAnnounce());
  blocked("a staff nurse cannot post an announcement", () => D.postAnnouncement({ title: "Test", text: "Testing", audience: { scope: "group" }, urgent: false }));
  D.signInAs(D.getStaff({ role: "nurse" }).find((p) => p.accessLevel === "head" && p.facilityIds.includes("fac-ilr"))!.id);
  check("the Matron can announce to her facility", D.announceTargetsForMe().some((t) => t.audience.scope === "facility"));
  blocked("the Matron cannot announce to the whole group", () => D.postAnnouncement({ title: "Test", text: "Testing", audience: { scope: "group" }, urgent: false }));
  ```
  (The `signIn` helper picks the first user of that role; if the first porter or facility admin is not at Ilorin, sign in by id like the Matron line.)
- [ ] **Step 2: Run** — fails. **Step 3: Implement.** **Step 4: Run** — ✓. **Step 5: Commit** `"Announcements data"`.

### Task 5: Announcements page and urgent bar

**Files:**
- Create: `app/(app)/announcements/page.tsx`, `components/organisms/announcements/announcement-list.tsx`, `announcement-dialog.tsx`, `urgent-bar.tsx`
- Modify: `lib/nav.ts` (Announcements → `/announcements`, resource `announcements`, icon `Megaphone`, in "Communication"), `components/organisms/sidebar.tsx` (count from `getUnreadAnnouncementCount()`), `components/templates/app-shell.tsx` (render `<UrgentBar />` above `<TopBar />`)
- Test: `e2e/messaging.spec.ts`; add `/announcements` to `e2e/responsive.spec.ts`

Urgent bar: red background, white text (accessible contrast), `role="alert"`, shows the oldest unacknowledged notice: title, sender, "Read" (dialog with the full text; does not acknowledge) and "Got it" (`acknowledgeAnnouncement`). "1 of 2" when there are more. Renders for every signed-in user, cleaners and porters included. List: cards with an audience tag, "Urgent" badge, "Acknowledged by 12 of 40" when `counts` is present, "New announcement" button only when `canAnnounce()`. Dialog: "Title", "Message", "Who should see this" (from `announceTargetsForMe()`), "Mark as urgent" switch, "Post" button. Opening a card calls `markAnnouncementRead`. Empty state: "No announcements".

- [ ] **Step 1: Write the failing e2e tests:**
  ```ts
  test("a porter acknowledges the urgent oxygen notice", async ({ page }) => {
    await signInAs(page, PORTER_ILR);
    const bar = page.getByRole("alert").filter({ hasText: "Oxygen plant maintenance tonight" });
    await expect(bar).toBeVisible();
    await bar.getByRole("button", { name: "Got it" }).click();
    await expect(bar).toHaveCount(0);
  });
  test("the Medical Director posts an urgent notice and a nurse sees it", async ({ page }) => {
    await signInAs(page, MEDICAL_DIRECTOR_ILR);
    await open(page, "/announcements");
    await page.getByRole("main").getByRole("button", { name: "New announcement" }).click();
    const d = page.getByRole("dialog");
    await d.getByLabel("Title").fill("Lift 2 out of service");
    await d.getByLabel("Message").fill("Use lift 1 for trolleys until 4pm.");
    await d.getByLabel("Mark as urgent").check();
    await d.getByRole("button", { name: "Post" }).click();
    await signInAs(page, NURSE_ILR_MED);
    await expect(page.getByRole("alert").filter({ hasText: "Lift 2 out of service" })).toBeVisible();
  });
  ```
- [ ] **Step 2: Run** — FAIL. **Step 3: Build.** **Step 4: Run** — PASS.
- [ ] **Step 5:** `bash scripts/verify.sh`; commit `"Announcements page and urgent bar"`; `PROGRESS.md`; **stop for the user to test.**

## Phase 4: Handover and swap cards

### Task 6: Swap cards and system lines

**Files:**
- Create: `lib/data/swap-messages.ts`
- Modify: `lib/data/roster-swaps.ts` (`requestSwap`, `respondToSwap`, `cancelSwap`, `decideSwap`: call after the swap record is saved), `lib/data/messages.ts` (`getMessages` sets `swapId` on swap cards)
- Test: `scripts/check-data.ts`

**Interfaces:**
- Produces:
  ```ts
  postSwapCard(swap: ShiftSwapRequest, actorId: ID): Communication             // finds or creates the direct chat between from and to
  postSwapLine(swap: ShiftSwapRequest, text: string, actorId: ID): Communication // category "system", no senderId
  interface SwapCardView { swapId: ID; shiftDate: string; shiftType: string; reason: string; status: SwapStatus; fromName: string; toName: string; canRespond: boolean; conflicts: RosterConflict[] }
  getSwapCard(swapId: ID): SwapCardView                                         // reads the live swap record every time
  ```
  Line wording: "<first name> accepted the swap", "<first name> declined the swap", "Swap cancelled by <first name>", "Approved by <personLabel> <name>", "Not approved by <personLabel> <name>: <decisionNote>". The chat must not require either colleague to have messaged before.

- [ ] **Step 1: Write the failing checks:** sign in as an Ilorin nurse with a future shift; `requestSwap` to a colleague from `swapColleagues(shiftId)`; assert the direct chat between them has a message with `category === "swap"` and `swapId` equal to the new swap; sign in as the colleague: `D.getSwapCard(id).canRespond === true`; note `getUnreadMessageCount()`; `respondToSwap(id, true)`; assert `getSwapCard(id).status === "accepted"`, the chat's last message is `category === "system"` with text containing "accepted the swap", and the unread count did not go up; sign in as the Ilorin Matron, `decideSwap` approve; assert a system line containing "Approved by".
- [ ] **Step 2: Run** — fails. **Step 3: Implement.** **Step 4: Run** — ✓. **Step 5: Commit** `"Swap cards in chat"`.

### Task 7: Handover and swap cards in the thread

**Files:**
- Create: `components/organisms/messages/handover-card.tsx`, `handover-dialog.tsx`, `swap-card.tsx`
- Modify: `message-bubble.tsx` (render the cards; system lines as small centred grey text), `composer.tsx` ("Handover" button when `canPostHandover(chatId)`), the roster swap request dialog (on success, an "Open chat" link to `/messages?chat=<id>`; find it with `grep -rln requestSwap components`)
- Test: `e2e/messaging.spec.ts`

Handover card: headings "Situation", "Background", "Assessment", "What to do next"; patient name and MRN linking to `/patients/<id>`; hidden version reads "Handover about a patient you are not caring for". Handover dialog: four text areas with those labels, an optional patient picker limited to the department's inpatients the poster may open, "Post handover" button. Swap card: date, shift, reason, status badge, conflicts in amber, "Accept" and "Decline" for the colleague while pending (existing `respondToSwap`), "Open roster" link.

- [ ] **Step 1: Write the failing e2e tests:**
  - "a nurse posts a handover in her department group": open the Internal medicine group, click "Handover", fill the four boxes, pick the seeded handover patient, "Post handover"; expect the thread to contain "What to do next" and the patient's name.
  - "a colleague accepts a swap from the chat card": sign in as the seeded pending swap's colleague, open that chat, the card shows "Pending", click "Accept"; the card shows "Accepted" and the thread shows "accepted the swap".
- [ ] **Step 2: Run** — FAIL. **Step 3: Build.** **Step 4: Run** — PASS.
- [ ] **Step 5:** `bash scripts/verify.sh`; commit `"Handover and swap cards"`; final messaging section in `PROGRESS.md`; **stop for the user to test.**

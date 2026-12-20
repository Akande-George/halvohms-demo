# Progress

## Phase 1: foundation (done, 2026-12-06)

No pages yet. This phase builds everything the pages will stand on.

**What exists**

- `lib/types.ts`: every record type, shaped like HL7 FHIR R4 (Patient, Practitioner, Encounter, Observation, Condition, MedicationRequest, Claim and the rest), plus the facility tree Organisation > Facility > Department > Ward > Room > Bed.
- `lib/codes/`: ICD-10 (32), LOINC lab tests with units and ranges (51), WHO ATC drugs (72), procedures and imaging (CPT), stock items.
- `lib/permissions.ts`: what each of the 16 roles may view, create, update, approve or export.
- `lib/seed/`: the demo data (first built for "Al-Iradat Health Group"; since phase 2b it is named after the visitor's hospital). It has 3 facilities (Ilorin main hospital, Lekki sub hospital, Offa clinic), 40 staff, 44 patients, 6 HMOs and schemes, claims in every status, today's queues, admissions, theatre lists, stock, roster and audit history. Ten "story" patients are set up for the guided journey.
- `lib/data/`: the data layer. Pages call functions such as `getPatients()`, `registerPatient()`, `orderLabTest()`, `dispense()` and `recordPayment()`, and never touch localStorage. Every function checks the role's permission and facility scope, and writes the audit log.
- `resetDemoData()` in `lib/data/reset.ts` reloads the starting data.
- `scripts/verify.sh`: lint, type check, data checks (`scripts/check-data.ts`) and the production build.

**Modules affect each other**

These links are tested by `scripts/check-data.ts`:

- Check-in opens an encounter and puts the consultation fee on the invoice.
- A lab or imaging order appears in the lab or imaging queue and on the invoice.
- Dispensing takes stock from the batch that expires first and adds the drug to the invoice.
- A discharge bills the remaining bed-days and frees the bed for cleaning. It also creates a task on the cleaners' list.
- An approved claim uses up the patient's HMO benefit.

**Decisions to know about**

- All data lives in the browser (about 1.4 MB of the roughly 5 MB allowed). On the server, Next.js gets a read-only copy of the seed.
- Prescribing warns about allergies (by ATC drug class), the same drug twice, and two drugs from the same class. The doctor must give a reason to override each warning, and the reason is saved.
- HMO reps work across facilities but see only their own payer's patients, pre-authorisations and claims.

## Phase 2: app shell and dashboards (done, 2026-12-06)

You can now open the demo, pick a role and see that role's home page.

**What exists**

- **"Try the demo" page** (`/`): the group's facility tree and one staff badge per role. Clicking a badge signs in as that person.
- **Demo banner** on every page, with "Reset demo data" (asks first).
- **App shell** for signed-in pages:
  - sidebar built from the permission map (pages that come later show "Soon")
  - a slide-in menu on tablets
  - top bar with the facility switcher. Group admins also get "All facilities"; other staff are locked to their own facility.
- **Dashboard** (`/dashboard`) for every role except cleaners and porters. It shows headline tiles and short work lists picked per role, for example the queue for nurses, claims to review for HMO reps, and the facility comparison table for the group view.
- **My tasks** (`/tasks`) for cleaners and porters, with big Start and Mark done buttons. Finishing a bed clean frees the bed.
- Opening a page your role can't use shows "This page is not for your role".

**How the components are built**

- **shadcn/ui** (Radix base) supplies the basic parts: Button, Card, Badge, Select, Sheet, Table, Alert, Avatar, Skeleton, Empty. They live in `components/ui/`.
- `app/globals.css` points shadcn's colour names at our palette (restyled in phase 2b, see below).
- Everything else follows **atomic design**: `atoms/` → `molecules/` → `organisms/` → `templates/` → pages in `app/`. Each level only uses the levels below it. See `components/README.md`.
- Molecules only take props; only organisms read demo data.

**Decisions to know about**

- Demo data lives in the browser, so the server sends a skeleton first and the browser draws the real page (`BrowserOnly` + `Suspense`).
- Today's seeded queue is placed around the time you open the demo, so waiting times always look real (`lib/seed/context.ts`).
- Buttons are a little larger than shadcn's defaults so they are easy to tap on a tablet.

## Phase 2b: Halvo HMS brand, "your hospital" setup and new look (done, 2026-12-06)

The product is now called **Halvo HMS**, and the demo is built around the visitor's own hospital.

**What exists**

- **Start page** (`/`):
  - On a first visit it asks "Which hospital is this demo for?" and suggests a short code from the name, which the visitor can edit. It shows a live preview of the three facilities.
  - "Use Halvo Hospital" skips this step.
  - After setup it shows **"Where to?"**, one row per role, grouped as before.
- **Change hospital** (`/setup`, also in the account menu) rebuilds the demo with a new name.
- The name and code flow through everything:
  - group and facility names (for example "Lagoon Hospitals, Ilorin")
  - facility codes (`LAG-ILR`), staff numbers, MPI ids and staff emails
  - "Reset demo data" keeps the hospital name.
- **New look**, based on the reference screens:
  - primary colour `#4A45A8` (the client's indigo) on a cool grey canvas with white rounded cards
  - Plus Jakarta Sans font
  - pastel status pills with a dot, and stat tiles with coloured icon squares
- **Sidebar**:
  - the hospital name at the top
  - collapsible sections and live counts (for example open tasks)
  - an account card at the bottom whose menu holds switch role, change hospital name, reset demo data and sign out
- **Search palette**: press ⌘K / Ctrl K, or click the search box, to jump to pages, switch facility or run demo actions.
- **Dashboard**:
  - a friendly greeting with the date
  - icon stat tiles
  - the main work list, with times, next to a **Quick actions** card per role (actions for later phases show "Soon")

**Decisions to know about**

- The hospital profile is saved separately from the demo data (`lib/data/demo-setup.ts`), so a reset never forgets it. The setup form is checked with zod (name 2–60 characters, code 2–4 letters).
- The data schema version went up to 2, so browsers holding phase 2 data rebuild it once automatically.
- The demo banner stays fixed at the top. The sidebar and the page scroll separately, so the account card is always visible.

## Phase 3: patients (done, 2026-12-06)

**What you can try**

- **Patients** (menu or ⌘K): search by name, MPI id, MRN, phone or NIN. Badges show who is admitted or has allergies.
- **Found at other facilities**: type 3+ letters of a name registered only at another branch. Front desk can "Register at" this facility (same MPI id, new MRN). Doctors and nurses see an "Emergency access" link.
- **Register patient**: zod-checked form with consent (NDPA 2023). Type a name and date of birth close to an existing patient (try Yetunde Ogunleyi, 25 Dec 1985) to see the duplicate warning. Registering anyway needs a reason.
- **Patient chart**: banner (MRNs, allergies, insurance, admitted ward) plus tabs: Summary, Visits, Results, Medicines, Billing, Documents, Privacy and consent. Each role only sees the tabs it is allowed (a cashier gets no clinical notes; an HMO rep gets Summary and Claims only).
- **Break glass**: as a doctor, open a Lagos-only patient from Ilorin. You must give a reason; the chart then shows a red "Emergency access" strip and the access log flags it.
- **Privacy tab**: consent by purpose (withdraw or record new), who has opened the record, and a patient access report.

**Behind the scenes**

- Wards are now realistically busy: 42 of 62 beds (about 68%), filled with patients who suit each ward (only women on maternity, children on paediatrics). There are 81 patients in total.
- New data functions: `getPatientList`, `searchGroupIndex`, `getRecordAccessHistory`, `registrationFacilities`, `canUseBreakGlass`.
- The app now ignores the computer's dark mode setting (it has one light theme), so form fields always look right.
- New data checks cover occupancy, the group index, registering at a second facility, break glass and cashier minimum access.

## Phase 4: appointments and queue (done, 2026-12-06)

**What you can try**

- **Appointments** (menu): one day at a time (arrows or date box). Front desk can **book** (a doctor cannot be double-booked, and times in the past are refused), **check in** (gives a queue number and sends the patient to the queue), **cancel** with a reason, or mark **did not attend**. Doctors can switch on "Only my appointments".
- **Referrals waiting**: patients referred from another branch (try Ibrahim Musa, referred from the Offa clinic). "Book" fills in the form and marks the referral as received.
- **Queue** (menu): a board with three columns: waiting for vital signs → ready for doctor → with doctor. Emergencies go to the top in red, and long waits turn amber, then red.
  - Nurse: **Take vitals** saves LOINC vital signs with high/low arrows, then moves the patient on.
  - Doctor: **Call in**, then **Finish visit** or **Refer** to another facility (the referral letter is saved and the patient appears in that facility's inbox).
  - Front desk: **Walk-in** (search the patient, pick a doctor, tick Emergency if needed).
- The dashboard's "Today's queue" card links to the queue, and the Book appointment, See next patient and Triage quick actions now work.

**Behind the scenes**

- New data views in `lib/data/front-office.ts`: `getAppointmentBook`, `getQueueBoard`, `getReferralInbox`, `getBookingOptions`, `getReferralTargets`. They add names to the records; the booking and check-in rules stay in `appointments.ts` and `encounters.ts`.
- New parts: `PatientPicker` (search and pick a patient, reused in forms) and `QueueTicket` (one card on the board).
- New data checks follow one patient through booking, the double-booking guard, walk-in, triage, consultation, referral and finishing the visit.

## Phase 5: consultation (done, 2026-12-06)

**What you can try** (sign in as Doctor)

- On the **Queue**, "Call in" (or "See now") opens the **consultation screen** for that visit. "Continue" reopens it.
- **Consultation note** in SOAP format, saved with a time stamp.
- **Diagnoses**: search ICD-10 by words or code ("malaria", "B50", "tonsil"), mark as confirmed or provisional, and confirm later. The list now has 88 common Nigerian diagnoses.
- **Tests and scans**: lab tests by LOINC (shorthand works: "FBC", "LFT", "E/U/Cr", "sugar") and imaging by CPT, with routine, urgent or stat priority. Each order goes to the lab or imaging work list and onto the invoice. Imaging gets a PACS accession number.
- **Prescription**: search generic or brand names ("Coartem", "Amoxil"). The patient's allergies and current medicines are checked first:
  - allergy (red), duplicate drug, or same drug class (amber);
  - each warning needs a reason before "Prescribe anyway" works, and the reason is saved on the prescription and in the audit log;
  - try Oluwakemi Adebayo (penicillin allergy) with amoxicillin.
- Right-hand panel: allergies, today's vital signs, ongoing problems and current medicines.
- **Finish visit** (needs at least one diagnosis, so the visit can be billed and claimed) or **Refer** to another facility. A finished visit becomes read-only.

**Behind the scenes**

- New data view `getConsultation(encounterId)` in `lib/data/consultation.ts`. Opening it is audited.
- New reusable `CodeSearch` molecule for ICD-10, LOINC, CPT and ATC lists.
- The referral dialog now takes a small "visit to refer" object, so the queue and the consultation screen share it.
- New data checks run a full consultation: note, diagnosis, lab and imaging orders, the allergy override, the duplicate warning, the pharmacy queue, and a read-only finished visit.

## Phase 5 follow-up: privacy fix (2026-12-06)

- The consultation screen now follows the same "other branches' records" rule as the chart (`lib/data/visibility.ts`), and a visit at another branch cannot be opened by its link.

## Phase 6: laboratory (done, 2026-12-06)

**What you can try** (sign in as Lab scientist, open **Laboratory**)

- Work list in four tabs: **To collect**, **To test**, **To sign off**, **Signed off today**, each with a count. Stat and urgent tests come first; tests past their turnaround time are marked.
- **Collect sample** labels it with a barcode. **Reject sample** (haemolysed, clotted, too little…) sends it back to "To collect" with the reason shown.
- **Enter result**: number with its UCUM unit and normal range, or pick from options (e.g. malaria parasite: Not seen, Seen +…). The flag (high, low, critical, abnormal) shows as you type.
- **Review and sign off**: a critical value (e.g. haemoglobin 5.8 g/dL) cannot be signed off until you record who you phoned and what was said.
- A scientist whose licence has expired (the Offa scientist in the demo) can still collect and enter, but not sign off.
- Results appear on the doctor's consultation screen next to each order (marked "not yet signed off" until final) and on the patient chart, with the critical call shown.

**Behind the scenes**

- `getLabWorklist` in `lib/data/laboratory.ts`; `rejectSample` and the sign-off rules in `lib/data/orders.ts`.
- Every lab and imaging step now checks the order is at one of the user's facilities.
- New data checks cover the whole lab flow, the facility lock and the licence rule.

## Phase 7: pharmacy (done, 2026-12-06)

**What you can try** (sign in as Pharmacist, open **Pharmacy**)

- **Prescriptions** tab: each prescription shows the generic name, ATC code, dose, how often, how long and quantity; the patient; who prescribed it and how long it has waited; HMO or "Cash patient"; allergies; any warning the prescriber overrode (with their reason); and the stock on hand.
- **Dispense**: shows which batches will be used (earliest expiry first) and asks you to confirm you counselled the patient. If stock is short, **Part dispense** gives what is there and keeps the rest on the queue. The drug goes onto the patient's invoice.
- **Query prescriber**: puts a prescription on hold with your question. The doctor sees "On hold at pharmacy" and your question on their consultation screen. **Query answered** puts it back on the queue.
- **Stock** tab: drugs with quantity against the reorder level, nearest expiry, and "Low stock", "Expires within 90 days" and "expired on shelf" flags. Search, "Only items needing action", and open a row to see its batches. Expired batches can be **written off**.
- **Dispensed today** tab: every handover with time, batch and pharmacist.

**Behind the scenes**

- `getPharmacyQueue` and `getDispensedToday` in `lib/data/pharmacy-board.ts`; `previewDispense`, `holdPrescription`, `resumePrescription` and `writeOffExpired` in `lib/data/pharmacy.ts`. Dispensing now needs `{ counselled: true }`.
- Dispensing, cancelling and stopping prescriptions check the prescription is at one of the user's facilities.
- Seeded prescriptions now get a course length that matches their quantity (60 tablets twice daily = 30 days).
- New data checks cover hold and resume, counselling, the batch order, part dispensing, the invoice, write-offs and the facility lock.

## Phase 8: inpatient (done, 2026-12-06)

**What you can try** (sign in as Nurse or Doctor, open **Wards and beds**)

- **Bed map**: every ward with its beds. Occupied beds show the patient, age and sex, day of stay, reason, an allergy tag and "doses due". Free, reserved, being cleaned and out-of-service beds are shown differently. Totals at the top (beds occupied, free, being cleaned).
- **Admit** (doctor): click **Admit** on a free bed and choose the patient, or press **Admit** at the end of a clinic consultation and pick a bed. Ward rules are enforced: men and women go to their own medical wards, children under 16 to the children's ward. The bed charge goes on the invoice.
- **Patient's ward page** (click an occupied bed): allergies, latest vital signs, diagnoses, and:
  - **Drug chart** (medication administration record): new prescriptions show "not yet on the drug chart"; the nurse clicks **Add to drug chart** (first dose, hours apart and number of doses are filled in from the prescription). Each dose shows Due, Due now or Overdue. **Give** records the nurse and time; **Not given** records refused, held or missed with a note. A dose cannot be given more than an hour early, or recorded twice.
  - **Nursing notes** by shift (morning, afternoon, night).
  - **Take vital signs** (same form as triage), **Move bed** (old bed goes for cleaning, days so far are billed), **Ward round** (opens the consultation screen to write notes, order tests and prescribe).
  - **Discharge** (doctor): a summary is drafted from the stay's diagnoses and treatment; empty headings must be filled in. Discharging bills the remaining bed-days, saves the summary to the patient's documents, sends the bed for cleaning and stops doses still due.
- Most seeded inpatients now have drug charts (doses since admission given, the next ones due) and a nursing note.

**Behind the scenes**

- `getWardOverview`, `getFreeBeds` and `getInpatientView` in `lib/data/wards.ts`; `admitDirect`, `wardRuleProblem` and `suggestSchedule` added to `lib/data/inpatient.ts`.
- Every inpatient action checks the stay is at one of the user's facilities. Admitting and discharging also need permission to write clinical notes (doctor's decision).
- The vitals form is shared between triage and the ward (`components/organisms/clinical/vitals-dialog.tsx`).
- Seed: `lib/seed/ward-medicines.ts` charts usual medicines per condition, skipping any the patient is allergic to.
- New data checks cover the ward rules, double admission, charting, giving and refusing doses, notes, the nurse limits, the facility lock, moving bed and discharge.

## Phase 9: billing (done, 2026-12-06)

**What you can try** (sign in as Cashier, open **Billing**)

- **Top tiles**: money collected today (split into cash, POS and transfer), what patients still owe, how many bills have a balance, and the HMO share on today's bills.
- **Bills to collect**: every bill with something left to pay, biggest first. Search by patient name, MRN or bill number. Each shows how old it is, whether the visit or admission is still open, and who pays (an HMO or "Self-pay").
- **Open a bill**: charges grouped by department (consultation, lab, drugs, bed and ward ...). Lines the HMO covers are tagged "HMO". Totals show the bill total, the HMO share (collected through claims), what the patient pays, what they have paid, and the balance.
  - **Take payment**: the amount starts at the full balance; type less for a **part payment**. POS and bank transfers need the reference from the slip. You cannot take more than the balance.
  - A **receipt** appears straight away, with the hospital, receipt number, method, amount and balance left. **Print** prints only the receipt.
  - **Add item**: search the price list and add something to the bill (e.g. an ECG). The HMO split is worked out automatically.
  - **Void bill**: only for bills with no payments, and needs a reason. The bill is kept, marked void.
- **Today's payments**: the till for today, with a receipt for each payment.
- **Price list**: the facility's prices by category. Admins can change a price (new bills use it; issued bills keep theirs).
- On the patient chart, bill numbers now open the bill.

**Behind the scenes**

- `getBillingDesk`, `getBillView` and `getReceipt` in `lib/data/cashier.ts`; `addInvoiceItem` added to `lib/data/billing.ts`.
- Opening a bill, taking payment, voiding, adding items and reading or changing prices all check the facility. The till no longer accepts "insurance" as a payment method (HMOs pay through claims).
- New data checks cover part and full payment, receipts, overpaying, references, voiding rules, adding items, price changes and the facility lock.

## Phase 10: insurance and claims (done, 2026-12-06)

**What you can try**

As **Cashier** (the hospital's HMO desk), open **Insurance and claims**:
- **Top tiles**: money waiting for HMOs, queries to answer, approved but not yet paid, and paid in the last 30 days.
- **Claims**: every claim, with filters by status (draft, submitted, queried, approved, rejected, paid) and a search. Open a claim to see:
  - its lines with proper codes (LOINC tests, ATC drugs, CPT scans);
  - its ICD-10 diagnoses;
  - the PA code;
  - a history timeline;
  - warnings (for example, no diagnosis yet, or a service that needs a PA code).
- What you can do on a claim:
  - **Submit to HMO**.
  - **Edit diagnoses** on drafts and queried claims.
  - **Answer and resubmit** a queried claim. An answer is required.
  - **Record HMO payment** with the bank reference.
- **Ready to claim**: bills with an HMO share and no claim yet. **Create claim** builds a draft from the bill. Bills whose visit is still open are shown greyed out ("Visit still open").
- **Pre-authorisations**: request approval before costly care, and answer the HMO's questions in a short conversation on each request.
  - When you request one, pick the patient (their cover is checked straight away), the services from the price list, and the ICD-10 diagnosis.
- **Eligibility check**: is the patient covered, how much is left this year, the co-pay, and which services need pre-authorisation. Each check is written to the audit log.
- **Reconciliation**: for each HMO, what was claimed, approved, paid, still owed and disallowed. Overdue payers are flagged.

As **HMO representative** (Harmattan Health HMO), the same page becomes a **review desk**:
- You see only your own enrollees' claims, at every facility.
- **Review** a claim: approve in full, approve part (with an amount), query or reject. Anything other than a full approval needs a note.
- **Decide** pre-authorisations: approve (this issues a PA code), ask a question, or deny.

As **Doctor**, the page shows **Pre-authorisations** and the **Eligibility check** only.

**Behind the scenes**

- `getInsuranceDesk` and `getClaimView` are in `lib/data/claims-desk.ts`. `claim-items.ts` turns bill lines into claim lines, and both the seed and live claims use it.
- Changes in `insurance.ts`:
  - new `setClaimDiagnosis` and `searchPreAuthServices`;
  - facility and payer checks on every claim and pre-auth action;
  - zod schemas for every insurance form.
- Permission changes:
  - the cashier can now prepare and submit claims and request pre-authorisations;
  - the Insurance menu item needs "insurance" view, so doctors and front desk can open it.
- Claim numbers on the patient chart link to the claim.
- 39 new data checks cover the whole loop (draft, submit, query, answer, part approval, paid, reconciliation), pre-authorisations, and the facility and payer limits.

## Phase 11: inventory and procurement (done, 2026-12-06)

**What you can try**

As **Store officer**, open **Inventory** (or use "Ward requests" or "Receive goods" on the dashboard):
- **Top tiles**: items low or out of stock, items expiring within 90 days, open requisitions, and money still on order with suppliers.
- **Stock**: every drug and supply item, with filters (drugs or supplies, only items needing action) and a search. Open a row to see its batches with expiry dates.
  - **Count**: correct a batch after a shelf count. A reason is required, and it goes on the ledger.
  - **Write off**: an expired batch. The batch stays on record with quantity 0.
- **Requisitions**: wards ask the store for items. Each line shows how much is in stock.
  - **Approve**, or **Reject** with a reason. You cannot approve your own request.
  - **Issue items**: takes them out of stock, earliest expiry first. If any line is short, nothing is issued.
- **Purchase orders**: draft → **Send to supplier** → **Receive goods**.
  - The goods received note asks for the batch number and expiry from each pack (required for drugs, and expired stock is refused).
  - A short delivery leaves the order "Part received".
  - **Cancel** needs a reason and is only allowed before anything arrives.
- **Transfers**: ask another facility for stock. The sending store **Dispatches** (stock leaves there) and lists the exact batches. The receiving store **Signs for delivery**, and the same batches with the same expiry arrive.
- **Stock movements**: the ledger of every time stock went up or down (received, dispensed, issued, transferred, counted, written off), with the reference and who did it.

As **Nurse**, **Lab scientist**, **Pharmacist** or **Theatre coordinator**, the page shows your **Requisitions** and the **Stock**. "New requisition" starts on your own department. The "Ask the store" quick action opens it.

**Behind the scenes**

- `inventory.ts` now holds stock only:
  - `assertEnoughStock` checks every line before anything moves;
  - stock counts use the new zod schema;
  - new `writeOffExpiredStock` and `searchStockItems`;
  - facility checks on every action.
- The new `procurement.ts` holds requisitions, purchase orders (with per-line received counts) and transfers (which record the batches dispatched). Every action is in the audit log.
- `inventory-desk.ts` builds the page data.
- Types gained who-and-when fields (approved, issued, sent, dispatched, received) plus reasons.
- Nurses and theatre coordinators can now raise requisitions. Asking another facility for stock is a store job.
- 39 new data checks cover the requisition, purchase order and transfer loops, stock counts, and facility limits.

## Phase 12: HR (done, 2026-12-06)

- **Staff and HR page** (`/hr`): staff directory, licence alerts (MDCN, NMCN, PCN, MLSCN, RRBN; alert 90 days before expiry), leave requests to approve or reject (a rejection needs a reason), and a daily attendance board that HR can correct (with a reason). Each staff member has a profile page (`/hr/staff/…`) to edit details, renew a licence, and suspend, record an exit or bring someone back. Nothing is deleted.
- **My leave and attendance** (`/my-leave`): every staff member except cleaners, porters and HMO reps can clock in and out, see the leave they have left, ask for leave and withdraw a request still waiting. The leave rules: only working days count; no overlapping leave; a request cannot go over the balance; sick leave can be backdated up to 7 days; leave cannot cross into next year.
- **Links to other modules**: approved leave blocks clock-in and attendance corrections on those days, and the roster (phase 13) will use it for conflict warnings. Opening a staff record and every HR change goes to the audit log. Also fixed: "expires in N days" was one day out everywhere.

**Test by hand**

1. Nurse: open "My leave and attendance", ask for 2 days of annual leave, and watch the day count and balance update.
2. HR officer: on Staff and HR → Leave, approve it. Reject another request and check that an empty reason is refused.
3. HR officer: on Licences, renew Maryam Sulaiman's expired licence (an expiry date in the past is refused). On Attendance, correct the absent doctor to present.

## Phase 13: roster and on-call (done, 2026-12-06)

- **Roster page** (`/roster`): a weekly shift grid (morning, afternoon, night) with week arrows, search and a department filter; an on-call list for every night with gaps highlighted; swap requests; and "My shifts" for each staff member. HR officers and facility admins build the roster; everyone else sees it and manages their own swaps.
- **Conflict rules**: red problems stop a shift (approved leave, expired licence, suspended or exited, the same shift twice, a past day). Amber warnings need a reason to save anyway (two shifts on one day, a morning straight after a night, more than 5 shifts a week, a night shift while on call). Swaps go colleague first, then the roster manager; approving moves the shift. Nothing is deleted, and every change goes to the audit log.
- **Links to other modules**: uses HR leave, licences and employment status from phase 12; the grid shows on-call next to shifts, and swap cards show what the change would mean for the colleague.

**Test by hand**

1. HR officer: open Roster and on-call, go to next week and press + on an empty day. Pick a night shift for someone with 5 shifts, see the warning, and save it with a reason. Try Maryam Sulaiman (expired licence) and see the shift is blocked.
2. HR officer: on Swaps, approve or reject (a reason is needed) Dr Abdullahi's swap. On On-call, fill the Sunday gap.
3. Nurse: on Swaps, accept Maryam's request. On My shifts, ask a colleague to take one of your shifts.

## Phase 14: group admin (done, 2026-12-07)

- **Facilities** (`/admin/facilities`): the group as a tree, each with its departments, wards, beds, staff and prices. A group admin adds a sub hospital or clinic under a hospital (a main hospital has no parent; nothing sits under a clinic), picks starter departments, and the new facility copies its parent's price list so billing works straight away. Admins can edit details, add departments and add wards (bays, beds and the bed charge are created for you).
- **Users and roles** (`/admin/users`): change someone's role, facilities and two-factor sign-in, always with a reason that goes in the audit log. Rules: not yourself, not the demo sign-in accounts, clinical roles need a valid licence and two-factor, no stranded shifts. A "Roles and permissions" tab shows exactly what each role may do. **Reports** (`/reports`): activity, money, claims, diagnoses and staffing per facility for 7, 30 or 90 days, with bar charts and CSV export (HMO reps see only their own HMO).
- **Audit log** (`/admin/audit`): every read and change, filter by person, action, record type and date, break-glass entries highlighted with their reason, "Show more" and a CSV export that is itself logged. Patients show by group ID only.

**Test by hand**

1. Group super admin: Facilities, "Add a facility", add a sub hospital in Ibadan under Ilorin. Check it appears in the facility switcher, then add a ward to it.
2. Users and roles: change a nurse's facilities to include the new hospital (try saving without a reason first). Open "Roles and permissions" and pick a role.
3. Reports: switch between 7, 30 and 90 days, download a CSV. Audit log: turn on "Break-glass only", then off, and find your own changes at the top.

## Phase 15: theatre and imaging (done, 2026-12-07)

- **Theatre** (`/theatre`): a day list grouped by theatre, with day arrows. Book an operation (patient, procedure with its CPT code, theatre, time, surgeon, assistant, anaesthetist, scrub and circulating nurse); a busy theatre blocks the booking, and a team member in another operation is a warning. The patient cannot go in until the pre-op checklist is ticked; completing needs the post-op checklist and theatre notes, and puts the procedure fee on the bill. Move or cancel always asks why.
- **Imaging** (`/imaging`): radiographer work list in four steps: to scan → to report → to sign off → signed off today. "Scan done" gives the study a DICOM Study Instance UID next to its accession number, ready for a PACS later. Reports have findings and an impression; sign-off needs a current RRBN or MDCN licence, and the report then shows on the chart.
- **Security fixes** from the automated review: group-wide audit entries (sign-ins, access changes) are only shown to group admins or to colleagues at the same facility, and only a group admin can grant or change the facility admin role. Admin roles must keep two-factor sign-in.

**Test by hand**

1. Theatre coordinator: open Theatre, open today's appendicectomy, try "Patient in theatre" (blocked), tick the rest of the pre-op list, start, tick post-op, write theatre notes and complete. Book a new operation for tomorrow and try the same theatre at the same time.
2. Radiographer: open Imaging, press "Scan done", write the report (try without an impression first), then review and sign off.
3. Cashier: find the operation fee on Abdulrahman Saliu's bill.

## Phase 16: guided journey (done, 2026-12-07)

- **Guided journey** (`/journey`, open to every role): Tajudeen Lawal, an NHIA patient in Ilorin, walked through seven steps: registration, check-in and triage, consultation, laboratory, pharmacy, billing and the NHIA claim. Each step says what happens in plain words and shows live status from the real records ("1 of 2 tests signed off", "Claim CLM-NHIA-00905 is submitted").
- **"Go as …" buttons** sign you in as the right person for that step (the visit's own doctor, the lab scientist, the pharmacist, the cashier, and the NHIA desk officer to review the claim), switch to Ilorin and open the module. The page shows how far you have got and which step is next.
- The data check walks the whole journey with the real functions and confirms each step moves on: consultation → lab → pharmacy → billing → claim → all seven done.

**Test by hand**

1. Any role: open Guided journey from the menu. Press "Go as Dr Chinedu Okafor", call Tajudeen in, write a note, add a diagnosis (I10), order a fasting glucose, prescribe, and finish the visit.
2. Back on Guided journey, follow each "Go as …" button in turn: lab (collect, enter, sign off), pharmacy (dispense), billing (take his share), then create and submit the NHIA claim and review it as the NHIA officer.
3. Watch the progress bar reach 7 of 7. Use "Reset demo data" to start again.

## Phase 17: polish and README (done, 2026-12-07)

- **Review of every page** (24 screens, signed in as group super admin) at tablet widths of 820px and 768px: no page scrolls sideways, no console errors, every form field and switch has a label, and no image is missing its text alternative.
- **Fixes**: the patient chart and the consultation page now have a proper page heading (the patient's name), which screen readers use to jump around. The "Facilities side by side" table on the group dashboard gained a loading state and an empty state.
- **Lighthouse accessibility**: 100 on reports and the patient chart. One known note remains: the round initials on the account button are not read aloud, because the button already says "Account menu for <name>", which is clearer.
- **README** rewritten with run steps, how to check everything (`npm run verify`), where to start a demo, how the code is organised, how to move to a real database, and deploy notes. `package.json` now states the Node version (20.9 or newer). Nothing has been deployed.

**Test by hand**

1. Read `README.md` and follow "Run it on your computer" from a fresh terminal.
2. Run `npm run verify` and wait for "All checks passed."
3. On a tablet (or a browser window about 800px wide), open the dashboard, a patient chart and the guided journey, and scroll through each.

## Review against CLAUDE.md and Helium OS (2026-12-07)

**CLAUDE.md**: all 15 modules have working pages, the seed minimums pass (81 patients, 40 staff, 3 facilities, 72 drugs, 51 lab tests, 88 ICD-10 codes, 6 HMOs, claims in every status), and the rules (kobo, UTC, no hard delete, audit, break glass, two-factor flag, facility scope) are covered by the data checks.

**Helium OS** (heliumhealth.com/helium-os): features Halvo HMS already had: scheduling and calendar, outpatient flow, queue control, nursing notes and vitals, e-prescribing, e-labs, order tracking, inpatient care and beds, discharge billing, payments by cash, transfer, POS and insurance, claims and reconciliation, operational reports and analytics, role-based access, audit trail, multi-location, inventory, imaging ready for PACS, procedures in theatre, team management.

Features being added, phase by phase:

| Helium OS feature | Halvo HMS phase |
| --- | --- |
| Timeline charting, document management (uploads), medical reports, smart encounter forms, AI scribe | 18 |
| Drug formularies, tariff and scheme management, store and consumables billing | 19 |
| Immunisation, antenatal care and labour, antenatal risk scoring | 20 |
| Chemotherapy, clinical tasks across teams | 21 |
| Telemedicine, patient portal, sign-in code for two-factor | 22 |
| SMS, WhatsApp and email messages, integrations (QuickBooks, Zoho CRM, LIS, PACS), HR payroll | 23 |

## Phase 18: phone layout and clinical records (done, 2026-12-07)

- **Phones**: every page checked at 390px wide (none scrolls sideways). Stat tiles stack the icon above the number on phones; swipeable tab strips no longer show a scrollbar; the facility switcher says "All facilities" on phones.
- **Timeline** tab on the patient chart: visits, admissions, vital signs, diagnoses, results, medicines and documents on one dated line, newest first, with abnormal readings flagged and filters by type.
- **Documents**: upload a PDF or image (up to 400 KB, kept in the browser; the upload is refused cleanly if storage is nearly full). Front desk and records staff file scans and consent forms but cannot open clinical letters. "Filed in error" hides a document but keeps it, with the reason, in the audit log.
- **Medical reports and sick notes**: a draft is built from the chart (diagnoses with ICD-10 codes, current medicines, last visit); the doctor edits, saves and prints it on the facility letterhead with their licence number (`/print/documents/<id>`, no menu on paper).
- **Smart encounter forms**: seven specialty forms (general, fever and malaria, hypertension and diabetes, paediatrics, obstetrics, surgery, eye clinic). A form fills only the empty parts of the SOAP note and offers one-click ICD-10 diagnoses and lab orders.
- **Scribe**: dictate with the browser's speech service (Chrome, Edge), or use the sample, then "Sort into the note" puts each sentence into subjective, objective, assessment or plan. It works on simple word rules, so it needs no AI service; a warning says Chrome sends audio to Google.

**Test by hand**

1. As the doctor, open Tajudeen's consultation from Guided journey. Choose "Hypertension and diabetes review", add E11.9 with one click, press "Use a sample dictation", then "Sort into the note".
2. Open his chart: the Timeline tab shows today's vital signs flagged as abnormal. In Documents, write a medical report, then "Save and print".
3. As front desk, upload a photo of a card on the Documents tab. Check you cannot see the medical report.

## Phase 19: formularies, tariffs and supplies billing (done, 2026-12-07)

- **HMO tariffs** (Billing, "HMO tariffs" tab): each HMO or NHIA can have agreed prices, as a percentage of the list price by category (for example NHIA pays 75% of list for lab tests) plus fixed prices for single services (NHIA: GP consultation ₦5,000). A "compare prices" list shows list price beside the HMO price. Facility and group admins can edit a tariff; cashiers can only look. Covered lines on a bill now use the HMO price and say "HMO tariff price". Bills made in the seed follow the same rules.
- **Drug formularies** (Pharmacy, "Formulary" tab): the drugs each facility prices and stocks (Offa keeps fewer than Ilorin), with price, stock and each scheme's drug list. NHIA does not pay for six drugs (for example losartan, cefuroxime). Admins can switch a drug on or off a scheme's list.
- **On the prescription form** the doctor sees whether the drug is on the formulary and in stock, and whether the patient's scheme pays for it. This never blocks. If the drug is off the scheme's list, it goes on the bill as the patient's to pay, with a note.
- **Supplies used** card on the consultation and ward pages: a nurse or doctor enters cannulas, giving sets, syringes or gloves used. They come out of stock ("Used for a patient" in stock movements) and go on the bill in one step. If anything fails, nothing is taken.

**Test by hand**

1. As the facility admin, open Billing, then "HMO tariffs". Edit Zuma Rock, set consultation to 80% and save. Try 5% to see the refusal.
2. As the specialist (Dr Chinedu Okafor, through Guided journey), open Tajudeen's consultation and add losartan: the form says NHIA does not pay for it. Then add one IV cannula in "Supplies used": it shows ₦720 (NHIA price).
3. As the pharmacist, open Pharmacy, then "Formulary", and search "losartan".

## Add, edit and archive, and confirm before permanent saves (done, 2026-12-07)

- **Drug catalogue** (Pharmacy, "Drug catalogue" tab): pharmacists and admins can add a drug (generic name first, WHO ATC code, strength, form, route), edit it, archive it and restore it. A new drug gets a price at every facility. Archived drugs cannot be prescribed; past records keep their name.
- **Store item catalogue** (Inventory, "Item catalogue" tab, store staff): the same for consumables, reagents, linen and equipment. Archived items cannot be requested or ordered.
- **Price list**: "Add a service" adds a new charge (for example ear syringing, code SVC-001). "Edit" now has "Remove from list"; removed items show under "Removed from the list" with Restore. Bed charges follow their ward.
- **Facilities page**: click a department to rename or archive it. Click a ward to change its name, type, daily charge or who it takes, add or remove beds, or close it (refused while patients are in it). Archived departments and wards can be restored. Group admins can close a sub hospital or clinic and reopen it later; the main hospital cannot be closed.
- **Confirm before saving**: vitals, triage, diagnoses, nursing notes, doses given, lab and imaging results and sign-off, prescriptions, dispensing, payments, registration, referrals, consent, documents, medical reports, discharge, theatre notes, supplies and "Finish visit" now show a "Save this…?" box with a summary of what will be saved. "Go back" is the default and keeps what you typed. Nothing is ever hard deleted.

**Test by hand**

1. As a nurse, open a patient on the ward and add a nursing note: a confirm box appears. Press "Go back", then save for real.
2. As the facility admin, open Facilities and click "Male medical ward": remove an empty bed, add one, then try "Close ward" (it is refused because patients are in it).
3. As the pharmacist, add "Dihydroartemisinin + piperaquine" in "Drug catalogue", then archive it and switch on "Show archived".
4. As the facility admin, add a service on Billing, Price list, then remove it and restore it.

## Phase 20: immunisation, antenatal care, labour and risk scoring (done, 2026-12-07)

- **Immunisation** (new menu item): Nigeria's routine schedule (NPI): birth doses, 6, 10 and 14 weeks, 9 and 15 months, HPV for girls aged 9 to 14, and Td in pregnancy. Vaccines use CVX codes (MenAfriVac has a local code). The clinic list shows who is due or overdue (overdue first) and who is coming up in the next 30 days.
- **Immunisation card** (patient chart, "Immunisations" tab): every dose grouped by visit with Given, Due, Overdue, Not yet due or Missed. Record a dose given today (batch number and vial expiry, an expired vial is refused), copied from the child health card (with its date), or not given (a reason is required). Doses cannot be given too early, twice, or out of order.
- **Maternity** (new menu item) has three tabs. The antenatal register is sorted highest risk first and shows missed visits. The labour ward lists women in labour with warnings. Recent births covers the last 6 weeks.
- **Pregnancy record**: book from the board or the chart's "Pregnancies" tab. The expected delivery date is worked out from the last period (LMP + 280 days). Record antenatal visits (BP, weight, fundal height, fetal heart, urine protein, Hb, presentation). BP and weight also go into vital signs.
- **Antenatal risk score**: points for age, parity, past caesarean, stillbirth or heavy bleeding, height, twins, diabetes, high BP, HIV, sickle cell, pre-eclampsia, breech at 36 weeks or later, anaemia, bleeding and being overdue. 0 to 1 is low, 2 to 3 moderate, 4 or more high. Each factor shows its points, with advice. A high-risk woman booked at a primary care clinic is told to be referred.
- **Labour and partograph**: "Start labour", then checks of cervix, fetal heart, contractions, liquor and BP. The WHO partograph chart has alert and action lines and a table of every check. Warnings appear for falling behind the alert line, crossing the action line, an abnormal fetal heart, meconium, blood-stained liquor and very high BP.
- **Birth**: record the mode, blood loss, perineum and each baby (twins allowed). A live baby becomes a new patient straight away, with its own MPI id and MRN, linked to the mother and with her consents. Birth vaccines are then due. A vaginal birth puts the delivery fee (59400) on her bill. Blood loss of 500 mL or more (1000 mL for a caesarean) is flagged as postpartum haemorrhage.
- **Who can use it**: doctors, specialists and nurses (midwives) can view and record; admins can too. Pharmacists, cashiers and other roles cannot see either menu.
- Babies now show their age in days, weeks or months (not "0 years") on the chart, the patient list and the consultation page.
- Seed: 14 pregnancies (Fatimah at 38 weeks with a breech baby and anaemia, pre-eclampsia in Lagos, a 40-year-old para 6 in Offa, and more), 2 women in labour (one behind the alert line), 3 recent births including Lagos twins, and about 180 vaccine doses with some children overdue.
- Note: since the move to Next.js 16.5 (earlier today), the development server shows a "Could not validate instant" message on every page. It is only a development check: our shared layout waits for the browser's demo data before drawing a page. The production build is not affected.

**Test by hand**

1. As the specialist (Dr Folasade Ogunbiyi), open Maternity, then "Labour ward", then Chiamaka Igwe's partograph. Add a check (cervix 7, fetal heart 138, contractions 4), then "Record birth" with a boy of 3150 g. Open the baby's record: BCG, OPV 0 and hepatitis B are due.
2. On the "Antenatal register" tab, open Fatimah: moderate risk, because of the breech baby and anaemia. Record a visit with BP 150/100 and urine protein 2+, and see her move to high risk.
3. Open Immunisation, pick the 7-week-old baby and record Penta 1 with batch PEN4821B. Try an expiry date in the past to see the refusal.
4. Sign in as the pharmacist: neither Maternity nor Immunisation is in the menu.

## Administrator role and adding staff (done, 2026-12-07)

- **New role, Administrator** (Mr Olawale Akintola, systems administrator, all three facilities). Adds staff, gives them a role and facilities, and turns on two-factor sign-in. Following the minimum-access rule, an Administrator cannot open patients, bills or claims. Their dashboard shows licence alerts and an "Add staff member" shortcut.
- **Add staff member** (Users and roles page, top right) asks for: name, sex, phone, work email, role, job title, start date, facilities and department. Clinical roles also need their practising licence (number and expiry) from the right regulator: MDCN, NMCN, PCN, MLSCN or RRBN. The new person gets the next staff number (for example HLV-0042) and can sign in at once.
- **Who can add staff and change roles**: the group super admin, facility admins, Administrators and HR officers. HR used to be able to look at users only. Each can only hand out roles below their own, so nobody can promote themselves:
  - group super admin: any role
  - facility admin: any role except group super admin and facility admin
  - Administrator and HR officer: any role except the four that manage access (group super admin, facility admin, Administrator, HR officer)
- **Rules**: an expired licence is refused, and so is an email or licence number already on file. Two-factor sign-in is required for clinical staff and for anyone who manages access. A facility admin can only give access to their own facility. Every new staff member is written to the audit log.
- The menu section "Group admin" is now called "Administration", because HR and Administrators use it too.

**Test by hand**

1. Pick "Administrator" in the role picker, then press "Add staff member" on the dashboard. Add a nurse at Ilorin and leave the licence empty: the form says what is missing. Add licence RN 445566 with an expiry next year and save. She appears in the list with a new staff number.
2. Open the Role box again: Facility admin, Administrator and HR officer are not offered.
3. Sign in as the facility admin: you can now make someone an Administrator, but not a facility admin.
4. Sign in as the HR officer: "Add staff member" is there too.

## Access levels and heads of department (done, 2026-12-07)

- **Access levels within a role.** Every staff member has a level: standard, senior or head. A senior or head keeps everything their role allows and gets extra powers for their own team (the same role, or a department they head). For example:
  - Nurse → Senior nurse (draws up the ward rota, approves ward supply requests) → **Matron** (also approves nurses' leave and sees their staff records and attendance).
  - Doctor → Senior registrar → Head of department. Pharmacist → Chief pharmacist. Lab scientist → Chief medical lab scientist, and so on.
  - The full list is in Users and roles → "Roles and permissions" → "Access levels within a role".
- **Changing a level.** In Users and roles, "Change access" and "Add staff member" now have an "Access level" box that shows what the level adds. The change goes in the audit log.
- **Team only.** Supply approvals by a senior or head cover their own department only; stock transfers stay with the store. A Matron sees and decides leave for nurses only; the rota form only offers her own team; the HR page lists only her team. HR and admins still see everyone at their facilities.
- **Departments page** (Administration → Departments): every department at each facility, its head, its staff and wards, and which have no head yet. Admins, HR and Administrators can choose or change a head (with a reason). The new head gets the head level; the person replaced drops back to senior.
- **Demo:** the role picker now has two nurse sign-ins: Mrs Grace Eze (nurse) and Mrs Bukola Afolabi (Matron). Departments at Ilorin, Lagos and Offa have seeded heads.

**Test by hand**

1. Sign in as "Matron (chief nurse)". The menu has Staff and HR, Roster and Departments. Sign in as the plain "Nurse": those are gone.
2. As the Matron open Staff and HR: only nurses and Nursing services staff are listed.
3. As the facility admin open Departments, press "Choose head" on General outpatient, pick Dr Aisha Abdullahi and give a reason. In Users and roles she now shows "Head of department".

## Detailed ward round view (done, 2026-12-07)

- **Where:** "Ward rounds" in the menu (Patient care), a button on the Wards and beds page, a "Ward round view" button on each admitted patient's page, and a shortcut on doctors', specialists' and nurses' dashboards.
- **Ward list** (`/wards/round`): every ward with its patient count, how many have been seen today, and how many have an early warning score (NEWS2) of 5 or more.
- **Bed by bed** (`/wards/round/[wardId]`): the round opens on the first patient not yet seen. Each patient shows:
  - allergies, diagnoses with ICD-10 codes, day of stay and the doctor in charge
  - flags such as "NEWS2 up from 1" and "Urgent job open"
  - the NEWS2 score with its points per vital sign, how it changed and what to do
  - a vital signs trend (last four readings, abnormal ones in red)
  - medicines (doses given, not given and overdue in 24 hours) and doses missed or refused, with the reason
  - latest lab results with abnormal flags, and tests still waiting
  - nursing notes from the last 24 hours
  - yesterday's consultant review, with its jobs as tick boxes
- **Record review** (doctors and specialists only):
  - who was on the round
  - a SOAP note: progress, examination, impression and plan
  - an 8-item safety checklist (clots, antibiotics, lines, fluids, nutrition, pain, mobility, pressure areas)
  - an escalation plan (full, ward-based only, or DNACPR)
  - today's decision (continue, step up, discharge planned with a date, or discharge today)
  - a list of jobs, each with an owner and an urgent flag
  - after saving it can move straight to the next bed
- **Jobs list tab:** every open job on the ward, grouped by who does it (doctor, nurse, lab, dietitian…). Nurses and others tick jobs off. Only the person who ticked a job can undo it.
- **Data:**
  - a review is stored as a FHIR `ClinicalImpression` (`lib/data/ward-round*.ts`)
  - the NEWS2 score is worked out in `lib/utils/news2.ts`
  - opening a patient on the round and saving a review are both written to the audit log
- **Seed:** yesterday's consultant round by Dr Chinedu Okafor on the Ilorin male and female medical wards, with jobs (some done). Bed MMW-A1 got worse overnight (NEWS2 went from 1 to 6), and bed MMW-A2 refused a dose overnight.
- **Also fixed:** the side menu now lights up only the closest match (Ward rounds, not Wards and beds as well).
- **Security:** opening a ward round needs clinical notes access as well as inpatient access, so a theatre coordinator cannot open it. Each section also checks its own permission (vital signs and NEWS2, doses, lab results, imaging, nursing notes).
- **Checks:** 20 new data checks (NEWS2 maths, the round contents, saving, permissions, ticking jobs, audit). `bash scripts/verify.sh` passes.

## Cafeteria and ward meals (done, 2026-12-07)

- **Who:** a new role, **catering officer** (Emeka Nwankwo). The head level is the **catering manager** (Iyabo Ogunleye). Each hospital with a kitchen has a "Catering and nutrition" department.
- **Which facilities:** Ilorin and Lekki have a cafeteria. The Offa clinic does not, and shows a "No cafeteria here" message.
- **Cafeteria page** (`/cafeteria`), in four tabs:
  - **Menu:** 30 Nigerian dishes in naira (Lagos prices are a little higher), with diet tags such as low salt or diabetic friendly. Officers can mark a dish sold out or add one. Only the manager can change a price, and must give a reason, which goes in the audit log.
  - **Till:** tap dishes to build an order. The buyer can be a visitor, a staff member or a patient on a ward. Pay by cash, POS or bank transfer, or for a patient, **add it to the hospital bill** (it then shows on their invoice under "Meals and cafeteria"). Prices always come from the menu, never from the screen. On phones a bar at the bottom keeps the total in view.
  - **Today's sales:** totals by payment method. Only the manager can void a sale (with a reason). A voided bill sale is taken off the patient's invoice.
  - **Ward meals:** every inpatient with their bed, allergies and diet (normal, diabetic, low salt, renal, soft, nil by mouth…). Doctors and nurses change a diet. The kitchen marks breakfast, lunch or supper as sent. Nil-by-mouth patients are not counted.
- **Privacy:** the kitchen sees only bed, name, allergies and diet, not diagnoses.
- **Data:** a menu item is a FHIR `NutritionProduct`, a sale is a `ChargeItem` and a diet is a `NutritionOrder` (`lib/data/cafeteria.ts`, `lib/data/ward-meals.ts`). Diets are seeded from each patient's diagnosis (for example, diabetes means a diabetic diet).
- **Storage fix:** the demo data was close to the browser's 5 MB limit. Records now leave out "updated by/at" when they match "created by/at", and the status when it is "active", and these are put back when loading. Data now uses about 1.9 MB instead of 2.3 MB.

## End-to-end tests (done, 2026-12-07)

- **What:** Playwright opens the real app in Google Chrome and clicks through it like a person would. Each test runs three times: **phone** (Pixel 7 size), **tablet** (768 px) and **desktop** (1280 px). That makes 30 runs.
- **What is tested** (`e2e/`):
  - `responsive.spec.ts`: 28 main pages and a full patient chart (every tab) open without errors and never need sideways scrolling.
  - `ward-round.spec.ts`: a doctor records a review and the jobs list grows; a nurse can read the round and tick a job but cannot write a review.
  - `cafeteria.spec.ts`: a sale to a visitor, a meal added to a patient's bill, the manager voiding a sale, and a nurse's diet change reaching the kitchen.
  - `access.spec.ts`: menus and blocked pages for the catering officer, cashier, Matron and HMO representative.
- **How to run:** `npm run test:e2e`, or as step 5 of `bash scripts/verify.sh`. Stop `npm run dev` first, because the build replaces files the dev server uses.

## Front desk types, bigger theatre teams, procedures by department (done, 2026-12-07)

- **Two kinds of front desk officer** (`deskType` on the staff record):
  - **Outpatient front desk** (Ruqayyah Olatunji): posts patients to any department.
  - **Departmental front desk** (new: Hafsat Olaniyan, obstetrics and gynaecology clinic, Ilorin): posts and checks in patients for her own department only. She is a second front desk sign-in on the role picker.
- **Front desk never picks the doctor.** Booking and walk-in forms ask for the department only. The patient waits for the nurses with "Doctor to be assigned". The nurse can pick the doctor at triage, or a doctor picks the patient up when calling them in. "Only my patients" shows a doctor their own patients plus unassigned ones in their department. The rules live in `lib/data/front-desk-rules.ts` and are enforced in the data layer, not just hidden in the screens.
- **Theatre team of any size:** the booking form is now a list. Add as many surgeons, assistants, **residents**, **interns**, anaesthetists and nurses as needed; nobody can be listed twice. A surgical resident (Dr Ifeoluwa Adewale) and an intern (Dr Nasiru Abubakar) were added at Ilorin. Doctors in training are recognised by job title.
- **Department before procedure:** booking an operation asks for the department first (surgery, obstetrics and gynaecology) and then lists only that department's procedures. The booking stores the department.
- **UI fix:** form labels wrap instead of overlapping "(optional)" in narrow columns.
- **Test fix:** the ward round tests compared with fixed job counts that change with the time of day; they now compare with the count on screen.
- **Checks:** new data checks for every front desk and theatre rule, and `e2e/front-desk-and-theatre.spec.ts`. `bash scripts/verify.sh` passes (39 browser runs).

## Department referrals, attending and resident doctors (done, 2026-12-07)

- **Refer to another department:** the Refer form now asks "Send to: another department here / another facility". A department referral puts the patient straight into that department's queue, waiting for its nurses with no doctor yet, saves a referral record and letter, and adds that department's consultation fee. "Immediately (stat)" goes to the top of the queue. Staff can only refer from visits at their own facility.
- **Attending and resident doctors** (`grade` and `supervisorId` on the staff record, rules in `lib/data/supervision.ts`):
  - Every doctor is an attending except Dr Ifeoluwa Adewale (resident, obstetrics and gynaecology, supervised by Dr Folasade Ogunbiyi) and Dr Nasiru Abubakar (intern in surgery, supervised by Dr Yusuf Lawal; interns are supervised like residents). The resident is a new "Resident doctor" sign-in on the role picker.
  - A resident's **discharge summary** waits for the supervising attending's co-signature and cannot be printed until signed. The chart shows "Awaiting co-signature by …".
  - An **operation led by a resident** (no attending surgeon on the team) cannot start until the attending co-signs. The theatre list flags it and the attending can co-sign from the operation window.
  - New **To co-sign** page (`/cosign`, doctors only) lists the work of the residents you supervise. Seeded: tomorrow's caesarean led by the resident, waiting for Dr Ogunbiyi.
  - The theatre page can open on a date from a link (`/theatre?date=…`).
- **Checks:** new data checks for referral and every co-signature rule, and `e2e/supervision.spec.ts`. `bash scripts/verify.sh` passes (45 browser runs).

## Quality control officer, and theatre team checks

- **Theatre team safety fixes:** every team member must be active staff at that facility and able to fill their role (a doctor cannot be the scrub nurse). An operation needs a co-signature unless at least one surgeon is an attending. The "To co-sign" list only shows work at facilities the attending works at.
- **New role: Quality control officer** (Mrs Yetunde Balogun, works at all three facilities). Their job is to make sure patients get good, safe care.
  - **How care is going** (`lib/data/quality-metrics.ts`): six measures worked out from records the hospital already keeps, each green, amber or red against a target: patients waiting over an hour, ward medicine doses missed or overdue, inpatients with a NEWS2 warning score of 5 or more, lab results waiting over 24 hours, readmissions within 30 days, and the claim rejection rate. Only counts are shown, never clinical detail.
  - **Incidents and feedback log** (`lib/data/quality.ts`, `QualityCase` type): log a patient safety incident, complaint, compliment or suggestion; assign it to a staff member at that facility; add notes; close it with an outcome. Cases are never deleted, every step is audited, and incidents and complaints need a severity.
  - **Minimum access:** the quality officer can find a patient by name but has no access to clinical notes, results or prescriptions. A case can only name a patient registered at that facility, and the warning-score count is a checked, counts-only function (`countRaisedNews2`).
  - New **Quality and safety** page (`/quality`), menu item, dashboard panels and shortcuts. Seeded with 8 cases across the three facilities in every status.
- **Checks:** new data checks for the theatre team, co-sign scope and every quality rule, and `e2e/quality.spec.ts`. Fixed a timing race in the resident sign-in test. `bash scripts/verify.sh` passes (54 browser runs).

## Renamed to Halvo HMS

- The product is now called **Halvo HMS** (was MEDhub). The default demo hospital is **Halvo Hospital** with the short code **HLV** (was MDH), so new MPI ids and staff numbers start with "HLV-". Browsers that had picked the old default switch to the new one automatically. Earlier sections of this file still say MEDhub because they describe what was built at the time.
- The stored data version went from 11 to 12, so every browser rebuilds its demo data once. This also brings in the staff added recently (quality control officer, resident doctor, departmental front desk).

## Ambulance service

- **Four new roles:** ambulance dispatcher (Mrs Morenike Akinwande), paramedic (Mr Abdulrahman Salami), emergency medical technician (Mr Femi Adeyemi) and ambulance driver (Mr Godwin Edet), plus more crew in Lagos and Offa. 14 ambulance staff in all.
- **Fleet:** 6 ambulances (advanced ALS or basic BLS) across the three facilities, one off the road for brake repairs. The dispatcher can take an ambulance off the road with a reason, or put it back.
- **Calls and trips** (`lib/data/ambulance.ts`, `ambulance-crew.ts`, `ambulance-board.ts`):
  - The dispatcher logs a call (112, hospital line or police; address, landmark, what happened, red, amber or green), then sends a free ambulance and crew. Rules: a driver plus a paramedic or EMT; nobody already out on a call; red calls need a paramedic and an ALS ambulance.
  - The crew move the trip on: at the scene, patient on board, arrived at hospital. The paramedic or EMT records vitals (including GCS) and care; only paramedics record medicines. Drivers update the status only and never see patient records.
  - **Handover** puts the patient straight into the emergency queue, waiting for the emergency team, with the crew's last vitals as the visit's first vital signs and a handover note with the whole care record. The ambulance fee (₦25,000 BLS, ₦45,000 ALS) goes on the bill. An unknown patient is registered from what the crew know ("Unknown male", rough age); front desk completes the details later.
  - A trip can also be closed at the scene (treated there, refused, or dead at the scene) or cancelled, always with a reason. Response time (call to scene) is shown.
- New **Ambulance** page (`/ambulance`): live calls, fleet, finished today; crew see "Your trip" first. Dashboard panel and shortcuts for all four roles. Seeded calls in every state, including a live road crash with the demo paramedic and driver on it.
- **Checks:** data checks for every dispatch and crew rule, a check that no ambulance staff name repeats another staff member's, and `e2e/ambulance.spec.ts`. `bash scripts/verify.sh` passes (63 browser runs).

## Deaths and the mortuary

- **Recording a death** (`lib/data/deaths.ts`): a doctor or specialist clicks **Record death** on the patient's chart and fills in the WHO medical certificate of cause of death: date, time and place; Part I, the chain of causes as ICD-10 codes (immediate cause first, underlying cause last, with how long each lasted); Part II, other conditions that contributed; and how the death came about. It gets a certificate number like `MCCD-ILR-2026-0004`. Nurses and front desk can read the death register but cannot certify.
  - **What happens next, automatically:** the patient is marked as died (the record is kept, never deleted) and no new visit can be opened. An admission ends as "died" with unbilled bed days charged. The bed goes for a terminal clean (a cleaner gets the task) and a porter is asked to take the body to the mortuary. Medicine doses still due are stopped. Future appointments, orders not yet started (charges reversed) and planned operations are cancelled. The certificate is filed on the chart.
  - **Coroner cases:** any death that is not natural, and anyone brought in dead, is a coroner case. The form warns the doctor, and the mortuary will not release the body until police clearance is recorded.
- **New role: Mortuary attendant** (Mr Oladele Garuba in Ilorin, Mr Chukwudi Anyanwu in Lagos). The Offa clinic has no mortuary. The attendant sees no clinical notes.
- **Mortuary** (`lib/data/mortuary.ts`): receive a body (a body tag `MRT-ILR-0004`, a cold room space A1 to B6, and a list of property received); record police clearance (officer and reference); record embalming (₦40,000); release to the family, recording who collected, their relationship, phone and ID, with a signature for the body and property. Storage is charged at release (₦5,000 a day). **An unpaid bill shows as a reminder but does not stop a release.**
- New **Deaths and mortuary** page (`/deaths`): the mortuary board and the death register. Dashboard panel and shortcuts for the attendant. Seeded with four deaths: one released to the family, a road-crash coroner case waiting for the police, one ready to release, and one this morning waiting to be received.
- The stored data version went from 12 to 13, so browsers rebuild their demo data once and pick up the ambulance and mortuary staff.
- **Checks:** data checks for every death and mortuary rule, and `e2e/deaths.spec.ts`. `bash scripts/verify.sh` passes (69 browser runs).

## Medical Director and Medical Officers

- **Doctors now have a post:** each facility has **one Medical Director**; every other doctor is a **Medical Officer**. This sits on top of the existing ranks: residents are still supervised trainees, and consultants and heads of department keep their titles. Labels now read "Medical Director", "Medical officer" or "Resident doctor" on the role picker, the account menu and user management.
- **Seeded Medical Directors:** Dr Abdulwahab Olarewaju (Ilorin, also a role-picker sign-in), Dr Ebere Fashola (Lagos) and Dr Mariam Jimoh (Offa). Each works in General outpatients and sees patients like any doctor.
- **Only one per facility** (`lib/data/medical-director.ts`): admins appoint a Medical Director from the new **Medical Directors** panel on the Departments page, with a reason (audited). The person they replace goes back to being a Medical Officer automatically, so a facility can never have two. Residents cannot be appointed, and one doctor cannot direct two facilities.
- **Extra powers** (`MEDICAL_DIRECTOR` in `lib/permissions.ts`, team rules in `lib/data/teams.ts`):
  - approves the doctors' and consultants' leave, rota and swaps at their facility (not other staff's)
  - sees the quality measures and incident log (read only)
  - **countersigns every death certificate** at their facility. Until then the mortuary cannot release the body. Their own certificates count as countersigned. Their dashboard shows "Death certificates to countersign", and the death register has a Countersign button.
- The stored data version went from 13 to 14, so browsers rebuild their demo data once.
- **Checks:** data checks for every Medical Director rule, and three new browser tests in `e2e/deaths.spec.ts`. `bash scripts/verify.sh` passes (75 browser runs).

## Medications and clinic injection courses

- The chart tab **Medicines** is now **Medications** (also on the consultation screen, the side panel and ward rounds), because it covers injections too, not only tablets.
- **Injection courses** (`lib/data/injections.ts`): when the doctor prescribes an injection (IM, IV or SC), they can tick **Give at the clinic as a course of injections** and set how many, how often and the first date. Every dose is booked on a calendar straight away. Four course drugs were added: epoetin alfa, medroxyprogesterone (Depo-Provera), benzathine penicillin and hydroxocobalamin (vitamin B12).
- **On the patient's Medications tab:** a month calendar for each course (given, due today, missed, coming up), and a list of every dose with the date, time, nurse who gave it and the site on the body.
- **New Injection clinic page** (`/injections`) for nurses: due today, overdue in the last 30 days, and given today. Also a nurse dashboard panel and shortcut.
- **Rules:** only nurses record injections, and the nurse signed in is saved as the one who gave it. The site is required. A dose can be given up to 2 days early; a late dose is noted as late. Doses are given in order. Each injection adds a ₦1,000 fee to the bill. The last dose finishes the course. The doctor can stop a course with a reason (doses still to come are cancelled); a death cancels them too.
- Seeded with five courses, including Musa's weekly epoetin (dose 7 due today) and one overdue penicillin injection.

## Adding a diagnosis that is not on the list

- In the consultation, when the diagnosis search finds nothing, it offers **Add "…" to the diagnosis list**. That opens a small form with the name (filled in from the search) and its ICD-10 code (needed for HMO claims). **Save and add diagnosis** saves it to the list for every facility and adds it to the visit.
- Added diagnoses are kept in their own list (`lib/data/diagnosis-codes.ts`), with who added them and when, and are never deleted. Search, claims and death certificates all use the built-in list plus the added ones. A code or name already on the list cannot be added twice. Nurses cannot add to the list.
- **The ICD-10 code fills itself in** from a built-in reference of about 150 common conditions (`lib/codes/icd10-reference.ts`), matched by name or everyday names ("piles", "fibroids", "apollo"). The doctor can change it. If the name is not in the reference, the form says so and asks for the code.
- The stored data version went from 14 to 15, so browsers rebuild their demo data once.
- **Checks:** data checks for injections and added diagnoses, plus `e2e/injections.spec.ts` and `e2e/new-diagnosis.spec.ts`. `bash scripts/verify.sh` passes (84 browser runs).

## Vital signs: SpO2 and respiration

- The consultation's **Vital signs today** card always lists **Respiration** and **Oxygen (SpO₂)**, showing "Not taken" when they were not measured.
- The demo's nurse checks now include both readings (fixed values, so the rest of the demo data is unchanged).
- "Breathing rate" is now called **Respiration** everywhere (vitals form, chart summary, warning score, ambulance).
- The stored data version went from 15 to 16. `bash scripts/verify.sh` passes (84 browser runs).

## Demo leads: who tried the demo

- The start page now asks each new visitor for their **email** (any provider, Gmail included) next to the hospital or facility name. The "Use Halvo Hospital" shortcut asks for it too, with a short privacy note.
- Details go to a free **Google Sheet** through `scripts/demo-leads-sheet.gs`: a **Visitors** tab (one row per email, with first visit, last visit and visit count) and a **Log** tab. Setup steps: `docs/demo-leads.md`. The sheet address is `NEXT_PUBLIC_DEMO_LEADS_URL`; without it nothing is sent.
- Returning visitors are remembered in the same browser (even after "Reset demo data"). Opening any page counts one visit a day. Test browsers never send anything.
- Code: `lib/data/demo-visitors.ts`. Fixed `e2e/deaths.spec.ts`, which failed between midnight and 06:10. **Checks:** `e2e/demo-visitor.spec.ts`; `bash scripts/verify.sh` passes (87 browser runs).

## All phases done

Every module in CLAUDE.md is built. Ideas for later: a real database behind `lib/data/`, real sign-in, and printing or PDF for receipts and discharge summaries.

## Who can take vital signs

- Only **doctors, specialists and nurses** (midwives included) can record vital signs. Admins can read them but not record them.
- This also covers antenatal visits (blood pressure, weight) and partograph checks in labour, because they record vital signs.
- The "Take vitals" and "Triage" buttons, "Record visit" and "Add partograph check" are hidden from everyone else, and the data layer blocks them too.
- Ambulance crews (paramedics, EMTs) still record observations on the way to hospital, in their own pre-hospital care record.

## Messaging, phase 1

- Staff can now chat in the data layer. There is nothing new on screen yet: the Messages page comes in the next phase.
- **Group chats** for each department, the heads of departments, and everyone at a facility. Who is in a group follows the staff list, so moving someone to another department moves their chat access too.
- **One-to-one chats** between two colleagues who share a facility. Starting the same chat twice opens the one you already have.
- Messages are never deleted. Removing your own message marks it "removed" and hides the words.
- **Shift handovers** (situation, background, assessment, recommendation) can be posted in a department group. Only people allowed to open the patient see the name; others see a "hidden" card. Opening a handover is written to the audit log once per person.
- Also fixed: a person flagged as Medical Director who is not a doctor or specialist no longer counts as a head.
- Seed: the Ilorin Nursing group now has a busy conversation and a handover; Internal medicine keeps the other. Handover notes now match their patient.
- **Try it:** nothing to click yet. `npx tsx --tsconfig tsconfig.json scripts/check-data.ts` runs the new checks, and `bash scripts/verify.sh` passes.

## Messaging, phase 2

- There is now a **Messages** page, under a new "Communication" heading in the left menu. Everyone except cleaners and porters sees it, with a count of unread messages next to it.
- The left side lists your chats: your department group, the heads of departments, everyone at the facility, then your one-to-one chats. On a phone you see the list first, and a chosen chat opens with a "Back to chats" button.
- Open a chat to read it (newest at the bottom, times in Lagos time). Type in the box and press Enter to send, or Shift+Enter for a new line.
- Your own messages have a **Remove** button. Everyone then sees a grey "Message removed". The message stays on record.
- **New chat** lets you search colleagues and start a one-to-one chat.
- Shift handovers show as plain headed text for now. Proper cards come in a later phase.
- **Try it:** on "Try the demo" pick the nurse "Grace Eze", open Messages, click her Obstetrics group, then New chat, search "Chinedu Okafor" and send a message. Pick the cleaner to see that there is no Messages menu.

## Messaging, phase 3

- There is now an **Announcements** page under "Communication" in the left menu, with a count of notices you have not opened yet.
- Click a notice to read all of it. Managers (facility admins, Medical Directors, department heads, group admins) also see a **New announcement** button. Choose who should see it, write a title and message, and press **Post**.
- Switch on **Mark as urgent** and a red bar appears at the top of every page for everyone it was sent to, cleaners and porters included, until they tap **Got it**. **Read** opens the full text without confirming it. If there are several, the bar shows the oldest first ("1 of 2").
- The sender and admins see "Acknowledged by 12 of 40" (urgent) or "Read by 12 of 40" (routine) on each card.
- **Try it:** pick the porter "Sunday Ojo" and tap Got it on the red oxygen notice. Then pick the Medical Director "Abdulwahab Olarewaju", open Announcements, post an urgent notice, and pick the nurse "Grace Eze" to see it in her red bar.

## Messaging, phase 4

- **Handover button.** In a department group chat, nurses and doctors now see a **Handover** button next to Send. It opens a form with four boxes (Situation, Background, Assessment, What to do next) and an optional patient. The patient list only has inpatients on that department's wards that you are allowed to open. Empty boxes show an error under the box.
- **Handover cards.** A posted handover shows the four headings, and the patient's name and hospital number link to their chart. Someone who may not open that patient sees only "Handover about a patient you are not caring for".
- **Swap cards.** A shift swap request now shows in the chat as a card: date, shift, reason, a status badge, and any roster clashes in amber. The colleague who was asked sees **Accept** and **Decline** while it is pending, and the card updates straight away. **Open roster** goes to the roster page.
- **Chat lines for the manager.** When the roster manager decides, the chat says, for example, "Approved by Matron Bukola Afolabi".
- **Open chat link.** After you ask a colleague for a swap on the roster page, the box says "Request sent" and offers **Open chat**.
- Small fixes: the "Remove message" button is bigger to tap, and the end-to-end tests can use another port (`E2E_PORT=3111 npm run test:e2e`) if 3100 is busy.
- **Try it:** pick the nurse "Grace Eze", open Messages, click her Obstetrics and gynaecology group and press Handover. For the swap card pick the Matron "Bukola Afolabi", open Messages, click "Maryam Sulaiman" and press Accept on the card.

## How to use page

- There is now a **How to use** page, linked in the left menu under "Overview". Every role sees the link, cleaners, porters and HMO representatives included. The address is `/help`.
- Topics are grouped by area (Getting started, Patient care, Pharmacy, Billing and insurance, Communication and more). Click a topic to see numbered steps, "Good to know" rules, and who to sign in as to try it.
- The **search box** filters topics as you type. If nothing matches, it says so.
- The switch **Only what my role can use** hides topics for pages your role cannot open. Switch it off to read about every part of the system.
- Each topic has a link that opens the real page, and `/help#topic-name` opens one topic directly.
- The Messages and Announcements topics use the real button names (Handover, Post handover, Accept, Decline, Got it and so on).
- **Try it:** pick the cleaner "Comfort Ayodele", open the menu and press **How to use**. Then pick the nurse "Grace Eze" and search "handover".

### Messaging and guide: final review fixes

- **Nursing handovers:** the Matron and nurses can now pick a patient in the Nursing group (nursing works across wards, so it offers inpatients on every ward at that hospital).
- **Guide links:** "See a patient", "Order lab tests" and "Pharmacy stock" now show only to roles that can open the page they link to. Cleaners and porters get their own urgent-notice topic that links to My tasks.
- **Urgent notice:** Comfort Ayodele, Grace Eze and Sunday Ojo (people on the role picker) still see the red oxygen bar. Admins who were not sent a department's urgent notice no longer get a "Got it" button.
- **Badges:** the unread numbers in the menu now follow the facility switcher. A chat opened from a link is marked read, and shows its name.
- **Handovers without a patient** are hidden from non-clinical staff, like patient handovers.
- **How to use before sign-in:** a "How to use" link on the start page opens `/guide`, with every topic, search and "Pick a role to try this". Signed-in people are sent to `/help`.
- **Contents list:** the guide has a "Contents" column on wide screens (a "Jump to a topic" button on phones and tablets). Areas start collapsed; the area you are reading is highlighted; searching opens areas with matches.
- **Try it:** open the start page in a new browser and press **How to use**.

## Halvo assistant

- **Ask Halvo:** a round chat button sits in the bottom-right corner of every page (the start page, the public guide and every page inside the app, but not print pages). On computers it says "Ask Halvo"; on phones and tablets it shows only the chat icon.
- Press it and a chat opens: a panel in the corner on tablets and computers, the whole screen on phones. Type a question in your own words, for example "how do I take vitals" or "submit a claim to the HMO", or press one of the suggested questions. Signed in, the suggestions fit your role.
- Halvo answers **only from the How to use guide**. It runs in the browser, needs no internet service or key, costs nothing and cannot make things up. Each answer shows the topic's steps, who to try it as, an **Open this page** button (or **Pick a role to try this** before sign-in, or who to switch to if your role cannot use it), **Read in the guide**, and up to 3 **Related** topics you can tap.
- If nothing in the guide fits, Halvo says "I couldn't find that in the guide." and offers the closest topics and a link to the whole guide. It also answers hello, thanks, "who are you" and "help".
- The chat stays while you move between pages. It is kept in memory only (nothing saved) and is cleared by **Start over**, **Reset demo data**, signing out or switching to another person.
- New guide topic **Ask Halvo** under Getting started.
- **Try it:** open the start page in a new browser, press the chat button and ask "how do I register a patient". Then pick the doctor "Kehinde Oyelaran", ask "how do I prescribe medicines" and press **Open this page**.
- **Halvo's look:** Halvo is now a friendly robot doctor (indigo head, white cap with a red cross, teal stethoscope) on the button, in the chat header and beside its messages. The button has a teal "online" dot; the robot blinks now and then, unless your device asks for less motion.
- **Better answers:** "how do I log in", "sign in" and "switch person" now explain picking a role; everyday verbs such as "take", "create" and "check" no longer steer answers ("take vitals" no longer suggests taking a payment); "create an invoice" finds the bill topic, "change facility" finds the facility switcher, and "MPI" or "duplicate" find patient registration. If you ask for exactly a topic your role cannot use, Halvo still shows it and says who to try it as. After "Open this page", the keyboard focus lands on the new page.
- **Guide fixes:** clicking a topic in Contents always opens it; while you search, areas cannot be folded (your own open areas come back when you clear the search); the start page's "How to use" link can no longer run into the Halvo HMS name on a small phone; the urgent-notice topic no longer suggests a porter (porters have their own topic).

## Rich text in every text box

- **Formatting everywhere you write:** every multi-line text box (SOAP notes, nursing notes, discharge summaries, theatre notes, imaging reports, messages, handovers, announcements, reasons, claim queries and the rest) is now a small rich text editor with **Bold**, *Italic*, Underline, bullet lists and numbered lists. Keyboard shortcuts work too (Ctrl/Cmd+B, I, U).
- **Shown with formatting:** wherever those notes are read back (patient chart, ward pages, message bubbles, handover cards, claim timelines, printed letters and so on) the bold, italic and lists show as typed. Short one-line places (chat list previews, table cells, audit log, CSV exports) show the same text without formatting.
- **Safe:** only simple formatting is kept; anything else (links, pictures, scripts) is stripped before it is shown.
- **Old notes still work:** text without formatting is saved as plain text, so seeded notes and older records look the same as before. Length rules ("at least 10 characters") count only the words you can see.
- **Messages:** Enter still sends; Shift+Enter starts a new line.
- **Seed fix:** the ward census now always includes every kind of admission (so diets, the seeded heart-failure handover and the checks no longer depend on the date the demo is opened).
- **Try it:** pick the nurse "Grace Eze", open Messages, start a chat, press **Bold**, type a message and press Enter. Then pick the doctor "Kehinde Oyelaran", open a patient's consultation and write a SOAP plan as a numbered list.

## SOAP note in one column
- The consultation note's Subjective, Objective, Assessment and Plan boxes now sit one under another (editing and read-only view), so each has the full width.
- Fake data fix: seeded payments can no longer be timed in the future. Late in the evening, a "paid 90 minutes after the visit" payment could land after the current time and break the receipt balance check.

## Custom lab tests, panels and point-of-care tests
- **Test catalogue:** the Laboratory page has a new "Test catalogue" tab. Senior lab staff can add tests the built-in LOINC list lacks. A test without a LOINC code gets a local code (LOC-0001). It can be ordered straight away and is priced at every facility. Tests the hospital added can be edited or archived. Archived tests can't be ordered, but old results keep their names.
- **Tests with several results:** a test can have many result fields, each a number (unit, normal range, critical limits) or a choice of answers (with a normal answer). Built-in panels: full blood count, E/U/Cr, liver function tests, lipid profile and urinalysis. The lab enters one box per field; each is flagged on its own, and any critical value still forces the phone call before sign-off.
- **Point-of-care tests:** nurses and doctors press "Quick test" on the queue or in the consultation's "Tests and scans" card. Choices: malaria RDT, finger-prick glucose, urine dipstick, pregnancy test, HIV rapid test, or any test the hospital marked as point of care. The result is final at once, goes on the bill, and never waits in the lab.
- **Safety fix:** lab orders and quick tests check the price first, so a refused one saves nothing.
- **Check fix:** the shift-swap check no longer fails on Sundays.
- **Try it:** pick "Segun Akinola" (lab scientist), open Laboratory, then "Test catalogue", then "Add a test". Then pick the nurse "Grace Eze", open the queue and press "Quick test".

## Blood bank inventory

- New "Blood bank" page (under Laboratory) for each facility. FHIR shape: each bag is a `BiologicallyDerivedProduct` with a unit number, blood group, component, volume, collection and expiry dates.
- Stock table by blood group and component (whole blood, packed red cells, platelets, fresh frozen plasma, cryoprecipitate). Red cells below the minimum show as low stock (O+ keeps a bigger buffer).
- Each bag moves through: received (quarantine) → screened for HIV, hepatitis B, hepatitis C and syphilis → on the shelf → crossmatched for a patient (72 hours) → issued. Any reactive screen discards the bag with the reason. Expired bags are flagged in red and can only be discarded.
- Crossmatch: search the patient by name, MRN or ward (only patients admitted or in a visit are found); it saves the blood group if the record has none, refuses a group that differs from the record, and blocks incompatible blood (red cells and plasma follow their own rules).
- Issuing asks who collected the bag and puts it on the patient's bill (new price list category "Blood bank": ₦15,000 to ₦30,000 a unit).
- Permissions: lab scientists do everything; doctors, nurses and the theatre manager can see the stock only.
- Seed: 28 units at Ilorin (O- red cells out, A+ low, 2 expiring, 1 expired, 3 in quarantine, 1 crossmatched, 2 discarded) and 14 at Lagos. Help topic "Blood bank" added. Data version 19 (old browser data reseeds).
- Checks: 20 new blood bank checks in `scripts/check-data.ts`.

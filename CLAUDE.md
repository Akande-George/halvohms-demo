# Hospital management system (HMS) demo

A sales demo of a multi-facility hospital management system. Hospitals open it, pick a role, and click through real workflows using fake data. It must look and behave like the real product, and its data model must be ready to move to a real backend later.

## Setup (run once in your terminal)

```bash
npx create-next-app@latest hms-demo --ts --tailwind --app --eslint --no-src-dir --import-alias "@/*" --use-npm
cd hms-demo
npm install lucide-react zod date-fns
claude
```

Next.js 16 has breaking changes. Before writing code, read the relevant guides in `node_modules/next/dist/docs/` and follow `AGENTS.md`. Keep pages as client components where they use demo state.

## Product shape

- **Group organisation** (the main hospital or hospital group) owns many **facilities** (sub hospitals, branches, clinics, labs). Example demo group: "Al-Iradat Health Group" with a main hospital in Ilorin, a branch in Lagos and a primary care clinic in Offa.
- Hierarchy: Organisation > Facility > Department > Ward > Room > Bed. A facility can have a `parentFacilityId` so sub hospitals can sit under a main hospital, and clinics under a sub hospital.
- A top bar **facility switcher** lets group admins view one facility or "All facilities" (consolidated). Other staff are locked to the facilities they are assigned to.
- Demo mode: a "Try the demo" page with a role picker, seeded fake Nigerian data, a "Reset demo data" button and a guided journey page.

## Standards the system must follow

Design the types and screens to match these, even though the demo stores data in the browser.

| Area                  | Standard                                                                                                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data shapes           | HL7 FHIR R4 resource names and fields: Patient, Practitioner, Organization, Location, Encounter, Observation, Condition, MedicationRequest, MedicationDispense, ServiceRequest, DiagnosticReport, Coverage, Claim, ClaimResponse, Appointment, Schedule |
| Diagnoses             | ICD-10 codes (store code and display text)                                                                                                                                                                                                              |
| Lab tests and results | LOINC codes, with units (UCUM), reference ranges and abnormal flags                                                                                                                                                                                     |
| Drugs                 | Generic name first, WHO ATC code, strength, form, route, frequency                                                                                                                                                                                      |
| Procedures            | Code and name (CPT or ICD-10-PCS style list is fine for the demo)                                                                                                                                                                                       |
| Imaging               | Order and report flow compatible with DICOM and PACS later                                                                                                                                                                                              |
| Identity              | Master patient index (MPI) at group level: one person, one group ID, plus a separate MRN per facility. Duplicate-detection warning on registration (name, DOB, phone)                                                                                   |
| Facilities            | Store a facility code and a field for the Nigeria Health Facility Registry ID                                                                                                                                                                           |
| Insurance             | NHIA and HMO enrollee ID, plan, benefit limits, pre-authorisation, claim lifecycle (draft, submitted, queried, approved, rejected, paid)                                                                                                                |
| Staff                 | Professional licence number, regulator (MDCN, NMCN, PCN, MLSCN) and expiry date with alerts                                                                                                                                                             |
| Privacy               | Nigeria Data Protection Act 2023: consent record, purpose, minimum access, data subject access view                                                                                                                                                     |
| Security              | Role-based access control scoped by facility, two-factor flag for clinicians, audit log of every read and write of a patient record, "break glass" emergency access that forces a reason and is logged                                                  |
| Records               | Never hard delete clinical data. Use status fields (active, entered-in-error, archived). Every record has createdBy, createdAt, updatedBy, updatedAt, facilityId                                                                                        |
| Time                  | Store UTC ISO strings, display in Africa/Lagos                                                                                                                                                                                                          |
| Money                 | Store amounts as integer kobo, display as naira                                                                                                                                                                                                         |

## Roles and facility scope

Group super admin, facility admin, doctor, specialist, nurse, pharmacist, lab scientist, radiographer, front desk and records officer, cashier, HR officer, HMO representative, store officer, theatre coordinator, cleaner and porter (task view only).

Every role has a permission map (resource and action). Hide menu items and block pages the role cannot use. HMO reps see only their own enrollees' authorisations and claims.

## Modules to include in the demo

1. Dashboard per role, with facility filter and group roll-up
2. Patients: registration, MPI duplicate check, chart (vitals, conditions, encounters, orders, results, prescriptions, invoices, documents, consent)
3. Appointments and queue: booking, check-in, triage, consultation, referral to another facility
4. Consultation: vitals, SOAP notes, ICD-10 diagnosis, lab and imaging orders, e-prescription with allergy and duplicate-drug warning
5. Laboratory: order queue, sample collection, result entry with LOINC, abnormal flags, authorise result
6. Pharmacy: prescription queue, dispensing, stock by batch and expiry, low-stock alerts
7. Inpatient: ward and bed map, admission, nursing notes, medication administration record, discharge summary
8. Theatre: schedule, surgical team, pre-op and post-op checklist, theatre notes
9. Billing: price list, invoice, part payment, receipts, outstanding balances
10. Insurance: eligibility check, pre-authorisation, claim creation and submission, HMO review (approve, query, reject), reconciliation view
11. Inventory and procurement: items, stock movements, requisition, purchase order, inter-facility transfer
12. HR: staff profiles, licences, leave requests and approval, attendance
13. Roster and on-call: weekly shift grid, on-call schedule, swap requests, conflict warnings
14. Group admin: facility management (add a sub hospital), cross-facility reports, user and role management, audit log viewer
15. Guided journey page: one patient walked through registration, consultation, lab, pharmacy, billing and an HMO claim, with links into each step

## Architecture rules

- All demo state lives behind a small data layer in `lib/data/` with functions like `getPatients(facilityId)` and `createEncounter(...)`. Pages never touch localStorage directly. This lets us swap in PostgreSQL and Prisma later without rewriting pages.
- Types in `lib/types.ts`, seed data in `lib/seed/`, permissions in `lib/permissions.ts`, code lists (ICD-10, LOINC, ATC) in `lib/codes/`.
- Validate forms with zod.
- Actions in one module should create real effects in others (for example, a lab order appears in the lab queue and later on the invoice).
- Seed at least 40 patients, 30 staff across roles, 3 facilities, 60 drugs, 40 lab tests, 20 ICD-10 codes, 6 HMOs, and some claims in every status.
- Realistic Nigerian names, phone numbers, locations, naira prices and drugs (for example artemether-lumefantrine, amoxicillin, metformin, amlodipine).
- UI: clean clinical look, sentence-case headings, accessible contrast, works on tablet, empty states and loading states on every list. Avoid placeholder text like "Lorem ipsum".
- Include a visible "Demo mode, fake data" banner.

## Working style

I am a beginner coder. Explain what you are doing in simple words, keep files small and named clearly, add short comments where the logic is not obvious, and run `npm run build` before saying a step is done. Work through the phases in order. After each phase, run bash scripts/verify.sh, fix anything that fails, commit, update PROGRESS.md, then continue..

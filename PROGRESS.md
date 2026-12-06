# Progress

## Phase 1: foundation (done, 2026-12-06)

No pages yet. This phase builds everything the pages will stand on.

**What exists**

- `lib/types.ts`: every record type, shaped like HL7 FHIR R4 (Patient, Practitioner, Encounter, Observation, Condition, MedicationRequest, Claim and the rest), plus the facility tree Organisation > Facility > Department > Ward > Room > Bed.
- `lib/codes/`: ICD-10 (32), LOINC lab tests with units and ranges (51), WHO ATC drugs (72), procedures and imaging (CPT), stock items.
- `lib/permissions.ts`: what each of the 16 roles may view, create, update, approve or export.
- `lib/seed/`: the Al-Iradat Health Group demo data. It has 3 facilities (Ilorin main hospital, Lekki sub hospital, Offa clinic), 40 staff, 44 patients, 6 HMOs and schemes, claims in every status, today's queues, admissions, theatre lists, stock, roster and audit history. Ten "story" patients are set up for the guided journey.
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

## Next: phase 2

App shell with a client-side data hook, the "Demo mode, fake data" banner, the "Try the demo" role picker, the facility switcher and a sidebar built from the permissions.

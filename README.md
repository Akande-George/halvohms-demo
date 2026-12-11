# Halvo HMS hospital management demo

A clickable sales demo of a multi-facility hospital management system for Nigerian hospital groups. Visitors type their hospital's name, pick a role (doctor, nurse, cashier, HMO officer and 13 more) and work through real workflows on made-up patients.

**Everything is fake.** All people, phone numbers and records are invented. Data lives in the visitor's own browser (localStorage), and "Reset demo data" in the top banner starts again.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.9 or newer (22 is tested).

```bash
npm install        # once, downloads the libraries
npm run dev        # starts the demo at http://localhost:3000
```

Open http://localhost:3000, enter a hospital name (or use the suggested one), and choose a role.

To run the fast production version instead:

```bash
npm run build
npm start          # http://localhost:3000
```

## Check everything works

```bash
bash scripts/verify.sh   # or: npm run verify
```

This runs four checks in order and stops at the first failure:

1. **Lint** (`npm run lint`): code style and common mistakes
2. **Type check** (`npx tsc --noEmit`)
3. **Data checks** (`scripts/check-data.ts`): over 350 tests that drive the data layer the way the screens do, such as booking, consulting, lab, pharmacy, billing, claims, permissions and audit
4. **Production build** (`npm run build`)

## Where to start a demo

- **Guided journey** (menu, or `/journey`): one NHIA patient walked through registration, triage, consultation, lab, pharmacy, billing and the HMO claim. Each step has a "Go as …" button that signs you in as the right person.
- **Group super admin**: facility switcher with "All facilities", reports, adding a sub hospital, users and roles, and the audit log.
- `PROGRESS.md` lists every phase with hand tests to try.

## How the code is organised

| Folder | What is in it |
| --- | --- |
| `app/` | Pages (Next.js App Router). `app/(app)/` holds the signed-in screens |
| `components/` | Screens built with shadcn/ui in atomic layers: `ui` (shadcn), `atoms`, `molecules`, `organisms` |
| `lib/data/` | The data layer. Pages only call functions here, such as `getQueue()` and `prescribe()`, never localStorage |
| `lib/types.ts` | Record types, shaped after HL7 FHIR R4 (Patient, Encounter, Observation, Claim…) |
| `lib/permissions.ts` | What each role may view, create, update or approve |
| `lib/codes/` | ICD-10, LOINC, WHO ATC drugs, procedures |
| `lib/seed/` | The fake hospital group, staff, patients and history |
| `scripts/` | `verify.sh` and the data checks |

Rules the code follows: amounts are stored in kobo and shown in naira; times are stored in UTC and shown in Lagos time; clinical records are never deleted (they are marked `entered-in-error` or `archived`); every read and change of a patient record is written to the audit log.

## Moving to a real backend later

Every screen reads and writes through `lib/data/`. To use a real database (for example PostgreSQL with Prisma), replace the store in `lib/data/store.ts` and `lib/data/records.ts` with database calls, and keep the function names the same. Permission and facility checks are already in the data layer, so they would move to the server with it.

## Deploying (not done yet)

The demo needs no database, secrets or environment variables. Any host that runs Next.js 16 works:

- **Vercel**: import the repository, keep the default settings, deploy.
- **Your own server**: `npm ci && npm run build && npm start` (set `PORT` to change the port).

Run `bash scripts/verify.sh` before every deploy.

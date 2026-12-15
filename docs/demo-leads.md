# Demo leads: who tried the demo

When someone opens the demo for the first time, the start page asks for their
hospital or facility name and their email (any provider, Gmail included). The demo sends these to a free
Google Sheet. Every later day they come back counts as one more visit.

The sheet has two tabs:

- **Visitors**: one row per person, with first visit, last visit, number of visits and a "Contacted?" column for you to fill in
- **Log**: every sign-up and visit, one row each

## Set it up (about 5 minutes, free)

1. Create a new Google Sheet and name it "Demo leads".
2. Click **Extensions > Apps Script**. Delete what is there and paste the contents of `scripts/demo-leads-sheet.gs`. Click **Save**.
3. Click **Deploy > New deployment**. Under "Select type", pick **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Click **Deploy**, allow the permissions Google asks for, then copy the **Web app URL** (it ends in `/exec`).
5. Give the URL to the app as `NEXT_PUBLIC_DEMO_LEADS_URL`:
   - On your computer: add `NEXT_PUBLIC_DEMO_LEADS_URL=https://script.google.com/macros/s/.../exec` to `.env.local`
   - On Cloudflare Pages: **Settings > Variables and secrets**, add the same name and value, then deploy again (the value is built into the site, so a new deploy is needed)

If the variable is missing, the demo still asks for the email but sends nothing.

## Good to know

- Automated test browsers are never sent to the sheet.
- A returning visitor is not asked again in the same browser (even after "Reset demo data"). Opening any page of the demo counts as a visit, at most one a day per browser. The same person on a new phone or laptop is asked for their email again, and the sheet adds to their existing row.
- If you change the script later, use **Deploy > Manage deployments > Edit > New version** so the URL stays the same.

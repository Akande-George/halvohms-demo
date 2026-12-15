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
   - On Vercel: **Project > Settings > Environment Variables**, add the same name and value for **Production** (and Preview if you use it). Then go to **Deployments**, open the menu on the latest one and click **Redeploy**. The value is built into the site, so it only takes effect after a new deploy.

If the variable is missing, the demo still asks for the email but sends nothing.

## Good to know

- Automated test browsers are never sent to the sheet.
- A returning visitor is not asked again in the same browser (even after "Reset demo data"). Opening any page of the demo counts as a visit, at most one a day per browser. The same person on a new phone or laptop is asked for their email again, and the sheet adds to their existing row.
- If you change the script later, use **Deploy > Manage deployments > Edit > New version** so the URL stays the same.

## Nothing shows in the sheet? Check these in order

1. **Did you redeploy after adding the variable?** Vercel only builds the value in on a new deploy. Redeploy, and untick "Use existing build cache".
2. **Is the variable name exact?** It must be `NEXT_PUBLIC_DEMO_LEADS_URL`, with no spaces or quotes around the value, and the value ends in `/exec` (not `/dev`).
3. **Test the sheet on its own.** In your terminal, run (replace the URL with yours):
   ```bash
   curl -L -H "Content-Type: text/plain" -d '{"event":"signup","email":"test@example.com","facilityName":"Test clinic"}' "https://script.google.com/macros/s/YOUR_ID/exec"
   ```
   It should print `ok` and a row should appear. If you see a Google sign-in page, the deployment's "Who has access" is not **Anyone**: fix it with **Deploy > Manage deployments > Edit**.
   If you see an error about `getSheetByName`, the script was made at script.google.com instead of from inside the sheet. Open the sheet and use **Extensions > Apps Script** there.
4. **Did you already sign up in this browser?** The form is shown once per browser, and a visit is counted at most once a day. If you signed up before the variable was set, nothing was sent. Open the demo in a private (incognito) window to see the form again.
5. **Check the browser.** On the demo, press F12, open the **Network** tab, submit the form and look for a request to `script.google.com`. If there is none, the variable is not in the build (go back to step 1).

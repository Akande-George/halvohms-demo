/**
 * Deaths and the mortuary: a doctor certifies a death on an inpatient's chart,
 * and the mortuary attendant receives a body, clears a coroner case and
 * releases a body to the family.
 */
import { expect, test } from "@playwright/test";
import { choose, expectNoSidewaysScroll, open, signInAs } from "./helpers";

/** An Ilorin inpatient with nothing else in the browser tests depending on them. */
const INPATIENT = "pat-0032";

test("a doctor records a death and the chart shows it", async ({ page }) => {
  await signInAs(page, "Kehinde Oyelaran");
  await open(page, `/patients/${INPATIENT}`);
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Record death" }).click();

  const dialog = page.getByRole("dialog");
  // Saving with nothing filled in shows what is missing
  await dialog.getByRole("button", { name: "Record death" }).click();
  await expect(dialog).toContainText("Enter the time of death");

  // Just after midnight today, so the time is never in the future whenever the test runs
  await dialog.getByLabel("Time of death").fill("00:01");
  await choose(page, "death-place", "On the ward");
  await choose(page, "cause-0", /^J96\.0/);
  await dialog.getByRole("button", { name: "Add a cause" }).click();
  await choose(page, "cause-1", /^J18\.9/);
  await choose(page, "death-manner", "Natural causes");
  await dialog.getByRole("button", { name: "Record death" }).click();
  await expect(dialog).toBeHidden();

  await expect(main).toContainText("Died");
  await expect(main).toContainText(/certificate MCCD-ILR-\d{4}-\d{4}/);
  await expect(main.getByRole("button", { name: "Record death" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("the mortuary receives, clears and releases bodies", async ({ page }) => {
  await signInAs(page, "Oladele Garuba");
  await open(page, "/deaths");
  const main = page.getByRole("main");
  await expect(main).toContainText("Coroner case: waiting for police");
  await expectNoSidewaysScroll(page);

  // Receive the body waiting from this morning
  await main.getByRole("button", { name: /^Receive / }).first().click();
  let dialog = page.getByRole("dialog");
  await choose(page, "mrt-space", "Space A4");
  await dialog.getByLabel("Property received").fill("Wristwatch, clothing");
  await dialog.getByRole("button", { name: "Receive body" }).click();
  await expect(dialog).toBeHidden();
  await expect(main).toContainText("No bodies waiting to come in.");

  // The road crash is a coroner case: release is blocked until the police clear it
  const unknown = main.locator("li", { hasText: "Unknown male" });
  await expect(unknown.getByRole("button", { name: /^Release / })).toBeDisabled();
  await unknown.getByRole("button", { name: "Police clearance" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Police officer").fill("Insp. Bala Musa");
  await dialog.getByLabel("Police reference").fill("KW/ILR/RTA/2291");
  await dialog.getByRole("button", { name: "Record clearance" }).click();
  await expect(dialog).toBeHidden();
  await expect(unknown).toContainText("Police cleared");

  // Release a body to the family
  await unknown.getByRole("button", { name: /^Release / }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Release body" }).click();
  await expect(dialog).toContainText("The family must sign");
  await dialog.getByLabel("Collected by").fill("Musa Abdullahi");
  await dialog.getByLabel("Relationship").fill("Brother");
  await dialog.getByLabel("Phone").fill("08034567812");
  await choose(page, "rel-idtype", /NIN/);
  await dialog.getByLabel("ID number").fill("40211938476");
  await dialog.getByText("The family have signed for the body and property").click();
  await dialog.getByRole("button", { name: "Release body" }).click();
  await expect(dialog).toContainText(/still owes|Released/);
  const done = dialog.getByRole("button", { name: "Done" });
  if (await done.isVisible()) await done.click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(main.locator("section", { hasText: "Released in the last 30 days" })).toContainText("Musa Abdullahi");

  // The death register tab
  await main.getByRole("tab", { name: "Death register" }).click();
  await expect(main).toContainText("Brought in dead");
});

test("the Medical Director countersigns a death certificate", async ({ page }) => {
  // Doctors are greeted by surname, so sign in with it
  await signInAs(page, "Olarewaju");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Death certificates to countersign" })).toBeVisible();
  await expect(main).toContainText("Sule Abubakar");

  await open(page, "/deaths?tab=register");
  const row = main.locator("li", { hasText: "Sule Abubakar" });
  await expect(row).toContainText("Waiting for the Medical Director to countersign");
  await row.getByRole("button", { name: "Countersign the certificate for Sule Abubakar" }).click();
  await expect(row).toContainText("Countersigned by Dr Abdulwahab Olarewaju");
  await expectNoSidewaysScroll(page);
});

test("the Departments page shows one Medical Director per facility", async ({ page }) => {
  await signInAs(page, "Halimat Bello-Abdulkadir");
  await open(page, "/admin/departments");
  const main = page.getByRole("main");
  await expect(main.getByText("Medical Directors", { exact: true })).toBeVisible();
  for (const name of ["Dr Abdulwahab Olarewaju", "Dr Ebere Fashola", "Dr Mariam Jimoh"]) await expect(main).toContainText(name);
  await expect(main.getByRole("button", { name: /^Appoint Medical Director of / })).toHaveCount(3);
});

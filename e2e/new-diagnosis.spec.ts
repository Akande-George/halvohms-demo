/**
 * A diagnosis missing from the ICD-10 list: the search turns into a small form,
 * the doctor enters the name and code, and it is saved to the list and the visit.
 */
import { expect, test } from "@playwright/test";
import { open, signInAs } from "./helpers";

test("a doctor adds a diagnosis that is not on the list", async ({ page }) => {
  await signInAs(page, "Olarewaju");
  await open(page, "/queue");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: /^(Call in|See now)$/ }).first().click();
  await page.waitForURL(/\/consultation\//);

  const search = page.locator("#icd10-search");
  await search.fill("fibroadenoma");
  await expect(main).toContainText("Nothing matches “fibroadenoma”");
  await main.getByRole("button", { name: "Add “fibroadenoma” to the diagnosis list" }).click();

  const form = main.getByRole("form", { name: "Add a diagnosis to the list" });
  await expect(form.getByLabel("Diagnosis")).toHaveValue("Fibroadenoma");
  // The code is filled in automatically from the ICD-10 reference
  await expect(form.getByLabel("ICD-10 code")).toHaveValue("D24");
  await expect(form).toContainText("Code filled in automatically: D24 Benign neoplasm of breast");
  // A name it does not know leaves the code for the doctor
  await form.getByLabel("Diagnosis").fill("Zzyzx syndrome");
  await expect(form.getByLabel("ICD-10 code")).toHaveValue("");
  await form.getByRole("button", { name: "Save and add diagnosis" }).click();
  await expect(form).toContainText("Enter the ICD-10 code");
  await form.getByLabel("Diagnosis").fill("Fibroadenoma of breast");
  await expect(form.getByLabel("ICD-10 code")).toHaveValue("D24");
  await form.getByRole("button", { name: "Save and add diagnosis" }).click();
  await expect(form).toBeHidden();
  await expect(main).toContainText("Fibroadenoma of breast");

  // Now it is on the list, so searching again does not offer to add it a second time
  await search.fill("fibroad");
  await expect(main.getByRole("list", { name: "Add a diagnosis: matches" })).toBeVisible();
  await expect(main.getByRole("button", { name: /to the diagnosis list/ })).toHaveCount(0);
});

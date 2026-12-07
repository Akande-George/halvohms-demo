/**
 * Each role sees only its own menu items, and blocked pages stay blocked.
 */
import { expect, test } from "@playwright/test";
import { menuLabels, open, signInAs } from "./helpers";

test("the catering officer sees the cafeteria but no patient records", async ({ page }) => {
  await signInAs(page, "Emeka Nwankwo");
  const labels = await menuLabels(page);
  expect(labels).toContain("Cafeteria");
  expect(labels).not.toContain("Patients");
  expect(labels).not.toContain("Ward rounds");
  await open(page, "/patients");
  await expect(page.getByRole("main")).toContainText(/not allowed|cannot|no access|permission/i);
});

test("a cashier has no ward round, and the Matron has team pages", async ({ page }) => {
  await signInAs(page, "Emeka Obi");
  expect(await menuLabels(page)).not.toContain("Ward rounds");

  await signInAs(page, "Bukola Afolabi");
  const matron = await menuLabels(page);
  expect(matron).toEqual(expect.arrayContaining(["Ward rounds", "Roster and on-call", "Staff and HR", "Cafeteria"]));
});

test("an HMO representative cannot open the cafeteria", async ({ page }) => {
  await signInAs(page, "Adunni Coker");
  expect(await menuLabels(page)).not.toContain("Cafeteria");
  await open(page, "/cafeteria");
  await expect(page.getByRole("main")).toContainText(/not allowed|cannot|no access|permission/i);
});

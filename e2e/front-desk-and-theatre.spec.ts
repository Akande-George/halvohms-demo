/**
 * Front desk: the outpatient desk posts to any department, a departmental
 * desk only to its own, and neither picks a doctor.
 * Theatre: choose the department before the procedure, and build a team of
 * any size, including residents and interns.
 */
import { expect, test } from "@playwright/test";
import { choose, expectNoSidewaysScroll, open, signInAs } from "./helpers";

test("the outpatient front desk posts to any department without choosing a doctor", async ({ page }) => {
  await signInAs(page, "Ruqayyah Olatunji");
  await open(page, "/queue");
  await page.getByRole("button", { name: "Walk-in" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Department", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Doctor", { exact: true })).toHaveCount(0);
  await page.locator("#walkin-department").click();
  expect(await page.getByRole("option").count()).toBeGreaterThan(1);
});

test("a departmental front desk can only post to its own department", async ({ page }) => {
  await signInAs(page, "Hafsat Olaniyan");
  await open(page, "/queue");
  await page.getByRole("button", { name: "Walk-in" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("obstetrics and gynaecology front desk");
  await expect(dialog.locator("#walkin-department")).toContainText("Obstetrics and gynaecology");
  await expect(dialog.getByText("Doctor", { exact: true })).toHaveCount(0);
  await page.locator("#walkin-department").click();
  await expect(page.getByRole("option")).toHaveCount(1);
});

test("an operation is booked by department, with a bigger team", async ({ page }) => {
  await signInAs(page, "Patience Okon");
  await open(page, "/theatre");
  await page.getByRole("button", { name: "Book an operation" }).click();
  const dialog = page.getByRole("dialog");

  // Procedures wait for the department, then only that department's are listed
  await expect(dialog).toContainText("Choose a department first");
  await choose(page, "tb-dept", "Surgery");
  await page.locator("#tb-proc").click();
  await expect(page.getByRole("option", { name: /Inguinal hernia repair/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /Caesarean section/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Starts with surgeon, anaesthetist and scrub nurse; add a resident and an intern
  const roles = dialog.locator('[id^="team-role-"]');
  await expect(roles).toHaveCount(3);
  await dialog.getByRole("button", { name: "Add team member" }).click();
  await dialog.getByRole("button", { name: "Add team member" }).click();
  await expect(roles).toHaveCount(5);
  const fourth = await roles.nth(3).getAttribute("id");
  const fifth = await roles.nth(4).getAttribute("id");
  await choose(page, fourth!, "Resident");
  await choose(page, fifth!, "Intern");
  await expect(roles.nth(3)).toContainText("Resident");
  await expect(roles.nth(4)).toContainText("Intern");

  // Role names fit in their boxes (not cut off)
  const cut = await roles.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length);
  expect(cut).toBe(0);
  await expectNoSidewaysScroll(page);
});

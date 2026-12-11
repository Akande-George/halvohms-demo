/**
 * Clinic injection courses: the nurse gives a booked injection from the
 * injection clinic, and the patient's Medications tab shows the calendar
 * and who gave each dose.
 */
import { expect, test } from "@playwright/test";
import { choose, expectNoSidewaysScroll, open, signInAs } from "./helpers";

const MUSA = "pat-0010";

test("a nurse gives a booked injection and the chart records who gave it", async ({ page }) => {
  await signInAs(page, "Bukola Afolabi");
  await open(page, "/injections");
  const main = page.getByRole("main");
  await expect(main).toContainText("Musa Danjuma");
  await expect(main).toContainText("Overdue (1)");
  await expectNoSidewaysScroll(page);

  await main.getByRole("button", { name: "Record injection for Musa Danjuma" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("dose 7 of 12");
  await dialog.getByRole("button", { name: "Record injection" }).click();
  await expect(dialog).toContainText("Choose where the injection was given");
  await choose(page, "inj-site", "Abdomen");
  await dialog.getByRole("button", { name: "Record injection" }).click();
  await expect(dialog).toBeHidden();
  await expect(main).toContainText("Given today (1)");
  await expect(main.locator("li", { hasText: "Musa Danjuma" })).toContainText("by Mrs Bukola Afolabi, abdomen");

  // The chart's Medications tab: the course, its calendar and who gave each dose
  await open(page, `/patients/${MUSA}?tab=medications`);
  const course = main.getByRole("article", { name: "Epoetin alfa injection course" });
  await expect(course).toContainText("7 of 12 given");
  await expect(course.getByRole("grid")).toBeVisible();
  await expect(course).toContainText("Given 2 days late");
  await expect(course.locator("li", { hasText: "Dose 7" })).toContainText("by Mrs Bukola Afolabi");
  await expectNoSidewaysScroll(page);
});

test("doctors see the Medications tab (renamed from Medicines)", async ({ page }) => {
  await signInAs(page, "Olarewaju");
  await open(page, `/patients/${MUSA}`);
  await expect(page.getByRole("tab", { name: "Medications" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Medicines" })).toHaveCount(0);
});

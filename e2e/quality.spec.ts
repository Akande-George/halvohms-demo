/**
 * Quality control officer: sees how care is going, then logs a complaint,
 * assigns it, and closes it with an outcome.
 */
import { expect, test } from "@playwright/test";
import { choose, expectNoSidewaysScroll, open, signInAs } from "./helpers";

test("the quality officer's dashboard shows the measures and open cases", async ({ page }) => {
  await signInAs(page, "Yetunde Balogun");
  const main = page.getByRole("main");
  await expect(main).toContainText("How care is going");
  await expect(main).toContainText("Inpatients with a raised warning score");
  await expect(main).toContainText("Incidents and feedback");
  await expectNoSidewaysScroll(page);
});

test("log, assign and close a complaint", async ({ page }) => {
  await signInAs(page, "Yetunde Balogun");
  await open(page, "/quality");
  const main = page.getByRole("main");
  await expect(main).toContainText("Claims rejected");
  await main.getByRole("tab", { name: /Incidents and feedback/ }).click();
  await expect(main).toContainText("Wrong-time dose of insulin");

  await main.getByRole("button", { name: "Log a case" }).click();
  const dialog = page.getByRole("dialog");
  await choose(page, "qc-kind", "Complaint");
  await choose(page, "qc-source", "Relative or carer");
  await choose(page, "qc-severity", /^Moderate/);
  await dialog.getByLabel("Title").fill("Rude reception at the pharmacy window");
  await dialog.getByLabel("What happened").fill("A relative says the pharmacy window staff shouted at her when she asked about a missing drug.");
  await dialog.getByRole("button", { name: "Log case" }).click();
  await expect(dialog).toBeHidden();

  const card = main.locator("li", { hasText: "Rude reception at the pharmacy window" });
  await card.getByRole("button", { name: /^Open / }).click();
  const caseDialog = page.getByRole("dialog");
  await choose(page, "qc-assignee", /Afolabi/);
  await caseDialog.getByRole("button", { name: "Assign" }).click();
  await expect(caseDialog).toContainText("Being looked into by");
  await caseDialog.getByRole("button", { name: "Close case" }).click();
  const reason = page.getByRole("dialog");
  await reason.getByRole("textbox").fill("Apologised to the family; customer care refresher for pharmacy staff.");
  await reason.getByRole("button", { name: "Close case" }).click();
  await expect(main.locator("li", { hasText: "Rude reception at the pharmacy window" })).toHaveCount(0);
});

test("a nurse has no quality menu item", async ({ page }) => {
  await signInAs(page, "Bukola Afolabi");
  await open(page, "/quality");
  await expect(page.getByRole("main")).not.toContainText("Log a case");
});

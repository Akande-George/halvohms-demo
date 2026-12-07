/**
 * Ward round: a doctor goes bed by bed, sees the early warning score and
 * records a review; a nurse can read the round but not write the review.
 */
import { expect, test } from "@playwright/test";
import { choose, expectNoSidewaysScroll, open, signInAs } from "./helpers";

test("a doctor records a ward round review", async ({ page }) => {
  await signInAs(page, "Kehinde Oyelaran");
  await open(page, "/wards/round");
  await page.getByRole("link", { name: /Start round/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ward round:");

  await open(page, "/wards/round/ward-ilr-mmw");
  const main = page.getByRole("main");
  await expect(main).toContainText("Seen 0 of 6");
  // The patient who got worse overnight is first, with a rising score
  await expect(main).toContainText("NEWS2 up from 1");
  await expect(main).toContainText("Early warning score (NEWS2)");
  await expectNoSidewaysScroll(page);

  await page.getByRole("button", { name: "Record review" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Plan (P)").fill("Blood cultures, start oxygen, review antibiotics.");
  await dialog.getByText("Clot prevention (VTE) assessed").click();
  await choose(page, "wr-escalation", /Full escalation/);
  await choose(page, "wr-decision", /Step up care/);
  await dialog.getByPlaceholder(/Repeat blood count/).fill("Blood cultures before next dose");
  await dialog.getByRole("button", { name: "Add job" }).click();
  await dialog.getByRole("button", { name: "Save review" }).click();
  await page.getByRole("dialog").filter({ hasText: "Save this review?" }).getByRole("button", { name: "Save review" }).click();

  await expect(main).toContainText("Seen 1 of 6");
  await expect(main.getByRole("tab", { name: /Jobs list \(8\)/ })).toBeVisible();
});

test("a nurse reads the round but cannot write the review", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/wards/round/ward-ilr-mmw");
  await expect(page.getByRole("main")).toContainText("Early warning score (NEWS2)");
  await expect(page.getByRole("button", { name: "Record review" })).toHaveCount(0);
  // Nurses tick off jobs from the jobs list
  await page.getByRole("tab", { name: /Jobs list/ }).click();
  const job = page.getByRole("checkbox").first();
  await job.click();
  await expect(page.getByRole("tab", { name: /Jobs list \(6\)/ })).toBeVisible();
});

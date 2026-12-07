/**
 * Cafeteria: the till, a patient's meal on the hospital bill, and ward diets
 * flowing from the nurse to the kitchen.
 */
import { expect, test } from "@playwright/test";
import { choose, expectNoSidewaysScroll, open, signInAs } from "./helpers";

test("the catering officer sells to a visitor and to a patient's bill", async ({ page }) => {
  await signInAs(page, "Emeka Nwankwo");
  await open(page, "/cafeteria?tab=till");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: /^Jollof rice and plantain/ }).click();
  await main.getByRole("button", { name: /^Jollof rice and plantain/ }).click();
  await main.getByRole("button", { name: /^Zobo/ }).click();
  await expect(main).toContainText("₦3,500.00");
  await expectNoSidewaysScroll(page);
  await main.getByRole("button", { name: "Record sale" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Record sale" }).click();
  await expect(main.getByRole("status")).toContainText("recorded: ₦3,500.00");

  // A patient's meal goes on their hospital bill
  await main.getByRole("button", { name: /^Moi moi/ }).click();
  await main.getByLabel("Patient on a ward").click();
  await choose(page, "till-patient", /MMW-A2/);
  await main.getByRole("button", { name: "Add to hospital bill" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Add to bill" }).click();
  await expect(main.getByRole("status")).toContainText("added to the hospital bill");

  await page.getByRole("tab", { name: /Today's sales \(8\)/ }).click();
  await expect(main).toContainText("Add to hospital bill");
});

test("only the catering manager can void a sale", async ({ page }) => {
  await signInAs(page, "Emeka Nwankwo");
  await open(page, "/cafeteria?tab=sales");
  await expect(page.getByRole("button", { name: /Void sale/ })).toHaveCount(0);

  await signInAs(page, "Iyabo Ogunleye");
  await open(page, "/cafeteria?tab=sales");
  await page.getByRole("button", { name: /Void sale/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason").fill("Customer changed their mind");
  await dialog.getByRole("button", { name: "Void sale" }).click();
  await expect(page.getByRole("main")).toContainText("Customer changed their mind");
});

test("a nurse changes a diet and the kitchen sees it", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/cafeteria?tab=meals");
  // Nurses see the menu and ward meals, but not the till
  await expect(page.getByRole("tab", { name: "Till" })).toHaveCount(0);
  await page.getByRole("button", { name: "Change diet" }).first().click();
  await choose(page, "diet-type", "Nil by mouth");
  await page.getByRole("dialog").getByLabel(/Note for the kitchen/).fill("Fasting for a scan");
  await page.getByRole("dialog").getByRole("button", { name: "Save diet" }).click();
  await expect(page.getByRole("main")).toContainText("Fasting for a scan");

  await signInAs(page, "Emeka Nwankwo");
  await open(page, "/cafeteria?tab=meals");
  const main = page.getByRole("main");
  await expect(main).toContainText("Fasting for a scan");
  await expect(main.getByRole("button", { name: "Change diet" })).toHaveCount(0);
  await main.getByRole("button", { name: "Mark lunch sent" }).first().click();
  await expect(main).toContainText(/Lunch sent/);
  await expectNoSidewaysScroll(page);
});

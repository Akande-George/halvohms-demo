/**
 * Ambulance service: the dispatcher sends an ambulance to a waiting call, and
 * the paramedic on the road-crash call records care and hands the patient over
 * to the emergency department.
 */
import { expect, test } from "@playwright/test";
import { choose, expectNoSidewaysScroll, open, signInAs } from "./helpers";

test("the dispatcher sends an ambulance to a waiting call", async ({ page }) => {
  await signInAs(page, "Morenike Akinwande");
  await open(page, "/ambulance");
  const main = page.getByRole("main");
  await expect(main).toContainText("34 weeks pregnant");
  await expectNoSidewaysScroll(page);

  const card = main.locator("li", { hasText: "34 weeks pregnant" });
  await card.getByRole("button", { name: /^Open / }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send ambulance" }).click();

  const dialog = page.getByRole("dialog");
  await choose(page, "dispatch-ambulance", /ILR-AMB-2/);
  await dialog.getByText("Chiamaka Okafor").click();
  await dialog.getByText("Ibrahim Yakubu").click();
  await dialog.getByRole("button", { name: "Send ambulance" }).click();
  await expect(dialog).toBeHidden();
  await expect(main.locator("li", { hasText: "34 weeks pregnant" })).toContainText("On the way to the scene");
});

test("the paramedic records care and hands over to the emergency team", async ({ page }) => {
  await signInAs(page, "Abdulrahman Salami");
  await open(page, "/ambulance");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Your trip" })).toBeVisible();
  await main.locator("section", { hasText: "Your trip" }).getByRole("button", { name: /^Open / }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Cervical collar");
  await dialog.getByLabel("Pulse (/min)").fill("108");
  await dialog.getByLabel("Oxygen (%)").fill("95");
  await dialog.getByRole("button", { name: "Save vitals" }).click();
  await expect(dialog).toContainText("pulse 108");
  await dialog.getByLabel("Care given").fill("Tranexamic acid 1 g IV over 10 minutes");
  await dialog.getByRole("button", { name: "Add medicine given" }).click();
  await expect(dialog).toContainText("Tranexamic acid");

  await dialog.getByRole("button", { name: "Patient on board, going to hospital" }).click();
  await dialog.getByRole("button", { name: "Arrived at hospital" }).click();
  await dialog.getByRole("button", { name: "Hand over patient" }).click();
  const handover = page.getByRole("dialog");
  await handover.getByLabel("Handover").fill("Okada rider, head injury, GCS 11 improving to 13. Collar and board on. Tranexamic acid given.");
  await handover.getByRole("button", { name: "Hand over" }).click();
  await expect(handover).toBeHidden();
  await expect(main).toContainText("You are not on a call");
});

test("a nurse has no ambulance page", async ({ page }) => {
  await signInAs(page, "Bukola Afolabi");
  await open(page, "/ambulance");
  await expect(page.getByRole("main")).not.toContainText("Log a call");
});

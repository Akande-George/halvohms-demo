/**
 * Staff chat: a nurse reads her department group and messages a doctor,
 * and roles without chat (cleaners) have no Messages menu.
 */
import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, open, signInAs } from "./helpers";

test("a nurse reads her department group and messages a doctor", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/messages");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /Obstetrics and gynaecology, Ilorin/ })).toBeVisible();
  await main.getByRole("button", { name: "New chat" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Search colleagues").fill("Chinedu Okafor");
  await dialog.getByRole("button", { name: /Chinedu Okafor/ }).click();
  await main.getByLabel("Message", { exact: true }).fill("Bed 7 is ready for review");
  await main.getByRole("button", { name: "Send" }).click();
  await expect(main).toContainText("Bed 7 is ready for review");
  await expectNoSidewaysScroll(page);
});

test("a sent message can be removed and stays as a grey note", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/messages");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("dialog").getByLabel("Search colleagues").fill("Chinedu Okafor");
  await page.getByRole("dialog").getByRole("button", { name: /Chinedu Okafor/ }).click();
  await main.getByLabel("Message", { exact: true }).fill("Please check bed 9");
  await main.getByRole("button", { name: "Send" }).click();
  await main.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove message" }).click();
  await expect(main).toContainText("Message removed");
  await expect(main).not.toContainText("Please check bed 9");
});

test("cleaners have no Messages menu", async ({ page }) => {
  await signInAs(page, "Comfort Ayodele", /\/tasks/);
  // Open the menu if the screen hides it behind a button, then look for the link
  const toggle = page.getByRole("button", { name: "Open menu" });
  if (await toggle.isVisible()) await toggle.click();
  await expect(page.getByRole("link", { name: "Messages" })).toHaveCount(0);
});

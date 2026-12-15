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
  await main.getByRole("button", { name: "Remove message", exact: true }).click();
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
  // Opening the page directly is blocked too
  await open(page, "/messages");
  await expect(page.getByText("This page is not for your role")).toBeVisible();
});

test("group chat shows each sender's avatar and a day divider", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/messages");
  const main = page.getByRole("main");
  await main.getByRole("link", { name: /All staff, Ilorin/ }).click();
  const avatars = main.getByTestId("sender-avatar");
  await expect(avatars.first()).toBeVisible();
  // At least two different senders, each with their own initials
  const initials = new Set((await avatars.allInnerTexts()).map((t) => t.trim()));
  expect(initials.size).toBeGreaterThanOrEqual(2);
  await expect(main.getByRole("separator").filter({ hasText: /Today|Yesterday/ }).first()).toBeVisible();
  await expectNoSidewaysScroll(page);
});

// The seeded urgent notice from the Ilorin facility admin reaches everyone at Ilorin, porters too
test("a porter acknowledges the urgent oxygen notice", async ({ page }) => {
  await signInAs(page, "Sunday Ojo", /\/tasks/);
  const bar = page.getByRole("alert").filter({ hasText: "Oxygen plant maintenance tonight" });
  await expect(bar).toBeVisible();
  await expectNoSidewaysScroll(page);
  await bar.getByRole("button", { name: "Got it" }).click();
  await expect(bar).toHaveCount(0);
});

test("the Medical Director posts an urgent notice and a nurse sees it", async ({ page }) => {
  await signInAs(page, "Abdulwahab Olarewaju");
  await open(page, "/announcements");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "New announcement" }).click();
  const d = page.getByRole("dialog");
  // Empty form shows the errors under the fields
  await d.getByRole("button", { name: "Post" }).click();
  await expect(d).toContainText("Give the notice a title");
  await d.getByLabel("Title").fill("Lift 2 out of service");
  await d.getByLabel("Message").fill("Use lift 1 for trolleys until 4pm.");
  await d.getByLabel("Mark as urgent").check();
  await d.getByRole("button", { name: "Post" }).click();
  await expect(d).toHaveCount(0);
  await expect(main).toContainText("Lift 2 out of service");
  await signInAs(page, "Grace Eze");
  // The bar shows the oldest unacknowledged notice first, so clear the seeded oxygen notice
  await page.getByRole("alert").getByRole("button", { name: "Got it" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Lift 2 out of service" })).toBeVisible();
});

test("the facility admin sees who acknowledged the oxygen notice", async ({ page }) => {
  await signInAs(page, "Tunde Adeyemi");
  await open(page, "/announcements");
  await expect(page.getByRole("main")).toContainText(/Acknowledged by \d+ of \d+/);
  await expectNoSidewaysScroll(page);
});

test("a nurse opens a routine notice and can read all of it", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/announcements");
  await page.getByRole("main").getByRole("button", { name: /Annual staff licence renewal reminder/ }).click();
  await expect(page.getByRole("dialog")).toContainText("cannot be placed on the rota");
});

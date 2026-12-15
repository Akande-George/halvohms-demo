/**
 * The "How to use" guide: topics follow the signed-in role, search filters them,
 * every role (even a cleaner) can open it, and it fits a phone screen.
 */
import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll, open, signInAs } from "./helpers";

/** Cleaners and porters land on My tasks, not the dashboard, so they need their own sign-in steps. */
async function signInToTasks(page: Page, name: string): Promise<void> {
  await page.goto("/");
  const person = page.locator(`button:has-text("${name}"), a:has-text("${name}")`).first();
  const firstVisit = page.getByRole("button", { name: "Use Halvo Hospital" });
  await expect(person.or(firstVisit)).toBeVisible();
  if (await firstVisit.isVisible()) {
    await page.locator("#visitor-email").fill("e2e@example.com");
    await firstVisit.click();
  }
  await person.click();
  await expect(page).toHaveURL(/\/tasks/);
}

test("a nurse sees clinical topics, but not billing-only ones, while the role filter is on", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/help");
  await expect(page.getByRole("heading", { name: "How to use", level: 1 })).toBeVisible();

  await expect(page.locator("#record-vital-signs")).toBeVisible();
  // The cashier's till is not something a nurse can open
  await expect(page.locator("#take-payment")).toHaveCount(0);

  // Turn the filter off and every topic is listed
  await page.getByLabel("Only what my role can use").click();
  await expect(page.locator("#take-payment")).toBeVisible();
});

test("a topic opens to show its steps, and /help#topic opens it directly", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/help");
  const topic = page.locator("#record-vital-signs");
  await topic.getByRole("button", { name: /Record vital signs/ }).click();
  await expect(topic.getByRole("heading", { name: "Steps" })).toBeVisible();
  await expect(topic.getByRole("link", { name: /Open this page/ })).toBeVisible();

  // The pharmacy topic is hidden from a nurse, so opening it by its link switches the role filter off
  await open(page, "/help#dispense");
  await expect(page.locator("#dispense").getByRole("heading", { name: "Steps" })).toBeVisible();
});

test("searching filters the topics and shows an empty state when nothing matches", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  await open(page, "/help");
  const all = await page.locator("main section[id]").count();

  await page.getByRole("searchbox", { name: "Search the guide" }).fill("vital signs");
  await expect(page.locator("#record-vital-signs")).toBeVisible();
  const filtered = await page.locator("main section[id]").count();
  expect(filtered).toBeGreaterThan(0);
  expect(filtered).toBeLessThan(all);

  await page.getByRole("searchbox", { name: "Search the guide" }).fill("zzzyyyxxx");
  await expect(page.getByText("Nothing in the guide matches")).toBeVisible();
});

test("a cleaner can open the guide and sees the task topic", async ({ page }) => {
  await signInToTasks(page, "Comfort Ayodele");
  await open(page, "/help");
  await expect(page.getByRole("heading", { name: "How to use", level: 1 })).toBeVisible();
  await expect(page.locator("#my-tasks")).toBeVisible();
  await expect(page.locator("#take-payment")).toHaveCount(0);
});

test("the guide has no sideways scroll on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await signInAs(page, "Grace Eze");
  await open(page, "/help");
  await page.locator("#record-vital-signs").getByRole("button").first().click();
  await expectNoSidewaysScroll(page);
});

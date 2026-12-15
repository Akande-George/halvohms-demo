/**
 * Shared steps for the end-to-end tests.
 */
import { expect, type Page } from "@playwright/test";

/** Sign in from the "Try the demo" role picker by the person's name, and wait for their dashboard. */
export async function signInAs(page: Page, name: string, landing: RegExp = /\/dashboard/): Promise<void> {
  await page.goto("/");
  const person = page.locator(`button:has-text("${name}"), a:has-text("${name}")`).first();
  const firstVisit = page.getByRole("button", { name: "Use Halvo Hospital" });
  // A brand-new browser is first asked which hospital the demo is for
  await expect(person.or(firstVisit)).toBeVisible();
  if (await firstVisit.isVisible()) {
    await page.locator("#visitor-email").fill("e2e@example.com");
    await firstVisit.click();
  }
  await person.click();
  // Roles without a dashboard (such as cleaners) land on another page: pass it as `landing`
  await expect(page).toHaveURL(landing);
  // Only the dashboard greets people by name (by first name, or by family name after a title such as "Dr")
  if (landing.test("/dashboard")) await expect(page.getByRole("main")).toContainText(new RegExp(name.split(" ").join("|")));
}

/** Open a page and wait until its loading skeletons are gone. */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/** Fail if the page is wider than the screen (something would need sideways scrolling). */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const { scrollWidth, width } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(scrollWidth, `page is ${scrollWidth}px wide on a ${width}px screen`).toBeLessThanOrEqual(width + 1);
}

/** Pick an option in one of the app's drop-downs (they are Radix selects, not native ones). */
export async function choose(page: Page, triggerId: string, option: string | RegExp): Promise<void> {
  await page.locator(`#${triggerId}`).click();
  await page.getByRole("option", { name: option }).first().click();
}

/** The phone layout hides the menu behind a button; open it if needed. */
export async function openMenu(page: Page): Promise<void> {
  const toggle = page.getByRole("button", { name: "Open menu" });
  if (await toggle.isVisible()) await toggle.click();
  await expect(page.getByRole("navigation", { name: "Main menu" }).last()).toBeVisible();
}

/** The labels in the main menu, read after opening it on small screens. */
export async function menuLabels(page: Page): Promise<string[]> {
  await openMenu(page);
  const labels = await page.getByRole("navigation", { name: "Main menu" }).last().getByRole("link").allInnerTexts();
  return labels.map((l) => l.trim().split("\n")[0]);
}

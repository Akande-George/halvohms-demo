/**
 * Every main page opens without errors and fits the screen, on phone, tablet
 * and desktop (the three Playwright projects). Signed in as the group super
 * admin, who can open every page.
 */
import { expect, test } from "@playwright/test";
// Fixed ids, so the test does not depend on the seed code
const STORY = { TAJUDEEN: "pat-0002" };
import { expectNoSidewaysScroll, open, signInAs } from "./helpers";

const PAGES = [
  "/dashboard",
  "/journey",
  "/patients",
  "/queue",
  "/appointments",
  "/lab",
  "/imaging",
  "/pharmacy",
  "/wards",
  "/wards/round",
  "/wards/round/ward-ilr-mmw",
  "/theatre",
  "/maternity",
  "/immunisations",
  "/billing",
  "/insurance",
  "/inventory",
  "/hr",
  "/roster",
  "/messages",
  "/announcements",
  "/cafeteria",
  "/cafeteria?tab=till",
  "/cafeteria?tab=sales",
  "/cafeteria?tab=meals",
  "/admin/facilities",
  "/admin/users",
  "/admin/departments",
  "/reports",
  "/admin/audit",
];

test("every main page loads and fits the screen", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signInAs(page, "Halimat Bello-Abdulkadir");
  for (const path of PAGES) {
    await test.step(path, async () => {
      await open(page, path);
      await expect(page.getByRole("heading", { level: 1 }).first(), `${path} has a heading`).toBeVisible();
      await expect(page.getByText(/something went wrong/i), `${path} shows no error`).toHaveCount(0);
      await expectNoSidewaysScroll(page);
    });
  }
  expect(errors, "no JavaScript errors").toEqual([]);
});

test("a patient chart fits the screen", async ({ page }) => {
  await signInAs(page, "Kehinde Oyelaran");
  // Tajudeen is one of the seeded story patients, with visits, results and medicines
  await open(page, `/patients/${STORY.TAJUDEEN}`);
  await expect(page.getByRole("main")).toContainText("Tajudeen");
  await expectNoSidewaysScroll(page);
  for (const tab of await page.getByRole("tab").all()) {
    await tab.click();
    await expectNoSidewaysScroll(page);
  }
});

/** The "How to use" guide can be read before anyone picks a role. */
import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll } from "./helpers";

for (const size of [{ name: "desktop", width: 1280, height: 800 }, { name: "phone", width: 375, height: 700 }]) {
  test(`a brand-new browser opens the guide from the start page (${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/");
    await page.getByRole("link", { name: "How to use" }).click();
    await expect(page).toHaveURL(/\/guide/);
    await expect(page.getByRole("heading", { name: "How to use", level: 1 })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search the guide" }).fill("vital signs");
    const topic = page.locator("#record-vital-signs");
    await expect(topic).toBeVisible();
    await expect(page.getByLabel("Only what my role can use")).toHaveCount(0);
    await topic.getByRole("button", { name: /Record vital signs/ }).click();
    await expect(topic.getByRole("link", { name: "Pick a role to try this" })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.getByRole("link", { name: "Back to start" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
}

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

// The contents list: a side column on wide screens, a "Jump to a topic" box below that
test("the contents list jumps to a topic, opens it and follows the search", async ({ page }) => {
  await page.goto("/guide");
  await expect(page.getByRole("heading", { name: "How to use", level: 1 })).toBeVisible();
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  const topic = page.locator("#record-vital-signs");
  if (wide) {
    const nav = page.getByRole("navigation", { name: "Guide contents" });
    // Contents start collapsed: only the area name shows until it is clicked
    const area = nav.getByRole("button", { name: /^Patient care/ });
    await expect(area).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByRole("link", { name: "Record vital signs" })).toHaveCount(0);
    await area.click();
    await expect(area).toHaveAttribute("aria-expanded", "true");
    await nav.getByRole("link", { name: "Record vital signs" }).click();
    await expect(topic.getByRole("heading", { name: "Steps" })).toBeVisible();
    await expect(page).toHaveURL(/#record-vital-signs/);
    await expect(topic).toBeInViewport();
    await expect(nav.getByRole("link", { name: "Record vital signs" })).toHaveAttribute("aria-current", "true");
    await page.getByRole("searchbox", { name: "Search the guide" }).fill("zzzznomatch");
    await expect(nav.getByText("No topics match")).toBeVisible();
  } else {
    await page.getByRole("button", { name: "Jump to a topic" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^Patient care/ }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Record vital signs" }).click();
    await expect(topic.getByRole("heading", { name: "Steps" })).toBeVisible();
    await expect(topic).toBeInViewport();
  }
  await expectNoSidewaysScroll(page);
});

test("the contents list also sits beside the signed-in guide", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, "the side column is for wide screens");
  await page.goto("/");
  const firstVisit = page.getByRole("button", { name: "Use Halvo Hospital" });
  await expect(firstVisit.or(page.getByRole("button", { name: /Grace Eze/ }).first())).toBeVisible();
  if (await firstVisit.isVisible()) {
    await page.locator("#visitor-email").fill("e2e@example.com");
    await firstVisit.click();
  }
  await page.locator('button:has-text("Grace Eze"), a:has-text("Grace Eze")').first().click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/help");
  const nav = page.getByRole("navigation", { name: "Guide contents" });
  await nav.getByRole("button", { name: /^Patient care/ }).click();
  await expect(nav.getByRole("link", { name: "Record vital signs" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("a Contents link opens its topic again after it was closed, and searching pauses folding", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, "the side column is for wide screens");
  await page.goto("/guide");
  const nav = page.getByRole("navigation", { name: "Guide contents" });
  const area = nav.getByRole("button", { name: /^Patient care/ });
  await area.click();
  const link = nav.getByRole("link", { name: "Record vital signs" });
  const topic = page.locator("#record-vital-signs");
  await link.click();
  await expect(topic.getByRole("heading", { name: "Steps" })).toBeVisible();
  // Close it from its own header, then pick it again in Contents (the address already names it)
  await topic.getByRole("button", { name: /Record vital signs/ }).click();
  await expect(topic.getByRole("heading", { name: "Steps" })).toHaveCount(0);
  await link.click();
  await expect(topic.getByRole("heading", { name: "Steps" })).toBeVisible();

  // While searching, every matching area is shown and cannot be folded; clearing restores the reader's choice
  const search = page.getByRole("searchbox", { name: "Search the guide" });
  await search.fill("claim");
  const billing = nav.getByRole("button", { name: /^Billing and insurance/ });
  await expect(billing).toHaveAttribute("aria-expanded", "true");
  await expect(billing).toBeDisabled();
  await search.fill("");
  await expect(billing).toHaveAttribute("aria-expanded", "false");
  await expect(nav.getByRole("button", { name: /^Patient care/ })).toHaveAttribute("aria-expanded", "true");
});

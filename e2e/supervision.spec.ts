/**
 * Attending and resident doctors: the resident has their own sign-in, and
 * the supervising attending co-signs the operation the resident will lead.
 */
import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, open, signInAs } from "./helpers";

test("the role picker offers a resident doctor sign-in", async ({ page }) => {
  await page.goto("/");
  const firstVisit = page.getByRole("button", { name: "Use Halvo Hospital" });
  const resident = page.getByText("Resident doctor", { exact: true });
  // Wait for either the first-visit setup screen or the role picker, whichever loads
  await expect(firstVisit.or(resident).first()).toBeVisible();
  if (await firstVisit.isVisible()) {
    await page.locator("#visitor-email").fill("e2e@example.com");
    await firstVisit.click();
  }
  await expect(resident).toBeVisible();
  await expect(page.getByText("Ifeoluwa Adewale").first()).toBeVisible();
});

test("an attending co-signs a resident's operation", async ({ page }) => {
  // Specialists are greeted by surname ("Dr Ogunbiyi"), so sign in by surname
  await signInAs(page, "Ogunbiyi");
  await open(page, "/cosign");
  const main = page.getByRole("main");
  await expect(main).toContainText("Caesarean section");
  await expect(main).toContainText("Led by Dr Ifeoluwa Adewale");
  await expectNoSidewaysScroll(page);
  await main.getByRole("button", { name: "Co-sign" }).first().click();
  await expect(main).toContainText("Nothing waiting for you");
});

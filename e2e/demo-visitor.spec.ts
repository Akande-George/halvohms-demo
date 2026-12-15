/**
 * The start page asks a new visitor for their email before the demo opens.
 */
import { expect, test } from "@playwright/test";

test("a new visitor must give an email before the demo opens", async ({ page }) => {
  await page.goto("/");
  const email = page.locator("#visitor-email");
  await expect(email).toBeVisible();

  // No email: the demo does not open and says what is missing
  await page.getByLabel("Hospital or facility name").fill("Lagoon Hospitals");
  await page.getByRole("button", { name: "Create my demo" }).click();
  await expect(page.getByText("Enter a valid email")).toBeVisible();

  // The "just looking" shortcut needs the email too
  await page.getByRole("button", { name: "Use Halvo Hospital" }).click();
  await expect(page.getByText("Enter a valid email")).toBeVisible();

  await email.fill("ade.bello@gmail.com");
  await page.getByRole("button", { name: "Create my demo" }).click();
  await expect(page.getByText("Lagoon Hospitals").first()).toBeVisible();

  // Changing the hospital name later does not ask for the email again
  await page.goto("/setup");
  await expect(page.getByLabel("Hospital or facility name")).toBeVisible();
  await expect(email).toHaveCount(0);
});

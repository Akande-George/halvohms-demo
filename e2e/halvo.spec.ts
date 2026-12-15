/**
 * Halvo, the guide assistant in the bottom-right corner: it answers from the
 * guide before and after sign-in, opens pages, keeps its chat between pages,
 * closes with Esc, fills a phone screen, and never covers the role picker.
 */
import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll, signInAs } from "./helpers";

/** On a brand-new browser the start page first asks for the hospital name; fill it in. */
async function startPage(page: Page): Promise<void> {
  await page.goto("/");
  const firstVisit = page.getByRole("button", { name: "Use Halvo Hospital" });
  await expect(firstVisit.or(page.getByRole("button", { name: /Grace Eze/ }).first())).toBeVisible();
  if (await firstVisit.isVisible()) {
    await page.locator("#visitor-email").fill("e2e@example.com");
    await firstVisit.click();
  }
  await expect(page.getByRole("button", { name: /Grace Eze/ }).first()).toBeVisible();
}

async function openHalvo(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Ask Halvo" }).click();
  const chat = page.getByRole("dialog", { name: "Halvo" });
  await expect(chat).toBeVisible();
  return chat;
}

async function ask(chat: Locator, question: string): Promise<void> {
  await chat.getByLabel("Ask Halvo a question").fill(question);
  await chat.getByRole("button", { name: "Send", exact: true }).click();
}

test("before sign-in, Halvo answers with the steps and offers to pick a role", async ({ page }) => {
  await startPage(page);
  const chat = await openHalvo(page);
  await expect(chat).toContainText("Hi, I'm Halvo");
  // General suggestions before sign-in
  await expect(chat.getByRole("button", { name: "How do I pick a role?" })).toBeVisible();

  await ask(chat, "how do I take vitals");
  const log = chat.getByRole("log");
  await expect(log).toContainText("Record vital signs");
  await expect(log.locator("ol li").first()).toBeVisible();
  await expect(chat.getByRole("link", { name: /Pick a role to try this/ })).toBeVisible();
  await expect(chat.getByRole("link", { name: /Read in the guide/ })).toHaveAttribute("href", "/guide#record-vital-signs");

  // Something the guide does not cover
  await ask(chat, "xqzzv blorf");
  await expect(log).toContainText("I couldn't find that in the guide.");

  // Start over clears the chat but keeps the greeting
  await chat.getByRole("button", { name: "Start over" }).click();
  await expect(log).not.toContainText("Record vital signs");
  await expect(log).toContainText("Hi, I'm Halvo");
});

test("signed in as a doctor, Open this page goes there and the chat is kept", async ({ page }) => {
  await signInAs(page, "Kehinde Oyelaran");
  const chat = await openHalvo(page);
  await ask(chat, "How do I prescribe medicines?");
  await expect(chat.getByRole("log")).toContainText("Prescribe medicines");
  await chat.getByRole("link", { name: /Open this page/ }).click();
  await expect(page).toHaveURL(/\/queue/);
  await expect(page.getByRole("dialog", { name: "Halvo" })).toBeHidden();
  // Focus moves to the new page's main area, not back to the Ask Halvo button
  await expect(page.locator("#main")).toBeFocused();

  // The conversation survives moving to another page
  const again = await openHalvo(page);
  await expect(again.getByRole("log")).toContainText("Prescribe medicines");

  // A related topic shows as a new answer
  await ask(again, "dispense a drug");
  await expect(again.getByRole("log")).toContainText("Dispense a prescription");
  const related = again.getByRole("group", { name: "Related topics" }).last().getByRole("button").first();
  const title = (await related.innerText()).trim();
  await related.click();
  await expect(again.getByRole("log").locator("p.font-semibold").last()).toHaveText(title);
});

test("Esc closes Halvo and focus goes back to the button", async ({ page }) => {
  await startPage(page);
  const button = page.getByRole("button", { name: "Ask Halvo" });
  const chat = await openHalvo(page);
  await expect(chat.getByLabel("Ask Halvo a question")).toBeFocused();
  // Tab moves around inside the chat and never leaves it while it is open
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await chat.evaluate((dialog) => dialog.contains(document.activeElement)), `focus is inside the chat after ${i + 1} Tab presses`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
  await expect(button).toBeFocused();
});

test("signed in, a topic the role can't use says who to try it as, with no Open this page", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  const chat = await openHalvo(page);
  await ask(chat, "pay a bill in part");
  const log = chat.getByRole("log");
  await expect(log).toContainText("Take a payment and print a receipt");
  await expect(log).toContainText("Your role can't use this. Try it as");
  await expect(chat.getByRole("link", { name: /Open this page/ })).toHaveCount(0);
  await expect(chat.getByRole("link", { name: /Read in the guide/ })).toHaveAttribute("href", "/help#take-payment");
});

test("reset demo data clears the chat", async ({ page }) => {
  await signInAs(page, "Grace Eze");
  let chat = await openHalvo(page);
  await ask(chat, "post a handover");
  await expect(chat.getByRole("log")).toContainText("Handovers and shift-swap cards");
  await page.keyboard.press("Escape");
  await page.getByRole("region", { name: "Demo notice" }).getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("button", { name: "Yes, reset" }).click();
  await expect(page.getByText("Demo data reset.")).toBeVisible();
  chat = await openHalvo(page);
  await expect(chat.getByRole("log")).not.toContainText("Handovers and shift-swap cards");
});

test("on a phone Halvo fills the screen without sideways scrolling", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 640, "the full-screen sheet is for phones");
  await startPage(page);
  const chat = await openHalvo(page);
  await ask(chat, "submit a claim to the HMO");
  await expect(chat.getByRole("log")).toContainText("Create and submit a claim");
  const box = (await chat.boundingBox())!;
  const view = page.viewportSize()!;
  expect(Math.round(box.width)).toBe(view.width);
  expect(Math.round(box.height)).toBe(view.height);
  await expectNoSidewaysScroll(page);
});

test("the Halvo button does not cover the role picker's buttons", async ({ page }) => {
  await startPage(page);
  const halvo = (await page.getByRole("button", { name: "Ask Halvo" }).boundingBox())!;
  const view = page.viewportSize()!;
  const people = page.getByRole("main").getByRole("button");
  // Scroll to the very end, where the last people on the list sit closest to the corner
  await people.last().scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelectorAll(".overflow-y-auto").forEach((el) => (el.scrollTop = el.scrollHeight)));
  let checked = 0;
  for (const person of await people.all()) {
    const box = await person.boundingBox();
    if (!box || box.y + box.height < 0 || box.y > view.height) continue; // off screen
    checked += 1;
    const overlaps = box.x < halvo.x + halvo.width && box.x + box.width > halvo.x && box.y < halvo.y + halvo.height && box.y + box.height > halvo.y;
    expect(overlaps, `"${(await person.innerText()).split("\n")[0]}" is under the Ask Halvo button`).toBe(false);
  }
  expect(checked, "at least one role-picker button was on screen and checked").toBeGreaterThan(0);
});

test("on a narrow phone the start page's How to use link does not overlap the Halvo HMS name", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await startPage(page);
  const brand = (await page.getByTestId("start-brand").boundingBox())!;
  const guide = (await page.getByRole("link", { name: "How to use" }).boundingBox())!;
  const overlaps = brand.x < guide.x + guide.width && brand.x + brand.width > guide.x && brand.y < guide.y + guide.height && brand.y + brand.height > guide.y;
  expect(overlaps, `brand ${JSON.stringify(brand)} and link ${JSON.stringify(guide)}`).toBe(false);
  await expectNoSidewaysScroll(page);
});

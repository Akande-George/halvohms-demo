/**
 * End-to-end tests: Playwright drives the real app in Google Chrome, the way
 * a person would, at phone, tablet and desktop sizes.
 *
 * Run with `npm run test:e2e` (it builds the app first), or as the last step
 * of `bash scripts/verify.sh`. Each test gets a fresh browser, so it starts
 * with fresh demo data.
 */
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100); // set E2E_PORT if 3100 is busy

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Use the Chrome already installed on this computer (no browser download)
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  // Serve the production build (run `next build` first; verify.sh does)
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

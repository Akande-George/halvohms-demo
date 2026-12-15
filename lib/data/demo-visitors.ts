/**
 * Who is trying the demo. The start page asks each new visitor for their
 * facility name and email (any provider, Gmail included), then sends it to a Google Sheet so the sales
 * team can follow up. Each later day they come back counts as one more visit.
 *
 * The sheet's web address comes from NEXT_PUBLIC_DEMO_LEADS_URL. If it is not
 * set (for example on your own computer), nothing is sent.
 */
import { z } from "zod";
import { lagosDate, nowIso } from "@/lib/utils/time";
import { readSetting, writeSetting } from "./store";

const VISITOR_KEY = "demo-visitor";
const LAST_VISIT_KEY = "demo-visitor-last-visit";

export const demoVisitorSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email, for example ade.bello@gmail.com")),
  facilityName: z.string().trim().min(2, "Enter at least 2 letters").max(80, "Keep it under 80 characters"),
});

export type DemoVisitor = z.infer<typeof demoVisitorSchema>;

/** The visitor's details, or null if they have not given them in this browser yet. */
export function getDemoVisitor(): DemoVisitor | null {
  return readSetting<DemoVisitor>(VISITOR_KEY);
}

/** Save the visitor's details and send them to the sheet. Throws a ZodError if invalid. */
export function saveDemoVisitor(input: DemoVisitor): DemoVisitor {
  const visitor = demoVisitorSchema.parse(input);
  writeSetting(VISITOR_KEY, visitor);
  // The sign-up is their first visit today, so do not count it twice
  writeSetting(LAST_VISIT_KEY, lagosDate());
  send("signup", visitor);
  return visitor;
}

/** Count a return visit: at most once a day per browser. */
export function trackDemoVisit(): void {
  const visitor = getDemoVisitor();
  if (!visitor) return;
  const today = lagosDate();
  if (readSetting<string>(LAST_VISIT_KEY) === today) return;
  writeSetting(LAST_VISIT_KEY, today);
  send("visit", visitor);
}

function send(event: "signup" | "visit", visitor: DemoVisitor): void {
  const url = process.env.NEXT_PUBLIC_DEMO_LEADS_URL;
  if (!url || typeof window === "undefined") return;
  // Automated test browsers set this flag; keep their made-up sign-ups out of the sheet
  if (navigator.webdriver) return;
  // Google Apps Script does not answer cross-site checks, so send it as plain
  // text with "no-cors". We cannot read the reply, and a failure must never
  // stop someone using the demo, so errors are ignored.
  fetch(url, {
    method: "POST",
    mode: "no-cors",
    keepalive: true,
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ event, at: nowIso(), email: visitor.email, facilityName: visitor.facilityName, page: window.location.href }),
  }).catch(() => {});
}

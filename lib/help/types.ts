/**
 * The shape of the "How to use" guide. The guide is data, not screen code,
 * so a topic can be fixed without touching the page.
 */
import type { Action, Resource } from "@/lib/permissions";

/** The headings the guide is grouped under, in the order they are shown. */
export const HELP_AREAS = [
  "Getting started",
  "Patient care",
  "Diagnostics",
  "Pharmacy",
  "Inpatient and theatre",
  "Maternity",
  "Billing and insurance",
  "Stores",
  "Staff and rota",
  "Communication",
  "Administration and privacy",
] as const;

export type HelpArea = (typeof HELP_AREAS)[number];

/**
 * What a topic needs before a role can see it.
 * "open" means every signed-in role (the demo tools, the guided journey).
 */
export type HelpResource = Resource | "open";

export interface HelpTopic {
  /** Stable id. The topic opens when the address ends in /help#id */
  id: string;
  title: string;
  area: HelpArea;
  /** The menu item or module the topic belongs to, for example "Pharmacy" */
  module: string;
  resource: HelpResource;
  /** What the role must be able to do with the resource. Leave out for plain "view". */
  action?: Action;
  /** Demo people to sign in as, as "Name (role)", using the role picker names */
  tryAs: string[];
  /** One line saying what the feature is for */
  summary: string;
  /** Numbered steps, each naming a real button, tab or label */
  steps: string[];
  /** Rules and warnings the system enforces */
  goodToKnow: string[];
  /** Extra search words people may type that the text does not use, for example "MPI" or "duplicate" (used by Halvo) */
  keywords?: string[];
  /** The page to open. Must be a real route. */
  href: string;
}

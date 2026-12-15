/**
 * The whole "How to use" guide, in one list. Each area lives in its own small file.
 * To add a topic, add it to the right file: the page picks it up on its own.
 */
import { ADMINISTRATION } from "./topics-admin";
import { BILLING_INSURANCE } from "./topics-billing";
import { COMMUNICATION } from "./topics-communication";
import { DIAGNOSTICS_PHARMACY } from "./topics-diagnostics-pharmacy";
import { GETTING_STARTED } from "./topics-getting-started";
import { INPATIENT_THEATRE } from "./topics-inpatient";
import { PATIENT_CARE } from "./topics-patient-care";
import { STORES_STAFF } from "./topics-stores-staff";
import type { HelpTopic } from "./types";

export const HELP_TOPICS: HelpTopic[] = [
  ...GETTING_STARTED,
  ...PATIENT_CARE,
  ...DIAGNOSTICS_PHARMACY,
  ...INPATIENT_THEATRE,
  ...BILLING_INSURANCE,
  ...STORES_STAFF,
  ...COMMUNICATION,
  ...ADMINISTRATION,
];

export { HELP_AREAS } from "./types";
export type { HelpArea, HelpTopic } from "./types";

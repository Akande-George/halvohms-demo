/**
 * zod rules for certifying a death and for the mortuary (admission and
 * release). The data layer checks input with these; the forms reuse them.
 */
import { z } from "zod";
import { allDiagnosisCodes } from "./diagnosis-codes";
import { phoneSchema } from "./schemas";
import { richText } from "./rich-text-schema";

const knownCode = z.string().refine((c) => allDiagnosisCodes().some((i) => i.code === c), "Choose a cause from the ICD-10 list");
const cause = z.object({ code: knownCode, interval: z.string().trim().max(30).optional() });

/** The doctor's certificate: when, where, the chain of causes and how it came about. */
export const deathSchema = z.object({
  patientId: z.string().min(1),
  encounterId: z.string().optional(),
  diedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date of death"),
  diedTime: z.string().regex(/^\d{2}:\d{2}$/, "Enter the time of death"),
  place: z.enum(["ward", "emergency", "theatre", "brought-in-dead", "other"], { message: "Choose where the death happened" }),
  /** Part I: immediate cause first, underlying cause last (1 to 4) */
  causeChain: z.array(cause).min(1, "Give at least the immediate cause of death").max(4),
  /** Part II: other conditions that contributed (up to 4) */
  contributing: z.array(cause).max(4).default([]),
  manner: z.enum(["natural", "accident", "assault", "self-harm", "undetermined"], { message: "Choose how the death came about" }),
  // Rich text from the editor: the limit counts visible characters only
  notes: richText({ max: 600 }).optional(),
});
export type DeathInput = z.input<typeof deathSchema>;

/** Receiving a body into the mortuary. */
export const mortuaryAdmitSchema = z.object({
  space: z.string().min(1, "Choose a space in the cold room"),
  property: richText({ min: 3, minMessage: "List the property received, or write \"None\"", max: 400 }),
});

/** Releasing a body to the family: who collected it and their identity document. */
export const releaseSchema = z.object({
  collectorName: z.string().trim().min(3, "Enter the full name of the person collecting").max(80),
  relationship: z.string().trim().min(3, "Enter their relationship to the deceased").max(40),
  phone: phoneSchema,
  idType: z.enum(["nin", "drivers-licence", "voters-card", "passport"], { message: "Choose the ID shown" }),
  idNumber: z.string().trim().min(5, "Enter the ID number").max(30),
  undertaker: z.string().trim().max(80).optional(),
  /** The family must sign that they received the body and property */
  familySigned: z.literal(true, { message: "The family must sign for the body and property" }),
});
export type ReleaseInput = z.input<typeof releaseSchema>;

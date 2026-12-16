/**
 * zod rules for the ward round review form. The data layer checks input
 * with these, and the form reuses them for field errors.
 */
import { z } from "zod";
import { richText } from "./rich-text-schema";

export const ROUND_JOB_OWNERS = ["doctor", "nurse", "pharmacist", "lab", "physiotherapy", "dietitian", "social-work"] as const;
export const ESCALATION_PLANS = ["full", "ward-based", "dnacpr"] as const;
export const ROUND_DECISIONS = ["continue", "step-up", "discharge-soon", "discharge-today"] as const;

/** The safety checklist, in the order the round goes through it */
export const CHECKLIST_ITEMS = [
  ["vte", "Clot prevention (VTE) assessed"],
  ["antibiotics", "Antibiotics reviewed (still needed, right drug, stop date)"],
  ["lines", "Drips, catheters and lines still needed"],
  ["fluids", "Fluid balance and intake checked"],
  ["nutrition", "Eating and drinking, diet ordered"],
  ["pain", "Pain controlled"],
  ["mobility", "Mobility and falls risk"],
  ["pressureAreas", "Pressure areas checked"],
] as const;

// Rich text from the editor: limits count only the characters people can see
const optionalText = (max: number) => richText({ max, maxMessage: `Keep it under ${max} characters` }).default("");

export const roundJobSchema = z.object({
  text: z.string().trim().min(3, "Describe the job").max(160, "Keep the job short"),
  owner: z.enum(ROUND_JOB_OWNERS),
  urgent: z.boolean().default(false),
});

export const wardRoundReviewSchema = z
  .object({
    progress: optionalText(1000),
    examination: optionalText(1000),
    impression: richText({ min: 3, minMessage: "Write the impression", max: 600 }),
    plan: richText({ min: 3, minMessage: "Write the plan", max: 1000 }),
    checklist: z.object({
      vte: z.boolean(),
      antibiotics: z.boolean(),
      lines: z.boolean(),
      fluids: z.boolean(),
      nutrition: z.boolean(),
      pain: z.boolean(),
      mobility: z.boolean(),
      pressureAreas: z.boolean(),
    }),
    escalation: z.enum(ESCALATION_PLANS, { error: "Choose the escalation plan" }),
    decision: z.enum(ROUND_DECISIONS, { error: "Choose today's decision" }),
    expectedDischarge: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date").optional().or(z.literal("").transform(() => undefined)),
    teamIds: z.array(z.string()).default([]),
    jobs: z.array(roundJobSchema).max(12, "Twelve jobs at most per patient").default([]),
  })
  .refine((v) => v.decision !== "discharge-soon" || !!v.expectedDischarge, { message: "Give the expected discharge date", path: ["expectedDischarge"] });

export type WardRoundReviewInput = z.input<typeof wardRoundReviewSchema>;
export type RoundJobInput = z.input<typeof roundJobSchema>;

/** Form rules for staff messages and shift handover notes. */
import { z } from "zod";

export const messageSchema = z.object({
  text: z.string().trim().min(1, "Type a message").max(1000, "Keep it under 1000 characters"),
});
export type MessageInput = z.input<typeof messageSchema>;

const sbarPart = (label: string) => z.string().trim().min(3, `Say a little about the ${label}`).max(600, "Keep it under 600 characters");

/** SBAR: situation, background, assessment, recommendation. */
export const shiftHandoverSchema = z.object({
  situation: sbarPart("situation"),
  background: sbarPart("background"),
  assessment: sbarPart("assessment"),
  recommendation: sbarPart("recommendation"),
  // An unselected dropdown sends "": treat it as no patient
  patientId: z.string().optional().transform((v) => v || undefined),
});
export type HandoverInput = z.infer<typeof shiftHandoverSchema>;

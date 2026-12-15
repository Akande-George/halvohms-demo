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

const audienceSchema = z.union([
  z.object({ scope: z.literal("group") }),
  z.object({ scope: z.literal("facility"), facilityId: z.string().min(1) }),
  z.object({ scope: z.literal("department"), facilityId: z.string().min(1), departmentId: z.string().min(1) }),
]);

/** A notice sent to a group, a facility or a department. */
export const announcementSchema = z.object({
  title: z.string().trim().min(3, "Give the notice a title").max(120, "Keep the title under 120 characters"),
  text: z.string().trim().min(3, "Write the notice").max(2000, "Keep it under 2000 characters"),
  audience: audienceSchema,
  urgent: z.boolean(),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;

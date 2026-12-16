/**
 * zod rules for the ambulance service: logging a call, the crew's vital
 * signs and care notes, and the handover. The data layer checks input with
 * these, and the forms reuse them for field errors.
 */
import { z } from "zod";
import { phoneSchema } from "./schemas";
import { richText } from "./rich-text-schema";

const text = (label: string, max = 300) => z.string().trim().min(1, `${label} is required`).max(max);
/** Form inputs arrive as text; empty means "not measured" */
const optionalNumber = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number({ message: `${label} must be a number` }).min(min, `${label} looks too low`).max(max, `${label} looks too high`).optional(),
  );

/** A new emergency call. */
export const ambulanceCallSchema = z.object({
  source: z.enum(["112", "hospital-line", "police", "other"], { message: "Choose how the call came in" }),
  callerName: text("Caller's name", 80),
  callerPhone: phoneSchema,
  address: text("Address", 200),
  landmark: z.string().trim().max(120).optional(),
  // From the rich text editor: only visible characters count
  complaint: richText({ min: 8, minMessage: "Describe what happened (at least 8 characters)", max: 400 }),
  priority: z.enum(["red", "amber", "green"], { message: "Choose how urgent it is" }),
  casualtyName: z.string().trim().max(80).optional(),
  casualtyGender: z.enum(["male", "female", "unknown"]).default("unknown"),
  casualtyAge: optionalNumber(0, 120, "Age"),
  patientId: z.string().optional(),
});
export type AmbulanceCallInput = z.input<typeof ambulanceCallSchema>;

/** Vital signs taken by the crew. At least one is needed. */
export const crewVitalsSchema = z
  .object({
    systolic: optionalNumber(40, 260, "Systolic pressure"),
    diastolic: optionalNumber(20, 160, "Diastolic pressure"),
    heartRate: optionalNumber(20, 250, "Pulse"),
    respiratoryRate: optionalNumber(4, 80, "Respiration"),
    temperature: optionalNumber(30, 44, "Temperature"),
    spo2: optionalNumber(40, 100, "Oxygen saturation"),
    gcs: optionalNumber(3, 15, "Glasgow coma scale"),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Enter at least one vital sign");
export type CrewVitalsInput = z.input<typeof crewVitalsSchema>;

/** A care note: first aid or a procedure, or a medicine given (paramedics only). */
export const careNoteSchema = z.object({
  kind: z.enum(["treatment", "medicine"]),
  text: text("What was done", 300).refine((v) => v.length >= 4, "Write what was done"),
});

/** Handing the patient over to the emergency department. */
export const handoverSchema = z.object({
  /** An existing patient, or leave empty to register them from what the crew know */
  patientId: z.string().optional(),
  summary: richText({ min: 15, minMessage: "Give a short handover (at least 15 characters)", max: 1000 }),
});

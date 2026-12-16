/**
 * zod schemas for everything users type into forms. The data layer checks
 * input with these before saving, and the forms (next phases) reuse them to
 * show field errors, so the rules live in one place.
 */
import { z } from "zod";
import { RESOURCES } from "@/lib/permissions";
import { richText } from "./rich-text-schema";
import { oneLineUnlessRich, richTextLength } from "@/lib/utils/rich-text";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");
const isoDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Not a valid date and time");
const requiredText = (label: string, max = 200) => z.string().trim().min(1, `${label} is required`).max(max);

/**
 * Nigerian phone numbers: accepts "0803 123 4567", "+234 803 123 4567" or
 * "2348031234567" and stores them as "+2348031234567".
 */
export function normaliseNigerianPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  let local: string | null = null;
  if (/^0[789][01]\d{8}$/.test(digits)) local = digits.slice(1);
  else if (/^\+?234[789][01]\d{8}$/.test(digits)) local = digits.replace(/^\+?234/, "");
  return local ? `+234${local}` : null;
}

export const phoneSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const phone = normaliseNigerianPhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Enter a Nigerian mobile number, e.g. 0803 123 4567" });
      return z.NEVER;
    }
    return phone;
  });

export const registerPatientSchema = z.object({
  given: requiredText("First name", 60),
  middle: z.string().trim().max(60).optional(),
  family: requiredText("Surname", 60),
  gender: z.enum(["male", "female", "other", "unknown"]),
  birthDate: isoDate.refine((v) => v <= new Date().toISOString().slice(0, 10), "Date of birth cannot be in the future"),
  phone: phoneSchema,
  email: z.union([z.email("Enter a valid email address"), z.literal("")]).optional(),
  nin: z.union([z.string().regex(/^\d{11}$/, "NIN has 11 digits"), z.literal("")]).optional(),
  addressLine: requiredText("Address", 200),
  city: requiredText("Town or city", 60),
  lga: z.string().trim().max(60).optional(),
  state: requiredText("State", 40),
  maritalStatus: z.enum(["single", "married", "divorced", "widowed", "unknown"]).default("unknown"),
  occupation: z.string().trim().max(60).optional(),
  bloodGroup: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).optional(),
  genotype: z.enum(["AA", "AS", "AC", "SS", "SC"]).optional(),
  nextOfKinName: z.string().trim().max(120).optional(),
  nextOfKinRelationship: z.string().trim().max(40).optional(),
  nextOfKinPhone: z.union([phoneSchema, z.literal("")]).optional(),
  /** Consent to treatment is required to register (NDPA lawful basis) */
  consentTreatment: z.literal(true, { message: "The patient must consent to treatment to be registered" }),
  consentShareWithHmo: z.boolean().default(false),
  consentShareAcrossFacilities: z.boolean().default(true),
  consentSmsReminders: z.boolean().default(false),
  consentMethod: z.enum(["written", "verbal", "digital"]).default("written"),
  /** Set when the user saw the duplicate warning and chose to register anyway */
  duplicateOverrideReason: richText({ max: 300 }).optional(),
});
export type RegisterPatientInput = z.input<typeof registerPatientSchema>;

export const vitalsSchema = z
  .object({
    systolic: z.number().min(50).max(260).optional(),
    diastolic: z.number().min(30).max(160).optional(),
    heartRate: z.number().min(20).max(250).optional(),
    respiratoryRate: z.number().min(4).max(80).optional(),
    temperature: z.number().min(30).max(44).optional(),
    spo2: z.number().min(50).max(100).optional(),
    weight: z.number().min(0.5).max(350).optional(),
    height: z.number().min(30).max(250).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Enter at least one vital sign");
export type VitalsInput = z.input<typeof vitalsSchema>;

// Each SOAP part comes from the rich text editor: only visible characters count
export const soapSchema = z.object({
  subjective: richText({ max: 4000 }),
  objective: richText({ max: 4000 }),
  assessment: richText({ max: 4000 }),
  plan: richText({ max: 4000 }),
});

export const prescriptionSchema = z.object({
  drugId: requiredText("Drug"),
  dose: requiredText("Dose", 60),
  frequency: requiredText("Frequency", 60),
  durationDays: z.number().int().min(1).max(365),
  quantity: z.number().int().min(1).max(10_000),
  instructions: richText({ max: 300 }).optional(),
  overrides: z.array(z.object({ warning: z.string(), reason: requiredText("Override reason", 300) })).optional(),
  /** Injections given at the clinic on a schedule: how many, how often, from when */
  injectionCourse: z
    .object({
      doses: z.number({ message: "Enter how many injections" }).int().min(1, "At least 1 injection").max(52, "At most 52 injections"),
      everyDays: z.number({ message: "Enter how often" }).int().min(1, "At least every day").max(180, "At most every 180 days"),
      firstDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date of the first injection"),
    })
    .optional(),
});
/** A diagnosis missing from the list: its name and ICD-10 code (a letter, two digits, then an optional part after a dot). */
export const diagnosisCodeSchema = z.object({
  display: z.string().trim().min(3, "Enter the name of the diagnosis").max(120),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]\d{2}(\.[0-9A-Z]{1,4})?$/, "Enter the ICD-10 code, for example D24 or N60.2"),
});
export type DiagnosisCodeInput = z.input<typeof diagnosisCodeSchema>;

export type PrescriptionInput = z.input<typeof prescriptionSchema>;

export const bookAppointmentSchema = z.object({
  patientId: requiredText("Patient"),
  /** Optional: front desk books to a department; a nurse or doctor assigns the doctor later. */
  practitionerId: z.string().trim().optional(),
  departmentId: requiredText("Department"),
  start: isoDateTime,
  minutes: z.number().int().min(5).max(240).default(15),
  reason: requiredText("Reason", 200),
});
export type BookAppointmentInput = z.input<typeof bookAppointmentSchema>;

/**
 * A payment at the till. HMOs and NHIA pay through claims, not here.
 * POS and bank transfers need the terminal or transfer reference so they can be reconciled.
 */
export const paymentSchema = z
  .object({
    amountKobo: z.number().int("Whole kobo only").positive("Amount must be more than zero"),
    method: z.enum(["cash", "pos", "bank-transfer"], { message: "Choose how the patient paid" }),
    reference: z.string().trim().max(60).optional(),
  })
  .refine((p) => p.method === "cash" || (p.reference ?? "").length >= 4, { path: ["reference"], message: "Enter the POS or transfer reference" });

/** Cashier adds a price-list item to a bill (e.g. a medical report or a card replacement). */
export const invoiceItemSchema = z.object({
  priceItemId: z.string().min(1, "Choose an item from the price list"),
  quantity: z.coerce.number().int("Whole numbers only").min(1, "At least 1").max(100),
});

export const voidReasonSchema = z.object({
  reason: richText({ min: 5, minMessage: "Give the reason for voiding this bill", max: 300 }),
});
export type PaymentInput = z.input<typeof paymentSchema>;

// ─── Insurance (phase 10) ───────────────────────────────────────────────

/**
 * Pre-authorisation messages are stored one per line, each labelled by the
 * system ("Hospital:" or "HMO:"). Line breaks are turned into spaces so no
 * one can start a fake line that looks like it came from the other side.
 */
const oneLine = (text: string) => text.replace(/[\r\n\u2028\u2029]+/g, " ").replace(/\s{2,}/g, " ").trim();
/**
 * Same idea for pre-authorisation messages typed in the rich text editor: formatted
 * text keeps its tags, but any line breaks between tags are removed so it stays one line.
 */
const threadLine = (text: string) => oneLineUnlessRich(text).replace(/[\r\n\u2028\u2029]+/g, " ");

/** Hospital asks the HMO to approve services before giving them. */
export const preAuthRequestSchema = z.object({
  patientId: z.string().min(1, "Choose the patient"),
  priceItemIds: z.array(z.string()).min(1, "Add at least one service"),
  diagnosisCodes: z.array(z.string()).min(1, "Add the diagnosis the HMO should see"),
  note: richText({ max: 500 }).transform(threadLine).optional(),
});
export type PreAuthRequestInput = z.input<typeof preAuthRequestSchema>;

/** A note is needed for anything except a plain approval, so the other side knows what to do next. */
export const preAuthDecisionSchema = z
  .object({
    decision: z.enum(["approved", "queried", "denied"], { message: "Choose a decision" }),
    note: richText({ max: 500 }).transform(threadLine).optional(),
  })
  .refine((d) => d.decision === "approved" || richTextLength(d.note) >= 5, { path: ["note"], message: "Say what the hospital needs to do or why it is denied" });

export const replySchema = z.object({
  reply: richText({ min: 5, minMessage: "Write your answer to the HMO's question", max: 500 }).transform(threadLine),
});

/** HMO review of a claim. A part approval needs the amount (typed in naira). */
export const claimReviewSchema = z
  .object({
    outcome: z.enum(["approved", "partly-approved", "queried", "rejected"], { message: "Choose a decision" }),
    note: richText({ max: 500 }).optional(),
    approvedNaira: z.coerce.number().optional(),
  })
  .refine((r) => r.outcome === "approved" || richTextLength(r.note) >= 5, { path: ["note"], message: "Explain the decision so the hospital can respond" })
  .refine((r) => r.outcome !== "partly-approved" || (r.approvedNaira ?? 0) > 0, { path: ["approvedNaira"], message: "Enter the amount you approve" });
export type ClaimReviewInput = z.input<typeof claimReviewSchema>;

export const claimPaidSchema = z.object({
  reference: z.string().trim().min(4, "Enter the payment reference from the bank statement").max(60),
});

// ─── Inventory and procurement (phase 11) ───────────────────────────────

const stockLine = z.object({
  itemType: z.enum(["drug", "item"]),
  itemId: z.string().min(1),
  quantity: z.coerce.number({ message: "Enter a number" }).int("Whole numbers only").min(1, "Enter a quantity of 1 or more").max(100_000, "That is too many"),
});
/** No item twice on the same request. */
const uniqueLines = <T extends { itemId: string }>(lines: T[]) => new Set(lines.map((l) => l.itemId)).size === lines.length;

/** A department asks the store for items. */
export const requisitionSchema = z.object({
  departmentId: z.string().min(1, "Choose the department"),
  lines: z.array(stockLine).min(1, "Add at least one item").refine(uniqueLines, "Each item can only appear once"),
  note: richText({ max: 300 }).optional(),
});
export type RequisitionInput = z.input<typeof requisitionSchema>;

/** Buying from a supplier. Unit cost is typed in naira. */
export const purchaseOrderSchema = z.object({
  supplier: z.string().trim().min(3, "Enter the supplier").max(120),
  lines: z
    .array(stockLine.extend({ unitCostNaira: z.coerce.number().positive("Enter the unit cost").max(10_000_000) }))
    .min(1, "Add at least one item")
    .refine(uniqueLines, "Each item can only appear once"),
});
export type PurchaseOrderInput = z.input<typeof purchaseOrderSchema>;

/** One line of a goods received note: what arrived today against a purchase order line. */
export const deliveryLineSchema = z.object({
  lineIndex: z.number().int().min(0),
  quantity: z.coerce.number().int("Whole numbers only").min(0),
  batchNumber: z.string().trim().max(40).optional(),
  expiryDate: isoDate.optional(),
});
export type DeliveryLineInput = z.input<typeof deliveryLineSchema>;

/** Ask another facility to send stock. */
export const transferRequestSchema = z.object({
  fromFacilityId: z.string().min(1, "Choose the facility to send it"),
  lines: z.array(stockLine).min(1, "Add at least one item").refine(uniqueLines, "Each item can only appear once"),
  note: richText({ max: 300 }).optional(),
});
export type TransferRequestInput = z.input<typeof transferRequestSchema>;

/** Rejections, cancellations and stock corrections always say why. */
export const stockReasonSchema = z.object({
  // Typed in the shared ReasonDialog's rich text editor: only visible characters count
  reason: richText({ min: 5, minMessage: "Give a reason (at least 5 characters)", max: 300 }),
});

export const stockCountSchema = z.object({
  quantity: z.coerce.number().int("Whole numbers only").min(0, "Cannot be negative").max(1_000_000),
  reason: richText({ min: 5, minMessage: "Say why the count changed", max: 300 }),
});

export const createFacilitySchema = z.object({
  name: requiredText("Facility name", 120),
  code: z.string().trim().regex(/^[A-Z0-9-]{3,12}$/, "Use 3 to 12 capital letters, numbers or dashes"),
  nhfrId: z.string().trim().max(30).optional().default(""),
  type: z.enum(["main-hospital", "sub-hospital", "clinic", "laboratory", "diagnostic-centre"]),
  level: z.enum(["primary", "secondary", "tertiary"]),
  parentFacilityId: z.string().nullable(),
  addressLine: requiredText("Address", 200),
  city: requiredText("Town or city", 60),
  lga: z.string().trim().max(60).optional(),
  state: requiredText("State", 40),
  phone: phoneSchema,
  /** Department codes to create straight away, e.g. ["gopd", "pharm"] */
  departments: z.array(z.object({ code: z.string(), name: z.string(), kind: z.enum(["clinical", "diagnostic", "support", "administrative"]) })).default([]),
});
export type CreateFacilityInput = z.input<typeof createFacilitySchema>;

/** Editing a facility's details. */
export const facilityDetailsSchema = z.object({
  name: requiredText("Facility name", 120),
  nhfrId: z.string().trim().max(30),
  phone: phoneSchema,
});
export type FacilityDetailsInput = z.input<typeof facilityDetailsSchema>;

export const createWardSchema = z.object({
  facilityId: requiredText("Facility"),
  departmentId: requiredText("Department"),
  name: requiredText("Ward name", 80),
  type: z.enum(["general", "maternity", "paediatric", "surgical", "icu", "private"]),
  gender: z.enum(["male", "female", "mixed"]),
  dailyRateKobo: z.number().int().min(0),
  rooms: z.number().int().min(1).max(20),
  bedsPerRoom: z.number().int().min(1).max(12),
});
export type CreateWardInput = z.input<typeof createWardSchema>;

export const leaveRequestSchema = z
  .object({
    leaveType: z.enum(["annual", "sick", "maternity", "study", "compassionate"]),
    startDate: isoDate,
    endDate: isoDate,
    reason: richText({ min: 1, minMessage: "Reason is required", max: 300 }),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "End date must be on or after the start date", path: ["endDate"] });
export type LeaveRequestInput = z.input<typeof leaveRequestSchema>;

/** Rejecting leave always says why; approving needs nothing. */
export const leaveDecisionSchema = z
  .object({ approve: z.boolean(), note: richText({ max: 300 }).optional() })
  .refine((v) => v.approve || richTextLength(v.note) >= 5, { message: "Say why the leave is rejected (at least 5 characters)", path: ["note"] });
export type LeaveDecisionInput = z.input<typeof leaveDecisionSchema>;

/** HR edits a staff record. */
export const staffProfileSchema = z.object({
  title: requiredText("Job title", 120),
  phone: phoneSchema,
  email: z.email("Enter a valid email address"),
  departmentId: z.string().optional(),
  twoFactorEnabled: z.boolean(),
});
export type StaffProfileInput = z.input<typeof staffProfileSchema>;

/** A renewed practising licence from the regulator (MDCN, NMCN, PCN, MLSCN, RRBN). */
export const licenceRenewalSchema = z
  .object({
    number: z.string().trim().min(4, "Enter the licence number").max(40),
    issuedDate: isoDate,
    expiryDate: isoDate,
  })
  .refine((v) => v.expiryDate > v.issuedDate, { message: "Expiry must be after the issue date", path: ["expiryDate"] });
export type LicenceRenewalInput = z.input<typeof licenceRenewalSchema>;

/** Suspend, mark as exited, or bring back a staff member. Always with a reason. */
export const employmentStatusSchema = z.object({
  status: z.enum(["active", "suspended", "exited"]),
  reason: richText({ min: 5, minMessage: "Give a reason (at least 5 characters)", max: 300 }),
});
export type EmploymentStatusInput = z.input<typeof employmentStatusSchema>;

/** HR corrects one day's attendance, e.g. a forgotten clock-in. */
export const attendanceCorrectionSchema = z.object({
  status: z.enum(["present", "late", "absent"]),
  note: richText({ min: 5, minMessage: "Say why the record is corrected (at least 5 characters)", max: 300 }),
});
export type AttendanceCorrectionInput = z.input<typeof attendanceCorrectionSchema>;

/** Lab result entry. The data layer also checks the value against the test (number or one of its options). */
export const labResultSchema = z.object({
  value: z.string().trim().min(1, "Enter the result"),
  comment: richText({ max: 500, maxMessage: "Keep the comment under 500 characters" }).optional(),
});
export type LabResultInput = z.input<typeof labResultSchema>;

export const sampleRejectionSchema = z.object({
  reason: requiredText("Reason", 200),
});

/** Critical values: the call to the clinician must be recorded before sign-off. */
export const criticalCallSchema = z.object({
  calledTo: z.string().trim().min(3, "Who did you speak to?"),
  note: richText({ min: 5, minMessage: "Say what was agreed, e.g. value read back and confirmed" }),
});
export type CriticalCallInput = z.input<typeof criticalCallSchema>;

/** Dispensing: how many, and the counselling confirmation. The maximum is checked against what is left. */
export const dispenseSchema = z.object({
  quantity: z.coerce.number({ message: "Enter a number" }).int("Whole units only").min(1, "At least 1"),
  counselled: z.literal(true, { message: "Confirm you counselled the patient" }),
});

/** A pharmacist's question to the prescriber, or the prescriber's answer. */
export const pharmacyQuerySchema = z.object({
  text: richText({ min: 5, minMessage: "Write at least a short sentence", max: 500 }),
});

/** Admission: who, where and why. */
export const admissionSchema = z.object({
  patientId: z.string().min(1, "Choose the patient"),
  bedId: z.string().min(1, "Choose a bed"),
  // Rich text: lengths count only the words people can see, not the formatting tags
  reason: richText({ min: 3, minMessage: "Give the reason for admission", max: 300 }),
});

export const nursingNoteSchema = z.object({
  shift: z.enum(["morning", "afternoon", "night"], { message: "Choose the shift" }),
  text: richText({ min: 5, minMessage: "Write the note", max: 2000 }),
});

export const dischargeSchema = z.object({
  summary: richText({ min: 20, minMessage: "Write the discharge summary: diagnosis, treatment and follow-up" }),
  disposition: z.enum(["home", "referred", "against-advice", "died"]),
});

/** Drug chart schedule for one prescription. */
export const scheduleSchema = z.object({
  firstDoseAt: z.string().min(1, "Choose when the first dose is due"),
  everyHours: z.coerce.number().positive("Hours must be more than 0").max(72),
  count: z.coerce.number().int("Whole doses only").min(1).max(60, "At most 60 doses at a time"),
});

export const breakGlassSchema = z.object({
  reason: richText({ min: 10, minMessage: "Give a clear reason (at least 10 characters)", max: 500 }),
});

/** Used by role management screens to validate custom permission edits later. */
export const resourceSchema = z.enum(RESOURCES);

// ─── Roster and on-call (phase 13) ──────────────────────────────────────

/** Optional "save anyway" reason; when given it must say something. */
const overrideReason = richText({ max: 300 })
  .optional()
  .transform((v) => (v ? oneLineUnlessRich(v) : undefined))
  .refine((v) => !v || richTextLength(v) >= 5, { message: "Give a reason (at least 5 characters)" });

export const shiftSchema = z.object({
  practitionerId: z.string().min(1, "Choose a staff member"),
  departmentId: z.string().min(1, "Choose a department"),
  date: isoDate,
  shiftType: z.enum(["morning", "afternoon", "night"], { message: "Choose a shift" }),
  overrideReason,
});
export type ShiftInput = z.input<typeof shiftSchema>;

export const swapRequestSchema = z.object({
  shiftId: z.string().min(1, "Choose one of your shifts"),
  toPractitionerId: z.string().min(1, "Choose a colleague"),
  reason: richText({ min: 5, minMessage: "Give a reason (at least 5 characters)", max: 300 }).transform(oneLineUnlessRich),
});
export type SwapRequestInput = z.input<typeof swapRequestSchema>;

/** The roster manager's decision. Rejecting always says why. */
export const swapDecisionSchema = z
  .object({ approve: z.boolean(), note: richText({ max: 300 }).optional().transform((v) => (v ? oneLineUnlessRich(v) : undefined)) })
  .refine((v) => v.approve || richTextLength(v.note) >= 5, { message: "Say why the swap is rejected (at least 5 characters)", path: ["note"] });
export type SwapDecisionInput = z.input<typeof swapDecisionSchema>;

export const onCallSchema = z.object({
  practitionerId: z.string().min(1, "Choose who is on call"),
  date: isoDate,
  cover: z.enum(["night", "24h"]),
  specialty: z.string().trim().max(80).transform(oneLine).pipe(z.string().min(3, "Say what they cover, e.g. Obstetrics")),
  overrideReason,
});
export type OnCallInput = z.input<typeof onCallSchema>;

/** Group or facility admin changes what a staff member can do. A reason is always kept. */
export const userAccessSchema = z.object({
  role: z.enum(["group-super-admin", "facility-admin", "administrator", "doctor", "specialist", "nurse", "pharmacist", "lab-scientist", "radiographer", "front-desk", "cashier", "hr-officer", "store-officer", "theatre-coordinator", "catering-officer", "quality-officer", "dispatcher", "paramedic", "emt", "ambulance-driver", "mortuary-attendant", "cleaner", "porter"]),
  facilityIds: z.array(z.string()).min(1, "Choose at least one facility"),
  accessLevel: z.enum(["staff", "senior", "head"]).default("staff"),
  twoFactorEnabled: z.boolean(),
  reason: richText({ min: 5, minMessage: "Say why access is changing (at least 5 characters)", max: 300 }).transform(oneLineUnlessRich),
});
export type UserAccessInput = z.input<typeof userAccessSchema>;

/** Blank optional text boxes arrive as "", so treat them as not filled in. */
const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

/** Add a new staff member and give them a role. The data layer checks who may give which role. */
export const newStaffSchema = z.object({
  prefix: z.preprocess(blankToUndefined, z.string().trim().max(12).optional()),
  given: requiredText("First name", 60),
  family: requiredText("Surname", 60),
  gender: z.enum(["female", "male"], { error: "Choose female or male" }),
  phone: phoneSchema,
  email: z.email("Enter a valid email address"),
  role: userAccessSchema.shape.role,
  title: requiredText("Job title", 120),
  facilityIds: z.array(z.string()).min(1, "Choose at least one facility"),
  departmentId: z.preprocess(blankToUndefined, z.string().optional()),
  hireDate: isoDate,
  licenceNumber: z.preprocess(blankToUndefined, z.string().trim().min(4, "Enter the full licence number").max(40).optional()),
  licenceExpiry: z.preprocess(blankToUndefined, isoDate.optional()),
  accessLevel: z.enum(["staff", "senior", "head"]).default("staff"),
  twoFactorEnabled: z.boolean(),
});
export type NewStaffInput = z.input<typeof newStaffSchema>;

/** A radiology report: what was seen, and what it means. */
export const imagingReportSchema = z.object({
  // Both come from the rich text editor: only visible characters count
  findings: richText({ min: 1, minMessage: "Findings is required", max: 2000 }).refine((v) => richTextLength(v) >= 10, "Describe what you saw (at least 10 characters)"),
  impression: richText({ min: 1, minMessage: "Impression is required", max: 500 }),
});
export type ImagingReportInput = z.input<typeof imagingReportSchema>;

/** Moving an operation to a new time. */
export const postponeSchema = z.object({
  date: isoDate,
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time"),
  reason: requiredText("Reason", 300).refine((v) => v.length >= 5, "Say why (at least 5 characters)"),
});

/** Logging a quality case: an incident, complaint, compliment or suggestion. */
export const qualityCaseSchema = z
  .object({
    kind: z.enum(["incident", "complaint", "compliment", "suggestion"], { message: "Choose what kind of case this is" }),
    title: requiredText("Title", 120),
    // From the rich text editor: only visible characters count
    description: richText({ min: 15, minMessage: "Describe what happened (at least 15 characters)", max: 2000 }),
    severity: z.enum(["low", "moderate", "severe"]).optional(),
    source: z.enum(["patient", "relative", "staff", "audit"], { message: "Choose who raised it" }),
    patientId: z.string().optional(),
    departmentId: z.string().optional(),
  })
  // Incidents and complaints need a severity so serious ones are seen first
  .refine((v) => (v.kind === "incident" || v.kind === "complaint" ? !!v.severity : true), { message: "Choose how serious it is", path: ["severity"] });
export type QualityCaseInput = z.input<typeof qualityCaseSchema>;

/** Booking an operation: patient, procedure, theatre, time and team. */
export const theatreBookingSchema = z
  .object({
    patientId: requiredText("Patient"),
    departmentId: requiredText("Department"),
    procedureId: requiredText("Procedure"),
    theatreName: requiredText("Theatre"),
    date: isoDate,
    time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time"),
    /** Any number of people; several can share a role (e.g. two assistants, residents and interns) */
    team: z.array(
      z.object({
        role: z.enum(["surgeon", "assistant", "resident", "intern", "anaesthetist", "scrub-nurse", "circulating-nurse"]),
        practitionerId: requiredText("Team member"),
      }),
    ),
  })
  .refine((v) => v.team.some((t) => t.role === "surgeon" && t.practitionerId), { message: "Add a surgeon to the team", path: ["team"] })
  .refine((v) => v.team.some((t) => t.role === "scrub-nurse" && t.practitionerId), { message: "Add a scrub nurse to the team", path: ["team"] })
  .refine((v) => v.team.every((t) => t.practitionerId), { message: "Choose a person on every team row, or remove the empty row", path: ["team"] })
  .refine((v) => new Set(v.team.map((t) => t.practitionerId)).size === v.team.length, { message: "One person cannot fill two places on the team", path: ["team"] });
export type TheatreBookingInput = z.input<typeof theatreBookingSchema>;

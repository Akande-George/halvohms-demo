/**
 * zod rules for the maternity forms: booking a pregnancy, an antenatal
 * visit, a partograph check in labour and the delivery. The data layer
 * checks input with these, and the forms reuse them for field errors.
 */
import { z } from "zod";
import { richText } from "./rich-text-schema";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date");
/** Number inputs arrive as strings from forms; blank means "not measured" */
const optionalNumber = (min: number, max: number, label: string) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : Number(v)), z.number({ error: `${label} must be a number` }).min(min, `${label} looks too low`).max(max, `${label} looks too high`).optional());
// "Enter weight" reads better than "Enter Weight", but names and abbreviations keep their capitals
const KEEP_CAPITALS = /^(Apgar|Hb|BP|LMP)/;
const lowerFirst = (label: string) => (KEEP_CAPITALS.test(label) ? label : label[0].toLowerCase() + label.slice(1));

const requiredNumber = (min: number, max: number, label: string) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : Number(v)), z.number({ error: `Enter ${lowerFirst(label)}` }).min(min, `${label} looks too low`).max(max, `${label} looks too high`));

export const bookPregnancySchema = z
  .object({
    lmp: isoDate,
    gravida: requiredNumber(1, 20, "Gravida"),
    parity: requiredNumber(0, 19, "Parity"),
    heightCm: optionalNumber(120, 200, "Height"),
    previousCaesarean: z.boolean().default(false),
    previousStillbirthOrLoss: z.boolean().default(false),
    previousPostpartumHaemorrhage: z.boolean().default(false),
    multiplePregnancy: z.boolean().default(false),
    diabetes: z.boolean().default(false),
    chronicHypertension: z.boolean().default(false),
    hivPositive: z.boolean().default(false),
    sickleCellDisease: z.boolean().default(false),
  })
  .refine((v) => v.parity < v.gravida, { message: "Parity must be less than gravida (gravida counts this pregnancy)", path: ["parity"] });
export type BookPregnancyInput = z.input<typeof bookPregnancySchema>;

export const PROTEINURIA = ["nil", "trace", "1+", "2+", "3+"] as const;
export const PRESENTATIONS = ["cephalic", "breech", "transverse", "not-sure"] as const;

export const antenatalVisitSchema = z.object({
  systolic: requiredNumber(60, 260, "Systolic blood pressure"),
  diastolic: requiredNumber(30, 160, "Diastolic blood pressure"),
  weightKg: optionalNumber(30, 200, "Weight"),
  fundalHeightCm: optionalNumber(8, 50, "Fundal height"),
  fetalHeartRate: optionalNumber(60, 220, "Fetal heart rate"),
  presentation: z.enum(PRESENTATIONS).optional(),
  proteinuria: z.enum(PROTEINURIA),
  oedema: z.boolean().default(false),
  haemoglobin: optionalNumber(3, 20, "Haemoglobin"),
  vaginalBleeding: z.boolean().default(false),
  reducedFetalMovements: z.boolean().default(false),
  note: richText({ max: 1000 }).optional(), // rich text: counts visible characters only
});
export type AntenatalVisitInput = z.input<typeof antenatalVisitSchema>;

export const LIQUOR = ["intact", "clear", "meconium", "blood-stained"] as const;

export const partographSchema = z.object({
  dilatationCm: requiredNumber(0, 10, "Cervical dilatation"),
  fetalHeartRate: requiredNumber(60, 220, "Fetal heart rate"),
  contractionsPer10Min: requiredNumber(0, 7, "Contractions"),
  liquor: z.enum(LIQUOR).optional(),
  systolic: optionalNumber(60, 260, "Systolic blood pressure"),
  diastolic: optionalNumber(30, 160, "Diastolic blood pressure"),
});
export type PartographInput = z.input<typeof partographSchema>;

export const DELIVERY_MODES = ["spontaneous-vaginal", "assisted-vaginal", "caesarean"] as const;
export const PERINEUM = ["intact", "first-degree-tear", "second-degree-tear", "episiotomy", "not-applicable"] as const;

export const babySchema = z.object({
  sex: z.enum(["male", "female"], { error: "Choose the baby's sex" }),
  weightGrams: requiredNumber(400, 6500, "Birth weight"),
  apgar1: requiredNumber(0, 10, "Apgar at 1 minute"),
  apgar5: requiredNumber(0, 10, "Apgar at 5 minutes"),
  outcome: z.enum(["live-birth", "stillbirth"]),
});

export const deliverySchema = z.object({
  mode: z.enum(DELIVERY_MODES),
  bloodLossMl: requiredNumber(0, 5000, "Blood loss"),
  perineum: z.enum(PERINEUM),
  babies: z.array(babySchema).min(1, "Record at least one baby").max(4),
  note: richText({ max: 1000 }).optional(), // rich text: counts visible characters only
});
export type DeliveryInput = z.input<typeof deliverySchema>;

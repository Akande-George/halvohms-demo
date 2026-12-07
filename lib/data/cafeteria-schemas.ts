/**
 * zod rules for the cafeteria: menu dishes, a sale at the till and a
 * patient's diet order. The data layer checks input with these, and the
 * forms reuse them for field errors.
 */
import { z } from "zod";

export const MENU_CATEGORIES = ["breakfast", "mains", "swallow", "protein", "snacks", "drinks"] as const;
export const DIET_TAGS = ["diabetic", "low-salt", "soft", "vegetarian", "high-protein"] as const;
export const DIET_TYPES = ["normal", "diabetic", "low-salt", "soft", "fluids-only", "renal", "nil-by-mouth"] as const;
export const MEAL_TIMES = ["breakfast", "lunch", "supper"] as const;
export const PAYMENT_METHODS = ["cash", "pos", "bank-transfer", "patient-bill"] as const;

const oneLine = (text: string) => text.replace(/[\r\n\u2028\u2029]+/g, " ").replace(/\s{2,}/g, " ").trim();
/** Prices are typed in naira (whole naira or with kobo), up to ₦100,000 a dish */
const priceNaira = z.coerce.number({ error: "Enter a price in naira" }).positive("Enter a price above ₦0").max(100_000, "That price looks too high for one dish");

export const menuItemSchema = z.object({
  name: z.string().transform(oneLine).pipe(z.string().min(2, "Enter the dish name").max(60)),
  description: z.string().max(160).transform(oneLine).default(""),
  category: z.enum(MENU_CATEGORIES, { error: "Choose a section of the menu" }),
  priceNaira,
  dietTags: z.array(z.enum(DIET_TAGS)).default([]),
});
export type MenuItemInput = z.input<typeof menuItemSchema>;

export const priceChangeSchema = z.object({
  priceNaira,
  reason: z.string().transform(oneLine).pipe(z.string().min(5, "Say why the price is changing (at least 5 characters)").max(200)),
});

export const saleSchema = z
  .object({
    customer: z.enum(["staff", "visitor", "patient"], { error: "Choose who is buying" }),
    staffId: z.string().optional(),
    encounterId: z.string().optional(),
    paymentMethod: z.enum(PAYMENT_METHODS, { error: "Choose how they pay" }),
    lines: z
      .array(z.object({ menuItemId: z.string().min(1), quantity: z.coerce.number().int("Whole numbers only").min(1).max(50, "At most 50 of one item") }))
      .min(1, "Add at least one item"),
  })
  // Only an admitted patient's meal can go on a hospital bill, and they must be chosen
  .refine((s) => s.paymentMethod !== "patient-bill" || s.customer === "patient", { path: ["paymentMethod"], message: "Only a patient's meal can go on a hospital bill" })
  .refine((s) => s.customer !== "patient" || !!s.encounterId, { path: ["encounterId"], message: "Choose the patient" })
  .refine((s) => s.customer !== "staff" || !!s.staffId, { path: ["staffId"], message: "Choose the staff member" });
export type SaleInput = z.input<typeof saleSchema>;

export const voidSaleSchema = z.object({
  reason: z.string().transform(oneLine).pipe(z.string().min(5, "Say why the sale is voided (at least 5 characters)").max(200)),
});

export const dietOrderSchema = z.object({
  diet: z.enum(DIET_TYPES, { error: "Choose a diet" }),
  note: z.string().max(120).transform(oneLine).default(""),
});
export type DietOrderInput = z.input<typeof dietOrderSchema>;

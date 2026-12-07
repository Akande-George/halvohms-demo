import type { CafeteriaPayment, DietTag, DietType, MealTime, MenuCategory } from "@/lib/types";
import type { Tone } from "@/components/atoms/status-badge";

/** Plain words for the cafeteria's codes. */
export const CATEGORY_LABEL: Record<MenuCategory, string> = {
  breakfast: "Breakfast",
  mains: "Rice, beans and yam",
  swallow: "Swallow and soup",
  protein: "Meat, fish and eggs",
  snacks: "Snacks and fruit",
  drinks: "Drinks",
};

export const TAG_LABEL: Record<DietTag, string> = {
  diabetic: "Diabetic-friendly",
  "low-salt": "Low salt",
  soft: "Soft",
  vegetarian: "Vegetarian",
  "high-protein": "High protein",
};

export const PAYMENT_LABEL: Record<CafeteriaPayment, string> = {
  cash: "Cash",
  pos: "Card (POS)",
  "bank-transfer": "Bank transfer",
  "patient-bill": "Add to hospital bill",
};

export const DIET_LABEL: Record<DietType, string> = {
  normal: "Normal",
  diabetic: "Diabetic",
  "low-salt": "Low salt",
  soft: "Soft",
  "fluids-only": "Fluids only",
  renal: "Renal",
  "nil-by-mouth": "Nil by mouth",
};

/** Colours so the kitchen spots the diets that need care. */
export const DIET_TONE: Record<DietType, Tone> = {
  normal: "neutral",
  diabetic: "info",
  "low-salt": "info",
  soft: "brand",
  "fluids-only": "warn",
  renal: "warn",
  "nil-by-mouth": "danger",
};

export const MEAL_LABEL: Record<MealTime, string> = { breakfast: "Breakfast", lunch: "Lunch", supper: "Supper" };

import type { Department } from "@/lib/types";

/**
 * Departments a new facility can start with. Codes match the seeded
 * facilities, so a new clinic's "gopd" works the same as the main hospital's.
 */
export const STANDARD_DEPARTMENTS: { code: string; name: string; kind: Department["kind"] }[] = [
  { code: "gopd", name: "General outpatient", kind: "clinical" },
  { code: "med", name: "Internal medicine", kind: "clinical" },
  { code: "surg", name: "Surgery", kind: "clinical" },
  { code: "obg", name: "Obstetrics and gynaecology", kind: "clinical" },
  { code: "paed", name: "Paediatrics", kind: "clinical" },
  { code: "mch", name: "Maternal and child health", kind: "clinical" },
  { code: "emer", name: "Emergency", kind: "clinical" },
  { code: "theatre", name: "Theatre", kind: "clinical" },
  { code: "lab", name: "Laboratory", kind: "diagnostic" },
  { code: "rad", name: "Radiology", kind: "diagnostic" },
  { code: "pharm", name: "Pharmacy", kind: "support" },
  { code: "nursing", name: "Nursing services", kind: "support" },
  { code: "stores", name: "Stores", kind: "support" },
  { code: "admin", name: "Administration", kind: "administrative" },
  { code: "finance", name: "Finance and billing", kind: "administrative" },
  { code: "hr", name: "Human resources", kind: "administrative" },
];

/** What a new clinic or sub hospital usually starts with. */
export const STARTER_DEPARTMENTS: Record<"sub-hospital" | "clinic" | "other", string[]> = {
  "sub-hospital": ["gopd", "med", "obg", "paed", "emer", "lab", "rad", "pharm", "admin", "finance", "stores"],
  clinic: ["gopd", "mch", "lab", "pharm", "admin"],
  other: ["admin"],
};

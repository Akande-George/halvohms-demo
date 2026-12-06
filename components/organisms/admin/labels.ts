import type { Tone } from "@/components/atoms/status-badge";
import type { AuditAction, Facility, Ward } from "@/lib/types";

export const FACILITY_TYPE: Record<Facility["type"], string> = {
  "main-hospital": "Main hospital",
  "sub-hospital": "Sub hospital",
  clinic: "Clinic",
  laboratory: "Laboratory",
  "diagnostic-centre": "Diagnostic centre",
};

export const LEVEL: Record<Facility["level"], string> = {
  primary: "Primary care",
  secondary: "Secondary care",
  tertiary: "Tertiary care",
};

export const WARD_TYPE: Record<Ward["type"], string> = {
  general: "General",
  maternity: "Maternity",
  paediatric: "Children's",
  surgical: "Surgical",
  icu: "Intensive care",
  private: "Private",
};

export const WARD_GENDER: Record<Ward["gender"], string> = {
  male: "Men only",
  female: "Women only",
  mixed: "Anyone",
};

export const AUDIT_ACTION: Record<AuditAction, { label: string; tone: Tone }> = {
  read: { label: "Opened", tone: "neutral" },
  list: { label: "Listed", tone: "neutral" },
  create: { label: "Created", tone: "ok" },
  update: { label: "Changed", tone: "info" },
  "status-change": { label: "Status change", tone: "info" },
  "break-glass": { label: "Break glass", tone: "danger" },
  "sign-in": { label: "Signed in", tone: "brand" },
  "sign-out": { label: "Signed out", tone: "brand" },
  export: { label: "Exported", tone: "warn" },
  reset: { label: "Demo reset", tone: "warn" },
};

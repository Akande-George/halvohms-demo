/**
 * Timeline charting: everything in a patient's record on one dated line,
 * newest first. Built from the chart the user is already allowed to see,
 * so it adds no new access (and no extra audit entry).
 */
import type { ID, ISODateTime } from "@/lib/types";
import { VITAL_SHORT_NAMES, unitLabel } from "@/lib/codes/loinc";
import { findLabTest } from "./lab-catalogue";
import type { PatientChart } from "./chart";

export type TimelineKind = "visit" | "admission" | "vitals" | "diagnosis" | "result" | "medicine" | "document";

export interface TimelineItem {
  id: string;
  at: ISODateTime;
  kind: TimelineKind;
  title: string;
  detail?: string;
  /** Something outside the normal range, or a critical result */
  flagged?: boolean;
  facilityId: ID;
  byId?: ID;
  /** Where to open the full record, if there is a page for it */
  href?: string;
}

export const TIMELINE_KINDS: Record<TimelineKind, string> = {
  visit: "Visits",
  admission: "Admissions",
  vitals: "Vital signs",
  diagnosis: "Diagnoses",
  result: "Results",
  medicine: "Medicines",
  document: "Documents",
};

const ABNORMAL = new Set(["H", "L", "HH", "LL", "A"]);

export function buildTimeline(chart: PatientChart): TimelineItem[] {
  const items: TimelineItem[] = [];

  for (const e of chart.encounters) {
    items.push({
      id: e.id,
      at: e.periodStart,
      kind: e.class === "IMP" ? "admission" : "visit",
      title: e.class === "IMP" ? `Admitted: ${e.reason}` : `${e.class === "EMER" ? "Emergency visit" : "Outpatient visit"}: ${e.reason}`,
      detail: e.soap?.assessment || undefined,
      facilityId: e.facilityId,
      byId: e.practitionerId,
      href: e.class === "IMP" ? `/wards/${e.id}` : `/consultation/${e.id}`,
    });
  }

  // Vital signs taken together become one entry
  const sets = new Map<string, typeof chart.vitals>();
  for (const o of chart.vitals) {
    const key = `${o.encounterId ?? ""}|${o.effectiveAt.slice(0, 16)}`;
    sets.set(key, [...(sets.get(key) ?? []), o]);
  }
  for (const [key, set] of sets) {
    const sys = set.find((o) => o.code.code === "8480-6");
    const dia = set.find((o) => o.code.code === "8462-4");
    const parts = set
      .filter((o) => o !== sys && o !== dia && o.valueQuantity)
      .map((o) => `${VITAL_SHORT_NAMES[o.code.code] ?? o.code.display} ${o.valueQuantity!.value}${unitLabel(o.valueQuantity!.unit) ? ` ${unitLabel(o.valueQuantity!.unit)}` : ""}`);
    if (sys?.valueQuantity && dia?.valueQuantity) parts.unshift(`BP ${sys.valueQuantity.value}/${dia.valueQuantity.value}`);
    items.push({
      id: `vitals-${key}`,
      at: set[0].effectiveAt,
      kind: "vitals",
      title: "Vital signs",
      detail: parts.join(", "),
      flagged: set.some((o) => o.interpretation && ABNORMAL.has(o.interpretation)),
      facilityId: set[0].facilityId,
      byId: set[0].createdBy,
    });
  }

  for (const c of chart.conditions) {
    items.push({
      id: c.id,
      at: c.createdAt,
      kind: "diagnosis",
      title: `${c.code.display} (${c.code.code})`,
      detail: `${c.verificationStatus === "provisional" ? "Provisional" : "Confirmed"}${c.clinicalStatus !== "active" ? `, now ${c.clinicalStatus}` : ""}`,
      facilityId: c.facilityId,
      byId: c.createdBy,
    });
  }

  for (const r of chart.results) {
    const values = r.observations
      .map((o) => `${o.valueQuantity ? `${o.valueQuantity.value} ${unitLabel(o.valueQuantity.unit)}` : (o.valueString ?? "")}${o.interpretation && o.interpretation !== "N" ? ` (${o.interpretation})` : ""}`)
      .filter(Boolean)
      .join(", ");
    items.push({
      id: r.report.id,
      at: r.report.authorisedAt ?? r.report.createdAt,
      kind: "result",
      title: `${(r.report.category === "laboratory" && findLabTest(r.report.code.code)?.shortName) || r.report.code.display}${r.report.reportStatus === "preliminary" ? " (not yet signed off)" : ""}`,
      detail: r.report.category === "imaging" ? r.report.conclusion : values,
      flagged: r.observations.some((o) => o.interpretation && ABNORMAL.has(o.interpretation)) || !!r.report.criticalCall,
      facilityId: r.report.facilityId,
      byId: r.report.authorisedBy ?? r.report.performerId,
    });
  }

  for (const m of chart.prescriptions) {
    items.push({
      id: m.id,
      at: m.authoredAt,
      kind: "medicine",
      title: `${m.medication.display} ${m.dose}`,
      detail: m.requestStatus === "cancelled" ? "Cancelled" : m.dispenseStatus === "dispensed" ? "Dispensed" : "Prescribed",
      facilityId: m.facilityId,
      byId: m.createdBy,
    });
  }

  for (const d of chart.documents) {
    items.push({ id: d.id, at: d.createdAt, kind: "document", title: d.title, facilityId: d.facilityId, byId: d.createdBy });
  }

  return items.sort((a, b) => b.at.localeCompare(a.at));
}

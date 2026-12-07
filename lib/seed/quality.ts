/**
 * A starting log for the quality control officer: incidents, complaints,
 * compliments and a suggestion, in every status. Fixed choices (no random
 * numbers), so nothing else in the seed moves.
 */
import type { ID, QualityCase } from "@/lib/types";
import { daysAgo, stamp, type SeedContext } from "./context";
import { dep, FAC } from "./organisation";

type Plan = Pick<QualityCase, "kind" | "title" | "description" | "severity" | "source" | "caseStatus" | "outcome"> & {
  facility: ID;
  department?: string;
  /** Index into that facility's patients, so a real name is attached */
  patient?: number;
  daysAgo: number;
  assignee?: string;
  notes?: string[];
};

const PLANS: Plan[] = [
  { facility: FAC.ILR, kind: "incident", severity: "severe", source: "staff", caseStatus: "assigned", department: "med", patient: 3, daysAgo: 1, assignee: "Bukola Afolabi",
    title: "Wrong-time dose of insulin on the male medical ward",
    description: "Evening dose of soluble insulin was given two hours late because the drug round started late. Blood glucose was 16.2 mmol/L at the next check. Patient was reviewed and is stable.",
    notes: ["Matron asked to review staffing for the evening drug round."] },
  { facility: FAC.ILR, kind: "complaint", severity: "moderate", source: "relative", caseStatus: "open", department: "gopd", patient: 8, daysAgo: 0,
    title: "Waited three hours to see a doctor in GOPD",
    description: "The patient's son says his father waited from 8am to 11am after triage and nobody told them why. He asks for a phone call to explain." },
  { facility: FAC.ILR, kind: "incident", severity: "moderate", source: "staff", caseStatus: "open", department: "surg", patient: 12, daysAgo: 2,
    title: "Patient fall in the surgical ward bathroom",
    description: "Patient slipped on a wet floor in the bathroom on day 1 after surgery. No injury found on examination. Floor had no wet-floor sign." },
  { facility: FAC.ILR, kind: "compliment", source: "patient", caseStatus: "closed", department: "obg", patient: 5, daysAgo: 6,
    title: "Thanks to the maternity team",
    description: "Mother wrote to thank the midwives for their kindness during a long labour and for explaining every step.",
    outcome: "Shared with the maternity team at the morning handover and noted in their staff files." },
  { facility: FAC.ILR, kind: "suggestion", source: "patient", caseStatus: "open", daysAgo: 4,
    title: "More seats and a water dispenser at the pharmacy window",
    description: "Several patients waiting for medicines had to stand for a long time. Suggests more chairs and drinking water near the pharmacy." },
  { facility: FAC.ILR, kind: "complaint", severity: "low", source: "patient", caseStatus: "closed", department: "gopd", patient: 15, daysAgo: 12,
    title: "Charged twice for a malaria test",
    description: "Patient's receipt showed the malaria RDT twice for the same visit.",
    outcome: "Duplicate charge confirmed and refunded by the cashier. Billing team reminded to check the invoice before printing." },
  { facility: FAC.LAG, kind: "incident", severity: "low", source: "staff", caseStatus: "assigned", department: "paed", patient: 2, daysAgo: 3, assignee: "Zainab Mohammed",
    title: "Child's allergy band missing on admission",
    description: "A child with a recorded penicillin allergy was admitted without a red allergy band. Noticed by the night nurse before any antibiotic was given." },
  { facility: FAC.OFA, kind: "complaint", severity: "moderate", source: "relative", caseStatus: "open", department: "gopd", patient: 1, daysAgo: 1,
    title: "No doctor at the clinic on Saturday afternoon",
    description: "Family arrived at 2pm on Saturday with a feverish child and were told the doctor had left. They had to travel to Ilorin." },
];

export function seedQualityCases(ctx: SeedContext): void {
  const officer = ctx.db.practitioners.find((p) => p.role === "quality-officer");
  if (!officer) return;
  const byName = (full: string) => ctx.db.practitioners.find((p) => `${p.name.given} ${p.name.family}` === full)?.id;
  const counters: Record<ID, number> = {};
  PLANS.forEach((plan, i) => {
    const patients = ctx.db.patients.filter((p) => p.mrns.some((m) => m.facilityId === plan.facility));
    const at = daysAgo(ctx, plan.daysAgo, `${String(9 + (i % 6)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}`);
    counters[plan.facility] = (counters[plan.facility] ?? 0) + 1;
    const code = ctx.db.facilities.find((f) => f.id === plan.facility)?.code.split("-").pop() ?? "FAC";
    const assigneeId = plan.assignee ? byName(plan.assignee) : undefined;
    const updates: QualityCase["updates"] = [];
    if (assigneeId) updates.push({ at, by: officer.id, text: `Assigned to ${plan.assignee}.` });
    for (const text of plan.notes ?? []) updates.push({ at, by: officer.id, text });
    if (plan.caseStatus === "closed" && plan.outcome) updates.push({ at, by: officer.id, text: `Closed: ${plan.outcome}` });
    ctx.db.qualityCases.push({
      id: `qc-${String(i + 1).padStart(4, "0")}`,
      resourceType: "QualityCase",
      ...stamp(plan.facility, at, officer.id),
      reference: `QC-${code}-${String(counters[plan.facility]).padStart(4, "0")}`,
      kind: plan.kind,
      title: plan.title,
      description: plan.description,
      severity: plan.severity,
      source: plan.source,
      patientId: plan.patient !== undefined ? patients[plan.patient % Math.max(1, patients.length)]?.id : undefined,
      departmentId: plan.department ? dep(plan.facility, plan.department) : undefined,
      caseStatus: plan.caseStatus,
      assigneeId,
      outcome: plan.outcome,
      closedAt: plan.caseStatus === "closed" ? at : undefined,
      updates,
    });
  });
}

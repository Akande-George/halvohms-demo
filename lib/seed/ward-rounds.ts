/**
 * Yesterday's consultant ward round on the Ilorin medical wards, so today's
 * round has a plan and open jobs to follow up. One patient on the male ward
 * gets worse overnight (NEWS2 rises), so the early warning shows.
 * No random numbers: added last, so every other seeded record stays the same.
 */
import type { Encounter, RoundJob, WardRoundReview } from "@/lib/types";
import { addVitals } from "./clinical-helpers";
import { dateFromNow, daysAgo, nextId, stamp, type SeedContext } from "./context";
import { dep, FAC } from "./organisation";

type Job = [text: string, owner: RoundJob["owner"], done: boolean, urgent?: boolean];

interface Plan {
  progress: string;
  examination: string;
  impression: string;
  plan: string;
  jobs: Job[];
  decision?: WardRoundReview["decision"];
  escalation?: WardRoundReview["escalation"];
}

/** What the consultant wrote, by the admission's ICD-10 code. */
const PLANS: Record<string, Plan> = {
  "J18.9": {
    progress: "Less breathless. Still coughing green sputum. Fever settled overnight.",
    examination: "Alert. Crackles at the right base, less than on admission. Chest otherwise clear.",
    impression: "Community-acquired pneumonia, improving on IV antibiotics.",
    plan: "Continue IV ceftriaxone; switch to oral when no fever for 24 hours. Chest physiotherapy. Repeat blood count.",
    jobs: [["Repeat full blood count and CRP", "lab", false], ["Chest physiotherapy twice daily", "physiotherapy", true]],
  },
  "B50.9": {
    progress: "No vomiting since yesterday afternoon. Taking oral fluids. Less drowsy.",
    examination: "Alert, mildly pale. Not jaundiced. No neck stiffness.",
    impression: "Severe falciparum malaria, responding to IV artesunate.",
    plan: "Complete three doses of IV artesunate, then oral artemether-lumefantrine for 3 days. Temperature every 4 hours. Blood glucose every 6 hours.",
    jobs: [["Repeat malaria parasite count", "lab", false], ["Blood glucose every 6 hours", "nurse", true]],
  },
  I10: {
    progress: "Headache gone. Slept well.",
    examination: "BP 152/94 this morning, down from 210/120 on admission. Heart sounds normal.",
    impression: "Hypertensive urgency, blood pressure settling on oral treatment.",
    plan: "Continue amlodipine 10 mg daily; add lisinopril 10 mg. BP every 4 hours. Home tomorrow if BP stays under 160/100.",
    jobs: [["Fundoscopy for hypertensive changes", "doctor", false], ["Teach home BP monitoring", "nurse", false]],
    decision: "discharge-soon",
  },
  "I50.9": {
    progress: "Breathing easier, now sleeping on two pillows instead of four. Passing a lot of urine.",
    examination: "JVP raised 4 cm. Bibasal crackles. Pitting oedema to the knees, less than yesterday.",
    impression: "Heart failure with fluid overload, diuresing well.",
    plan: "IV furosemide 40 mg twice daily. Daily weight. Fluid restriction 1.5 litres. Check electrolytes today.",
    jobs: [["Daily weight before breakfast", "nurse", true], ["Urea and electrolytes today", "lab", false, true], ["Request an echocardiogram", "doctor", false]],
  },
  "L03.9": {
    progress: "Leg less painful. Fever gone since yesterday morning.",
    examination: "Redness 2 cm inside yesterday's pen mark. Warm, no pus, no crepitus.",
    impression: "Cellulitis of the leg, improving.",
    plan: "Continue IV flucloxacillin; switch to oral on day 5 if still improving. Keep the leg raised.",
    jobs: [["Mark the edge of the redness", "nurse", true], ["Keep the leg raised on pillows", "nurse", true]],
  },
  "E11.9": {
    progress: "Feels stronger. Thirst much less.",
    examination: "Not dehydrated. Feet: no ulcers; sensation reduced to the ankles.",
    impression: "Uncontrolled type 2 diabetes, no ketones.",
    plan: "Insulin by sliding scale; start basal insulin tonight. Dietitian review. Diabetes teaching before discharge.",
    jobs: [["Dietitian review", "dietitian", false], ["Blood glucose before meals and at bedtime", "nurse", true]],
  },
  "N18.9": {
    progress: "Passing a little more urine. Still swollen.",
    examination: "Oedema to the thighs. Chest clear. BP 168/98.",
    impression: "Chronic kidney disease with fluid overload.",
    plan: "Strict fluid balance. Daily urea and electrolytes. Ask the renal team about dialysis. Avoid drugs that harm the kidney.",
    jobs: [["Urea and electrolytes daily", "lab", false, true], ["Strict fluid balance chart", "nurse", true], ["Ask the renal team to review", "doctor", false]],
    escalation: "ward-based",
  },
  "A01.0": {
    progress: "Still feverish in the evenings. Eating a little.",
    examination: "Temperature 38.4. Abdomen soft, mildly tender, no guarding.",
    impression: "Typhoid fever, slow to settle on day 6.",
    plan: "Continue ceftriaxone. Chase the blood culture. Watch for signs of perforation (new pain, rigid abdomen).",
    jobs: [["Chase the blood culture result", "doctor", false], ["Temperature every 4 hours", "nurse", true]],
  },
};

const ROUND_WARDS = ["ward-ilr-mmw", "ward-ilr-fmw"];

export function seedWardRounds(ctx: SeedContext): void {
  const medicine = ctx.db.departments.find((d) => d.id === dep(FAC.ILR, "med"));
  const lead = ctx.db.practitioners.find((p) => p.id === medicine?.headId);
  const matron = ctx.db.practitioners.find((p) => p.role === "nurse" && p.accessLevel === "head" && p.facilityIds.includes(FAC.ILR));
  const doctor = ctx.db.practitioners.find((p) => p.role === "doctor" && p.demoAccount);
  if (!lead) return;
  const today = dateFromNow(ctx, 0);

  let slot = 0;
  for (const wardId of ROUND_WARDS) {
    const beds = ctx.db.beds.filter((b) => b.wardId === wardId && b.bedStatus === "occupied").sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    for (const bed of beds) {
      const encounter = ctx.db.encounters.find((e) => e.id === bed.encounterId);
      // Only patients who were already on the ward yesterday morning
      if (!encounter?.hospitalisation || lagosDay(encounter.hospitalisation.admittedAt) >= today) continue;
      const code = ctx.db.conditions.find((c) => c.encounterId === encounter.id)?.code.code ?? "";
      const plan = PLANS[code];
      if (!plan) continue;
      const at = daysAgo(ctx, 1, `09:${String(15 + slot * 4).padStart(2, "0")}`);
      slot = (slot + 1) % 11;
      ctx.db.wardRounds.push(review(ctx, encounter, wardId, at, lead.id, [doctor?.id, matron?.id].filter((x): x is string => !!x), plan));
    }
  }
  // The night nurse records the worse observations
  deteriorateOvernight(ctx, "ward-ilr-mmw", "MMW-A1", matron?.id ?? lead.id);
  refusedOvernight(ctx, "ward-ilr-mmw", "MMW-A2");
}

/** A dose refused overnight (the patient was vomiting), for the round to notice. */
function refusedOvernight(ctx: SeedContext, wardId: string, bedLabel: string): void {
  const bed = ctx.db.beds.find((b) => b.wardId === wardId && b.label === bedLabel);
  const since = Date.parse(daysAgo(ctx, 1, "18:00"));
  const dose = ctx.db.medicationAdministrations.find((d) => d.encounterId === bed?.encounterId && d.adminStatus === "given" && Date.parse(d.scheduledAt) > since);
  if (!dose) return;
  dose.adminStatus = "refused";
  dose.note = "Vomited twice, refused tablets. Doctor on call informed.";
  dose.administeredAt = undefined;
}

function review(ctx: SeedContext, encounter: Encounter, wardId: string, at: string, leadId: string, teamIds: string[], plan: Plan): WardRoundReview {
  const nurse = teamIds[1] ?? leadId;
  return {
    id: nextId(ctx, "wrr"),
    resourceType: "ClinicalImpression",
    ...stamp(encounter.facilityId, at, leadId),
    patientId: encounter.patientId,
    encounterId: encounter.id,
    wardId,
    roundDate: lagosDay(at),
    reviewedAt: at,
    leadId,
    teamIds,
    progress: plan.progress,
    examination: plan.examination,
    impression: plan.impression,
    plan: plan.plan,
    checklist: { vte: true, antibiotics: true, lines: true, fluids: true, nutrition: true, pain: true, mobility: true, pressureAreas: true },
    escalation: plan.escalation ?? "full",
    decision: plan.decision ?? "continue",
    expectedDischarge: plan.decision === "discharge-soon" ? dateFromNow(ctx, 0) : undefined,
    jobs: plan.jobs.map(([text, owner, done, urgent], i) => ({
      id: `${encounter.id}-job-${i + 1}`,
      text,
      owner,
      urgent: !!urgent,
      done,
      doneBy: done ? nurse : undefined,
      doneAt: done ? daysAgo(ctx, 1, "15:00") : undefined,
    })),
  };
}

/** The Lagos calendar date of a UTC time. Lagos is UTC+1 all year. */
function lagosDay(iso: string): string {
  return new Date(Date.parse(iso) + 60 * 60_000).toISOString().slice(0, 10);
}

/** A patient on the round list whose observations worsen overnight: NEWS2 goes from 1 to 6. */
function deteriorateOvernight(ctx: SeedContext, wardId: string, bedLabel: string, by: string): void {
  const bed = ctx.db.beds.find((b) => b.wardId === wardId && b.label === bedLabel);
  const encounter = ctx.db.encounters.find((e) => e.id === bed?.encounterId);
  if (!encounter) return;
  addVitals(ctx, encounter, { respiratoryRate: 18, spo2: 96, systolic: 124, heartRate: 92, temperature: 37.6 }, daysAgo(ctx, 1, "22:00"), by);
  addVitals(ctx, encounter, { respiratoryRate: 22, spo2: 93, systolic: 112, heartRate: 104, temperature: 38.4 }, daysAgo(ctx, 0, "05:30"), by);
}

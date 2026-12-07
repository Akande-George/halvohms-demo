/**
 * A resident's work waiting for co-signature, so the attending's
 * "To co-sign" page has something on it from the start: tomorrow's
 * caesarean section led by the obstetrics resident, supervised by the
 * consultant obstetrician. No random numbers, so nothing else moves.
 */
import { lagosToIso } from "@/lib/utils/time";
import { dateFromNow, nextId, stamp, type SeedContext } from "./context";
import { FAC } from "./organisation";

export function seedSupervision(ctx: SeedContext): void {
  const resident = ctx.db.practitioners.find((p) => p.grade === "resident" && p.supervisorId && p.facilityIds.includes(FAC.ILR) && !/intern|house officer/i.test(p.title));
  // A pregnant patient who has no operation booked yet (so nobody is booked twice)
  const booked = new Set(ctx.db.theatreBookings.map((b) => b.patientId));
  const pregnancy = ctx.db.pregnancies.find((p) => p.facilityId === FAC.ILR && p.episodeStatus === "active" && !booked.has(p.patientId));
  const anaesthetist = ctx.db.practitioners.find((p) => p.specialty === "Anaesthesia" && p.facilityIds.includes(FAC.ILR));
  const scrub = ctx.db.practitioners.find((p) => p.role === "theatre-coordinator" && p.facilityIds.includes(FAC.ILR));
  const midwife = ctx.db.practitioners.find((p) => p.role === "nurse" && p.departmentId === resident?.departmentId);
  if (!resident || !pregnancy || !anaesthetist || !scrub) return;

  const bookedAt = new Date(ctx.now.getTime() - 2 * 3_600_000).toISOString();
  ctx.db.theatreBookings.push({
    id: nextId(ctx, "thb"),
    ...stamp(FAC.ILR, bookedAt, resident.id),
    patientId: pregnancy.patientId,
    procedureId: "proc-cs",
    departmentId: resident.departmentId,
    theatreName: "Theatre 2 (obstetric)",
    scheduledStart: lagosToIso(dateFromNow(ctx, 1), "10:00"),
    durationMinutes: 60,
    team: [
      { practitionerId: resident.id, role: "surgeon" },
      { practitionerId: anaesthetist.id, role: "anaesthetist" },
      { practitionerId: scrub.id, role: "scrub-nurse" },
      ...(midwife ? [{ practitionerId: midwife.id, role: "circulating-nurse" as const }] : []),
    ],
    bookingStatus: "scheduled",
    preOpChecklist: ["Consent signed", "Nil by mouth confirmed", "Anaesthetic review", "Surgical site marked", "Blood grouped and saved", "HMO pre-authorisation (if insured)"].map((label) => ({ label, done: false })),
    postOpChecklist: ["Swab and instrument count correct", "Specimens labelled and sent", "Post-op orders written", "Handover to recovery nurse"].map((label) => ({ label, done: false })),
    cosign: { supervisorId: resident.supervisorId!, residentId: resident.id, status: "pending" },
  });
}

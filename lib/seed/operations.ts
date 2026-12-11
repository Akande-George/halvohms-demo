/**
 * Operational seed data: stock and procurement, HR (leave, attendance),
 * roster and on-call, clinic schedules, cleaner/porter tasks and some audit history.
 */
import type { ID, ISODate, ShiftType } from "@/lib/types";
import { COURSE_DRUGS, DRUGS } from "@/lib/codes/atc";
import { INVENTORY_ITEMS } from "@/lib/codes/inventory-items";
import { pad } from "@/lib/utils/ids";
import { sumKobo } from "@/lib/utils/money";
import { addDaysIso, lagosToIso } from "@/lib/utils/time";
import { dateFromNow, daysAgo, nextId, stamp, type SeedContext } from "./context";
import { dep, FAC } from "./organisation";
import { staffFor, staffList } from "./clinical-helpers";
import { STORY } from "./patients";

const SUPPLIERS = ["Ilorin Medical Supplies Ltd", "Lagos Pharma Distributors", "Kwara Drug Depot", "Harmony Pharmaceuticals Ltd"];

/** Drugs the small Offa clinic keeps. */
const CLINIC_DRUGS = new Set([
  "drug-al", "drug-sp", "drug-amox-500", "drug-amox-susp", "drug-coamox", "drug-cipro", "drug-metro-tab", "drug-cotrim",
  "drug-pcm-500", "drug-pcm-syrup", "drug-ibuprofen", "drug-metformin", "drug-amlodipine", "drug-omeprazole", "drug-ors",
  "drug-zinc", "drug-ferrous", "drug-folic", "drug-albendazole", "drug-oxytocin", "drug-mgso4", "drug-ns", "drug-artesunate-inj",
  "drug-chlorphenamine", "drug-nitrofurantoin",
]);

/** Stock batches for every facility. Some are low, some expire soon, one has already expired. */
export function seedStock(ctx: SeedContext): void {
  const { rng } = ctx;
  for (const facility of ctx.db.facilities) {
    const scale = facility.id === FAC.ILR ? 1 : facility.id === FAC.LAG ? 0.7 : 0.3;
    const store = staffFor(ctx, facility.id, "store-officer");
    // Course injections get fixed stock in seedInjectionCourses, so the random numbers here stay the same
    const main = DRUGS.filter((d) => !COURSE_DRUGS.includes(d));
    const drugs = facility.type === "clinic" ? main.filter((d) => CLINIC_DRUGS.has(d.id)) : main;

    for (const drug of drugs) {
      const reorder = Math.max(5, Math.round(drug.reorderLevel * scale));
      const roll = rng.next();
      // About 1 in 12 drugs is running low, to show the low-stock alert
      const total = roll < 0.08 ? Math.round(reorder * 0.5) : Math.round(reorder * (2 + rng.next() * 4));
      const batches = total > reorder * 2 && rng.chance(0.5) ? 2 : 1;
      for (let b = 0; b < batches; b++) {
        const receivedDaysAgo = rng.int(20, 200);
        // Expiry: mostly 6 to 24 months away, sometimes within 60 days, rarely already past
        const expiryRoll = rng.next();
        const expiryInDays = expiryRoll < 0.06 ? rng.int(10, 60) : expiryRoll < 0.07 ? -rng.int(3, 20) : rng.int(180, 720);
        const quantity = batches === 1 ? total : b === 0 ? Math.round(total * 0.35) : total - Math.round(total * 0.35);
        addBatch(ctx, facility.id, "drug", drug.id, quantity, Math.round(drug.priceKobo * 0.65), dateFromNow(ctx, expiryInDays), receivedDaysAgo, store.id);
      }
    }

    for (const item of INVENTORY_ITEMS) {
      const reorder = Math.max(2, Math.round(item.reorderLevel * scale));
      const quantity = rng.chance(0.1) ? Math.round(reorder * 0.6) : Math.round(reorder * (2 + rng.next() * 3));
      const expiry = item.category === "reagent" ? dateFromNow(ctx, rng.int(90, 400)) : undefined;
      addBatch(ctx, facility.id, "item", item.id, quantity, item.unitCostKobo, expiry, rng.int(10, 120), store.id);
    }
  }
}

export function addBatch(
  ctx: SeedContext,
  facilityId: ID,
  itemType: "drug" | "item",
  itemId: ID,
  quantity: number,
  unitCostKobo: number,
  expiryDate: ISODate | undefined,
  receivedDaysAgo: number,
  by: ID,
): void {
  const receivedAt = daysAgo(ctx, receivedDaysAgo, "11:00");
  const batchId = nextId(ctx, "bat");
  ctx.db.stockBatches.push({
    id: batchId,
    ...stamp(facilityId, receivedAt, by),
    itemType,
    itemId,
    batchNumber: `${itemType === "drug" ? "B" : "L"}${receivedAt.slice(2, 4)}${pad(ctx.rng.int(1, 99999), 5)}`,
    expiryDate,
    quantity,
    unitCostKobo,
    supplier: ctx.rng.pick(SUPPLIERS),
    receivedAt,
  });
  ctx.db.stockMovements.push({
    id: nextId(ctx, "mov"),
    ...stamp(facilityId, receivedAt, by),
    itemType,
    itemId,
    batchId,
    movementType: "receive",
    quantity,
    reference: "Opening stock",
    at: receivedAt,
  });
}

/** Everything else, built after the clinical data so it can refer to it. */
export function seedOperations(ctx: SeedContext): void {
  seedProcurement(ctx);
  seedHr(ctx);
  seedRoster(ctx);
  seedSchedules(ctx);
  seedBedsAndTasks(ctx);
  seedAuditHistory(ctx);
}

function seedProcurement(ctx: SeedContext): void {
  const ilrStore = staffFor(ctx, FAC.ILR, "store-officer");
  const lagStore = staffFor(ctx, FAC.LAG, "store-officer");
  const nurse = staffFor(ctx, FAC.ILR, "nurse");

  const requisition = (facilityId: ID, department: string, by: ID, status: "submitted" | "approved" | "issued" | "rejected", days: number, lines: [string, number][]) => {
    ctx.db.requisitions.push({
      id: nextId(ctx, "req"),
      ...stamp(facilityId, daysAgo(ctx, days, "10:15"), by),
      requisitionNumber: `REQ-${pad(ctx.db.requisitions.length + 301, 5)}`,
      departmentId: dep(facilityId, department),
      lines: lines.map(([itemId, quantity]) => ({ itemType: itemId.startsWith("drug-") ? "drug" : "item", itemId, quantity })),
      requisitionStatus: status,
      requestedBy: by,
    });
  };
  requisition(FAC.ILR, "nursing", nurse.id, "submitted", 0, [["item-gloves", 10], ["item-cannula-20", 50], ["item-giving-set", 50]]);
  requisition(FAC.ILR, "theatre", staffFor(ctx, FAC.ILR, "theatre-coordinator").id, "approved", 1, [["item-surg-gloves", 60], ["item-gauze", 10]]);
  requisition(FAC.ILR, "lab", staffFor(ctx, FAC.ILR, "lab-scientist").id, "issued", 6, [["item-edta", 300], ["item-mp-rdt", 4]]);
  requisition(FAC.LAG, "med", staffFor(ctx, FAC.LAG, "nurse").id, "submitted", 1, [["item-bedsheet", 20], ["item-gown", 15]]);

  const purchaseOrder = (facilityId: ID, by: ID, supplier: string, status: "draft" | "sent" | "partly-received" | "received", days: number, lines: [string, number][]) => {
    const priced = lines.map(([itemId, quantity]) => {
      const drug = DRUGS.find((d) => d.id === itemId);
      const item = INVENTORY_ITEMS.find((i) => i.id === itemId);
      const unitCostKobo = drug ? Math.round(drug.priceKobo * 0.65) : item!.unitCostKobo;
      return { itemType: (drug ? "drug" : "item") as "drug" | "item", itemId, quantity, unitCostKobo, receivedQuantity: 0 };
    });
    // What has arrived so far: everything, or (part received) the first line only
    if (status === "received") priced.forEach((l) => (l.receivedQuantity = l.quantity));
    if (status === "partly-received") priced[0].receivedQuantity = priced[0].quantity;
    ctx.db.purchaseOrders.push({
      id: nextId(ctx, "po"),
      // Before the story's 10:30 "now", so today's draft is not in the future
      ...stamp(facilityId, daysAgo(ctx, days, "09:45"), by),
      poNumber: `PO-${pad(ctx.db.purchaseOrders.length + 1201, 5)}`,
      supplier,
      lines: priced,
      totalKobo: sumKobo(priced.map((l) => l.unitCostKobo * l.quantity)),
      poStatus: status,
    });
  };
  purchaseOrder(FAC.ILR, ilrStore.id, SUPPLIERS[0], "draft", 0, [["drug-ceftriaxone", 200], ["drug-artesunate-inj", 100]]);
  purchaseOrder(FAC.ILR, ilrStore.id, SUPPLIERS[2], "sent", 3, [["drug-al", 150], ["drug-pcm-500", 2000], ["drug-amlodipine", 1000]]);
  purchaseOrder(FAC.LAG, lagStore.id, SUPPLIERS[1], "partly-received", 8, [["drug-metformin", 1000], ["drug-omeprazole", 600]]);
  purchaseOrder(FAC.LAG, lagStore.id, SUPPLIERS[1], "received", 25, [["item-gloves", 40], ["item-syringe-5", 2000]]);

  const transfer = (from: ID, to: ID, status: "requested" | "in-transit" | "received", days: number, lines: [string, number][]) => {
    ctx.db.stockTransfers.push({
      id: nextId(ctx, "trf"),
      ...stamp(from, daysAgo(ctx, days, "09:30"), ilrStore.id),
      toFacilityId: to,
      transferNumber: `TRF-${pad(ctx.db.stockTransfers.length + 41, 4)}`,
      lines: lines.map(([itemId, quantity]) => ({ itemType: itemId.startsWith("drug-") ? "drug" : "item", itemId, quantity })),
      transferStatus: status,
    });
  };
  transfer(FAC.ILR, FAC.OFA, "in-transit", 1, [["drug-al", 20], ["drug-ors", 100], ["item-mp-rdt", 2]]);
  transfer(FAC.ILR, FAC.LAG, "received", 12, [["drug-insulin-soluble", 10]]);
  transfer(FAC.ILR, FAC.OFA, "requested", 0, [["drug-oxytocin", 30], ["drug-mgso4", 10]]);
}

function seedHr(ctx: SeedContext): void {
  const hr = ctx.db.practitioners.find((p) => p.role === "hr-officer")!;
  const leave = (staffId: ID, type: "annual" | "sick" | "maternity" | "study" | "compassionate", startIn: number, days: number, reason: string, status: "pending" | "approved" | "rejected") => {
    const staff = ctx.db.practitioners.find((p) => p.id === staffId)!;
    ctx.db.leaveRequests.push({
      id: nextId(ctx, "lv"),
      ...stamp(staff.facilityIds[0], daysAgo(ctx, Math.max(1, 5 - startIn), "14:00"), staffId),
      practitionerId: staffId,
      leaveType: type,
      startDate: dateFromNow(ctx, startIn),
      endDate: dateFromNow(ctx, startIn + days - 1),
      reason,
      leaveStatus: status,
      decidedBy: status === "pending" ? undefined : hr.id,
      decidedAt: status === "pending" ? undefined : daysAgo(ctx, Math.max(1, 4 - startIn), "09:00"),
      decisionNote: status === "rejected" ? "Two cashiers already off that week. Please pick other dates or ask a colleague to cover." : undefined,
    });
  };
  const onLeave = ctx.db.practitioners.find((p) => p.employmentStatus === "on-leave")!;
  leave(onLeave.id, "study", -3, 14, "Primary examination course, West African College of Physicians", "approved");
  leave(staffFor(ctx, FAC.ILR, "nurse").id, "annual", 10, 10, "Annual leave, family travel to Ibadan", "pending");
  leave(staffFor(ctx, FAC.LAG, "doctor").id, "annual", 21, 7, "Brother's wedding in Enugu", "pending");
  leave(staffList(ctx, FAC.ILR, "nurse")[1].id, "sick", -6, 3, "Malaria, medical certificate attached", "approved");
  leave(staffFor(ctx, FAC.LAG, "cashier").id, "annual", 2, 3, "Personal errands in Abeokuta", "rejected");

  // One Ilorin nurse (not the demo nurse) has not arrived yet today
  const ilrNurses = staffList(ctx, FAC.ILR, "nurse");
  const notArrived = ilrNurses.length > 1 ? ilrNurses[ilrNurses.length - 1].id : undefined;

  // Attendance for today and yesterday
  for (const days of [1, 0]) {
    const date = dateFromNow(ctx, -days);
    for (const staff of ctx.db.practitioners) {
      if (staff.role === "hmo-rep" || staff.role === "group-super-admin") continue;
      const facilityId = staff.facilityIds[0];
      const base = {
        id: nextId(ctx, "att"),
        ...stamp(facilityId, lagosToIso(date, "07:30"), "system"),
        practitionerId: staff.id,
        date,
      };
      if (staff.employmentStatus === "on-leave") {
        ctx.db.attendance.push({ ...base, attendanceStatus: "on-leave" });
        continue;
      }
      const roll = ctx.rng.next();
      // Today: a few people have not arrived yet (no record), so the
      // attendance board has someone to chase and "Clock in" can be tried
      if (days === 0 && (roll > 0.88 || staff.id === notArrived)) continue;
      if (roll < 0.06) {
        ctx.db.attendance.push({ ...base, attendanceStatus: "absent" });
      } else {
        const late = roll < 0.18;
        const clockIn = lagosToIso(date, late ? `08:${pad(ctx.rng.int(20, 55), 2)}` : `07:${pad(ctx.rng.int(30, 59), 2)}`);
        ctx.db.attendance.push({
          ...base,
          attendanceStatus: late ? "late" : "present",
          clockIn,
          // Today's shift is still running, so no clock-out yet
          clockOut: days === 0 ? undefined : lagosToIso(date, `16:${pad(ctx.rng.int(0, 45), 2)}`),
        });
      }
    }
  }
}

/** Monday of the current Lagos week. */
function weekStart(ctx: SeedContext): ISODate {
  const today = dateFromNow(ctx, 0);
  const weekday = new Date(`${today}T12:00:00+01:00`).getUTCDay(); // 0 = Sunday
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return dateFromNow(ctx, offset);
}

function seedRoster(ctx: SeedContext): void {
  const monday = weekStart(ctx);
  // Positions 5 and 6 are days off, so a night shift (4) is always followed by rest
  const SHIFT_CYCLE: ShiftType[] = ["morning", "morning", "afternoon", "afternoon", "night", "morning", "morning"];
  const onLeave = (practitionerId: ID, date: string) =>
    ctx.db.leaveRequests.some((l) => l.practitionerId === practitionerId && l.leaveStatus === "approved" && l.startDate <= date && date <= l.endDate);

  for (const facility of ctx.db.facilities) {
    const people = [...staffList(ctx, facility.id, "nurse"), ...staffList(ctx, facility.id, "doctor")];
    // Two weeks (this week and next) so there are always future shifts to swap
    people.forEach((person, personIndex) => {
      for (let day = 0; day < 14; day++) {
        // Everyone gets two days off a week, at different points
        if ((day + personIndex) % 7 >= 5) continue;
        const date = addDaysIso(lagosToIso(monday, "12:00"), day).slice(0, 10);
        if (onLeave(person.id, date)) continue;
        ctx.db.shifts.push({
          id: nextId(ctx, "shf"),
          ...stamp(facility.id, daysAgo(ctx, 10, "09:00"), "system"),
          practitionerId: person.id,
          departmentId: person.departmentId ?? dep(facility.id, "gopd"),
          date,
          shiftType: SHIFT_CYCLE[(day + personIndex) % 7],
        });
      }
    });
  }

  // A deliberate conflict: the same nurse double-booked on next week's Wednesday
  const nurse = staffFor(ctx, FAC.ILR, "nurse");
  const wednesday = addDaysIso(lagosToIso(monday, "12:00"), 9).slice(0, 10);
  ctx.db.shifts.push({
    id: nextId(ctx, "shf"),
    ...stamp(FAC.ILR, daysAgo(ctx, 2, "09:00"), "system"),
    practitionerId: nurse.id,
    departmentId: dep(FAC.ILR, "emer"),
    date: wednesday,
    shiftType: "night",
  });

  // Swap requests: pending (colleague to answer), accepted (manager to decide), approved
  const hr = ctx.db.practitioners.find((p) => p.role === "hr-officer")!;
  const swap = (fromId: ID, toId: ID, status: "pending" | "accepted" | "approved", reason: string) => {
    // A future shift on a day the colleague is free. Everyone works 5 shifts a
    // week, so taking it gives the colleague a 6th: the manager sees that warning.
    const shift = ctx.db.shifts.find((s) => s.practitionerId === fromId && s.date > dateFromNow(ctx, 1) && !ctx.db.shifts.some((o) => o.practitionerId === toId && o.date === s.date));
    if (!shift) return;
    const id = nextId(ctx, "swp");
    ctx.db.swapRequests.push({
      id,
      ...stamp(shift.facilityId, daysAgo(ctx, 1, "15:00"), fromId),
      shiftId: shift.id,
      fromPractitionerId: fromId,
      toPractitionerId: toId,
      reason,
      swapStatus: status,
      respondedAt: status === "pending" ? undefined : daysAgo(ctx, 1, "18:10"),
      decidedBy: status === "approved" ? hr.id : undefined,
      decidedAt: status === "approved" ? daysAgo(ctx, 0, "08:40") : undefined,
    });
    // An approved swap has already moved the shift
    if (status === "approved") Object.assign(shift, { practitionerId: toId, swapId: id });
  };
  const ilrNurses = staffList(ctx, FAC.ILR, "nurse");
  if (ilrNurses.length >= 2) swap(ilrNurses[1].id, ilrNurses[0].id, "pending", "Child's school end-of-year event");
  const ilrDoctors = staffList(ctx, FAC.ILR, "doctor");
  if (ilrDoctors.length >= 2) swap(ilrDoctors[1].id, ilrDoctors[0].id, "accepted", "Writing a part 2 exam in Ibadan");
  const lagNurses = staffList(ctx, FAC.LAG, "nurse");
  if (lagNurses.length >= 2) swap(lagNurses[0].id, lagNurses[1].id, "approved", "Hospital appointment");

  // On-call: one doctor or specialist per facility per night, Monday this week
  // to Saturday next week. Next Sunday is left open so there is a gap to fill.
  for (const facility of ctx.db.facilities) {
    const pool = [...staffList(ctx, facility.id, "specialist"), ...staffList(ctx, facility.id, "doctor")];
    if (pool.length === 0) continue;
    for (let day = 0; day < 13; day++) {
      const date = addDaysIso(lagosToIso(monday, "12:00"), day).slice(0, 10);
      // Pick someone not working the night shift that day and not on leave
      const person = [...pool.slice(day % pool.length), ...pool.slice(0, day % pool.length)].find(
        (p) => !onLeave(p.id, date) && !ctx.db.shifts.some((s) => s.practitionerId === p.id && s.date === date && s.shiftType === "night"),
      );
      if (!person) continue;
      ctx.db.onCallSlots.push({
        id: nextId(ctx, "onc"),
        ...stamp(facility.id, daysAgo(ctx, 10, "09:00"), "system"),
        practitionerId: person.id,
        specialty: person.specialty ?? "General medical cover",
        start: lagosToIso(date, "17:00"),
        end: addDaysIso(lagosToIso(date, "08:00"), 1),
      });
    }
  }
}

/** The matching department at another facility, or its general outpatient department. */
function departmentAt(ctx: SeedContext, departmentId: ID | undefined, facilityId: ID): ID {
  const code = departmentId?.split("-").slice(2).join("-");
  const candidate = code ? dep(facilityId, code) : undefined;
  return candidate && ctx.db.departments.some((d) => d.id === candidate) ? candidate : dep(facilityId, "gopd");
}

function seedSchedules(ctx: SeedContext): void {
  const clinicians = ctx.db.practitioners.filter((p) => (p.role === "doctor" || p.role === "specialist") && p.employmentStatus === "active");
  for (const person of clinicians) {
    for (const facilityId of person.facilityIds) {
      // Specialists run clinics two days a week; doctors every weekday
      const days = person.role === "specialist" ? [2, 4] : [1, 2, 3, 4, 5];
      for (const dayOfWeek of days) {
        ctx.db.schedules.push({
          id: nextId(ctx, "sch"),
          resourceType: "Schedule",
          ...stamp(facilityId, daysAgo(ctx, 60, "09:00"), "system"),
          practitionerId: person.id,
          // Same department code at each facility, e.g. "dep-ilr-med" → "dep-lag-med"
          departmentId: departmentAt(ctx, person.departmentId, facilityId),
          dayOfWeek,
          startTime: "08:00",
          endTime: person.role === "specialist" ? "13:00" : "16:00",
          slotMinutes: person.role === "specialist" ? 30 : 15,
        });
      }
    }
  }
}

function seedBedsAndTasks(ctx: SeedContext): void {
  // A couple of beds being cleaned and one out of service
  const free = ctx.db.beds.filter((b) => b.bedStatus === "available");
  const cleaning = [free[1], free[6], free[13]].filter(Boolean);
  cleaning.forEach((bed) => (bed.bedStatus = "cleaning"));
  if (free[9]) free[9].bedStatus = "out-of-service";
  if (free[15]) free[15].bedStatus = "reserved";

  const cleaner = staffFor(ctx, FAC.ILR, "cleaner");
  const porter = staffFor(ctx, FAC.ILR, "porter");
  const wardName = (wardIdValue: ID) => ctx.db.wards.find((w) => w.id === wardIdValue)?.name ?? "Ward";

  const task = (
    facilityId: ID,
    taskType: "cleaning" | "porterage",
    description: string,
    location: string,
    assigneeId: ID | undefined,
    status: "open" | "in-progress" | "done",
    dueTime: string,
  ) => {
    ctx.db.workTasks.push({
      id: nextId(ctx, "tsk"),
      ...stamp(facilityId, daysAgo(ctx, 0, "07:00"), "system"),
      taskType,
      description,
      location,
      assigneeId,
      taskStatus: status,
      dueAt: daysAgo(ctx, 0, dueTime),
    });
  };
  for (const bed of cleaning.filter((b) => b.facilityId === FAC.ILR)) {
    task(FAC.ILR, "cleaning", `Terminal clean of bed ${bed.label} after discharge`, wardName(bed.wardId), cleaner.id, "open", "11:00");
  }
  task(FAC.ILR, "cleaning", "Clean and restock theatre 1 after morning list", "Main theatre", cleaner.id, "in-progress", "13:00");
  task(FAC.ILR, "cleaning", "Mop emergency bay (spill)", "Emergency", cleaner.id, "done", "08:30");
  task(FAC.ILR, "porterage", "Take patient from surgical ward to theatre 1 for appendicectomy", "Surgical ward → Main theatre", porter.id, "open", "13:30");
  task(FAC.ILR, "porterage", "Take blood samples from children's ward to laboratory", "Children's ward → Laboratory", porter.id, "done", "09:00");
  task(FAC.ILR, "porterage", "Wheelchair transfer from female medical ward to radiology for chest X-ray", "Female medical ward → Radiology", porter.id, "open", "14:30");
  task(FAC.LAG, "cleaning", "Daily clean of private suites", "Private suites", undefined, "open", "10:00");
}

function seedAuditHistory(ctx: SeedContext): void {
  const doctor = ctx.db.practitioners.find((p) => p.name.given === "Aisha" && p.role === "doctor")!;
  const admin = ctx.db.practitioners.find((p) => p.role === "group-super-admin")!;
  const frontDesk = staffFor(ctx, FAC.ILR, "front-desk");
  const blessing = ctx.db.patients.find((p) => p.id === STORY.BLESSING)!;

  const event = (
    days: number,
    time: string,
    user: typeof doctor,
    facilityId: ID | null,
    action: "read" | "create" | "update" | "break-glass" | "sign-in" | "export",
    resourceType: string,
    summary: string,
    extra: { patientId?: ID; resourceId?: ID; reason?: string; breakGlass?: boolean } = {},
  ) => {
    ctx.db.auditEvents.push({
      id: nextId(ctx, "aud"),
      at: daysAgo(ctx, days, time),
      userId: user.id,
      role: user.role,
      facilityId,
      action,
      resourceType,
      summary,
      breakGlass: extra.breakGlass ?? false,
      ...extra,
    });
  };

  event(9, "08:02", admin, null, "sign-in", "Session", "Signed in");
  event(9, "08:10", admin, null, "export", "Report", "Exported monthly revenue report (all facilities)");
  event(5, "02:14", doctor, FAC.ILR, "break-glass", "Patient",
    "Emergency access granted for 4 hours",
    { patientId: blessing.id, resourceId: blessing.id, breakGlass: true, reason: "Patient brought to Ilorin emergency unconscious after a road accident. Need sickle cell history and blood group urgently." });
  event(5, "02:15", doctor, FAC.ILR, "read", "Patient", "Opened patient chart (emergency access)", { patientId: blessing.id, resourceId: blessing.id, breakGlass: true });
  ctx.db.breakGlassGrants.push({
    id: nextId(ctx, "bg"),
    userId: doctor.id,
    patientId: blessing.id,
    reason: "Patient brought to Ilorin emergency unconscious after a road accident. Need sickle cell history and blood group urgently.",
    grantedAt: daysAgo(ctx, 5, "02:14"),
    expiresAt: daysAgo(ctx, 5, "06:14"),
  });

  // Recent ordinary chart activity by the records officer
  ctx.db.patients.slice(10, 18).forEach((patient, i) => {
    event(1, `${pad(9 + Math.floor(i / 2), 2)}:${pad((i * 13) % 60, 2)}`, frontDesk, FAC.ILR, i % 3 === 0 ? "update" : "read", "Patient",
      i % 3 === 0 ? "Updated phone number and address" : "Opened patient chart", { patientId: patient.id, resourceId: patient.id });
  });
}

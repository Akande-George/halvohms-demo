/**
 * Blood bank stock for the two hospitals (the Offa clinic sends patients
 * who need blood to Ilorin). Fixed lists, no random numbers, so the demo
 * always shows the same story:
 * - Ilorin is out of O-negative red cells and low on A-positive (low-stock alerts)
 * - one red cell unit and one platelet unit expire within 3 days, and one
 *   whole blood unit has expired and is still on the shelf (expiry alerts)
 * - three fresh donations wait for screening
 * - one unit is crossmatched for a patient on the ward
 * - two units were discarded (a reactive screen and an expired bag)
 */
import type { BloodComponent, BloodGroup, BloodUnit, BloodUnitStatus, ID } from "@/lib/types";
import { bloodComponent } from "@/lib/codes/blood";
import { addDaysIso } from "@/lib/utils/time";
import { daysAgo, nextId, stamp, type SeedContext } from "./context";
import { FAC } from "./organisation";
import { staffFor } from "./clinical-helpers";

/** [group, component, days since collection, status] */
type Row = [BloodGroup, BloodComponent, number, BloodUnitStatus];

const SHELF: Record<ID, Row[]> = {
  [FAC.ILR]: [
    ["O+", "packed-red-cells", 3, "available"],
    ["O+", "packed-red-cells", 8, "available"],
    ["O+", "packed-red-cells", 12, "available"],
    ["O+", "packed-red-cells", 20, "available"],
    ["O+", "packed-red-cells", 40, "available"], // expires in 2 days
    ["A+", "packed-red-cells", 9, "available"], // only one: low stock
    ["B+", "packed-red-cells", 6, "available"],
    ["B+", "packed-red-cells", 15, "available"],
    ["B+", "packed-red-cells", 22, "available"],
    ["AB+", "packed-red-cells", 11, "available"],
    ["A-", "packed-red-cells", 14, "available"],
    ["B-", "packed-red-cells", 18, "available"],
    ["AB-", "packed-red-cells", 25, "available"],
    ["O+", "whole-blood", 10, "available"],
    ["O+", "whole-blood", 36, "available"], // expired yesterday, not yet discarded
    ["O+", "platelets", 3, "available"], // expires in 2 days
    ["A+", "platelets", 1, "available"],
    ["O+", "fresh-frozen-plasma", 30, "available"],
    ["O+", "fresh-frozen-plasma", 64, "available"],
    ["A+", "fresh-frozen-plasma", 45, "available"],
    ["AB+", "fresh-frozen-plasma", 90, "available"],
    ["O+", "cryoprecipitate", 50, "available"],
    ["O+", "packed-red-cells", 5, "reserved"],
    ["O+", "whole-blood", 0, "quarantine"],
    ["A+", "whole-blood", 0, "quarantine"],
    ["B+", "whole-blood", 1, "quarantine"],
    ["B+", "whole-blood", 5, "discarded"], // reactive screen
    ["A+", "packed-red-cells", 44, "discarded"], // expired
  ],
  [FAC.LAG]: [
    ["O+", "packed-red-cells", 4, "available"],
    ["O+", "packed-red-cells", 10, "available"],
    ["O+", "packed-red-cells", 16, "available"],
    ["O+", "packed-red-cells", 27, "available"],
    ["A+", "packed-red-cells", 7, "available"],
    ["A+", "packed-red-cells", 19, "available"],
    ["B+", "packed-red-cells", 8, "available"],
    ["B+", "packed-red-cells", 13, "available"],
    ["O-", "packed-red-cells", 21, "available"],
    ["AB+", "packed-red-cells", 9, "available"],
    ["O+", "fresh-frozen-plasma", 40, "available"],
    ["AB+", "fresh-frozen-plasma", 75, "available"],
    ["O+", "platelets", 2, "available"],
    ["A+", "whole-blood", 0, "quarantine"],
  ],
};

const DONORS: [name: string, phone: string, kind: "voluntary" | "family-replacement"][] = [
  ["Abdulganiyu Olaniyi", "+2348034418720", "family-replacement"],
  ["Chiamaka Obiora", "+2348067721934", "voluntary"],
  ["Babatunde Ajala", "+2348139904417", "family-replacement"],
  ["Hauwa Mohammed", "+2347038812265", "voluntary"],
];

const SUPPLIER: Record<ID, string> = {
  [FAC.ILR]: "National Blood Service Commission, Ilorin centre",
  [FAC.LAG]: "National Blood Service Commission, Lagos centre",
};

/** An Ilorin inpatient who can safely get O+ red cells (RhD positive, or no group recorded yet). */
function wardPatient(ctx: SeedContext) {
  return ctx.db.encounters.find((e) => {
    if (e.facilityId !== FAC.ILR || !e.hospitalisation || e.hospitalisation.dischargedAt) return false;
    const group = ctx.db.patients.find((p) => p.id === e.patientId)?.bloodGroup;
    return !group || group.endsWith("+");
  });
}

export function seedBloodBank(ctx: SeedContext): void {
  for (const [facilityId, rows] of Object.entries(SHELF)) {
    const scientist = staffFor(ctx, facilityId, "lab-scientist");
    const code = ctx.db.facilities.find((f) => f.id === facilityId)!.code.split("-").pop();
    rows.forEach(([bloodGroup, componentId, age, status], i) => {
      const component = bloodComponent(componentId);
      const collectedAt = daysAgo(ctx, age, "08:00");
      const screenedAt = daysAgo(ctx, Math.max(0, age - 1), "10:00");
      // Fresh whole blood comes from donors at the hospital; the rest from the national service
      const donated = componentId === "whole-blood";
      const donor = DONORS[i % DONORS.length];
      const unit: BloodUnit = {
        id: nextId(ctx, "bld"),
        resourceType: "BiologicallyDerivedProduct",
        ...stamp(facilityId, collectedAt, scientist.id),
        unitNumber: `BB-${code}-${String(i + 1).padStart(4, "0")}`,
        bloodGroup,
        component: componentId,
        volumeMl: component.volumeMl,
        collectedAt,
        expiresAt: addDaysIso(collectedAt, component.shelfLifeDays),
        source: donated ? "donation" : "supplier",
        donor: donated ? { name: donor[0], phone: donor[1], kind: donor[2] } : undefined,
        supplier: donated ? undefined : SUPPLIER[facilityId],
        unitStatus: status,
      };
      if (status !== "quarantine") {
        const reactive = status === "discarded" && componentId === "whole-blood";
        unit.screening = { hiv: "non-reactive", hbsag: reactive ? "reactive" : "non-reactive", hcv: "non-reactive", syphilis: "non-reactive", at: screenedAt, by: scientist.id };
      }
      if (status === "discarded") {
        const at = componentId === "whole-blood" ? screenedAt : unit.expiresAt;
        unit.discard = { at, by: scientist.id, reason: componentId === "whole-blood" ? "Reactive screen: Hepatitis B (HBsAg)" : "Expired on the shelf" };
        unit.updatedAt = at;
      }
      if (status === "reserved") {
        const encounter = wardPatient(ctx);
        if (!encounter) {
          unit.unitStatus = "available";
        } else {
          const patient = ctx.db.patients.find((p) => p.id === encounter.patientId)!;
          // The lab grouped the patient when the blood was requested
          patient.bloodGroup ??= "O+";
          const at = daysAgo(ctx, 0, "07:30");
          unit.reservation = { patientId: patient.id, encounterId: encounter.id, at, by: scientist.id, expiresAt: addDaysIso(at, 3) };
          unit.updatedAt = at;
        }
      }
      ctx.db.bloodUnits.push(unit);
    });
  }
}

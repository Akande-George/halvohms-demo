/** Who a handover can be about: inpatients on the wards of this department group, that the poster may open. */
import type { ID } from "@/lib/types";
import { canAccessPatient } from "./access";
import { canPostHandover } from "./messages";
import { parseGroupId } from "./messaging-groups";
import { patientName } from "./patients";
import { activeOnly, findRecord, listRecords } from "./records";
import { requireUser } from "./session";

export interface HandoverPatientChoice {
  id: ID;
  label: string;
}

export function getHandoverPatients(conversationId: ID): HandoverPatientChoice[] {
  const user = requireUser();
  // Only people who can post a handover in this group get a list
  if (!canPostHandover(conversationId)) return [];
  const group = parseGroupId(conversationId);
  if (group?.kind !== "department") return [];
  const choices: HandoverPatientChoice[] = [];
  for (const e of activeOnly(listRecords("encounters"))) {
    if (e.class !== "IMP" || !e.hospitalisation || e.hospitalisation.dischargedAt) continue;
    if (findRecord("wards", e.hospitalisation.wardId)?.departmentId !== group.refId) continue;
    const patient = findRecord("patients", e.patientId);
    // Same rule postHandover applies, so the list never offers a patient it would refuse
    if (!patient || !canAccessPatient(user, patient) || choices.some((c) => c.id === patient.id)) continue;
    const mrn = patient.mrns.find((m) => user.facilityIds.includes(m.facilityId))?.mrn ?? patient.mrns[0]?.mrn ?? "";
    choices.push({ id: patient.id, label: `${patientName(patient)} (${mrn})` });
  }
  return choices.sort((a, b) => a.label.localeCompare(b.label));
}

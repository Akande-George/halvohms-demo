/**
 * Who is in which chat group, and who can an announcement reach.
 *
 * Group chats are not stored. Their ids are worked out from the department or
 * facility ("conv-dep-…", "conv-fac-…", "conv-heads-…"), and the members are
 * worked out from the staff list each time, so a new joiner is in the right
 * groups straight away.
 */
import type { Audience, ConversationKind, ID, Practitioner } from "@/lib/types";
import { can, isMedicalDirector } from "@/lib/permissions";
import { activeOnly, listRecords } from "./records";
import { headedDepartments } from "./teams";

type GroupKind = Exclude<ConversationKind, "direct">;

const PREFIX: Record<GroupKind, string> = { department: "conv-dep-", facility: "conv-fac-", heads: "conv-heads-" };

export function groupId(kind: GroupKind, id: ID): ID {
  return `${PREFIX[kind]}${id}`;
}

/** Reads a group id back into its kind and the department or facility it belongs to. */
export function parseGroupId(conversationId: ID): { kind: GroupKind; refId: ID } | null {
  for (const kind of Object.keys(PREFIX) as GroupKind[]) {
    if (conversationId.startsWith(PREFIX[kind])) return { kind, refId: conversationId.slice(PREFIX[kind].length) };
  }
  return null;
}

/** Cleaners, porters and HMO reps have no chat: their role has no "messages" view. */
export function canMessage(p: Practitioner): boolean {
  return can(p, "messages", "view");
}

function activeStaff(): Practitioner[] {
  return activeOnly(listRecords("practitioners")).filter((p) => p.employmentStatus === "active");
}

export function departmentMembers(departmentId: ID): Practitioner[] {
  const head = activeOnly(listRecords("departments")).find((d) => d.id === departmentId)?.headId;
  return activeStaff().filter((p) => canMessage(p) && (p.departmentId === departmentId || p.id === head));
}

export function facilityMembers(facilityId: ID): Practitioner[] {
  return activeStaff().filter((p) => canMessage(p) && p.facilityIds.includes(facilityId));
}

/** Works at this facility and leads something there: a department, a role, the hospital or its medical side. */
export function isHeadAt(p: Practitioner, facilityId: ID): boolean {
  if (!p.facilityIds.includes(facilityId)) return false;
  const headsDepartment = activeOnly(listRecords("departments")).some((d) => d.facilityId === facilityId && d.headId === p.id);
  return headsDepartment || p.accessLevel === "head" || (isMedicalDirector(p) && p.medicalDirectorOf === facilityId) || p.role === "facility-admin";
}

/** Group super admins can read and post in any heads group, but are not listed as members. */
export function headsMembers(facilityId: ID): Practitioner[] {
  return facilityMembers(facilityId).filter((p) => p.role !== "group-super-admin" && isHeadAt(p, facilityId));
}

export function groupMembers(conversationId: ID): Practitioner[] {
  const g = parseGroupId(conversationId);
  if (!g) return [];
  if (g.kind === "department") return departmentMembers(g.refId);
  if (g.kind === "facility") return facilityMembers(g.refId);
  return headsMembers(g.refId);
}

export function isInGroup(p: Practitioner, conversationId: ID): boolean {
  const g = parseGroupId(conversationId);
  if (g?.kind === "heads" && p.role === "group-super-admin") return true;
  return groupMembers(conversationId).some((m) => m.id === p.id);
}

/** Who a notice reaches. An urgent notice also reaches cleaners and porters there; HMO reps never. */
export function audienceMembers(a: Audience, opts: { urgent: boolean }): Practitioner[] {
  let people: Practitioner[];
  if (a.scope === "group") people = activeStaff().filter(canMessage);
  else if (a.scope === "facility") people = facilityMembers(a.facilityId);
  else people = departmentMembers(a.departmentId);

  if (opts.urgent) {
    const tasksStaff = activeStaff().filter((p) => {
      if (p.role !== "cleaner" && p.role !== "porter") return false;
      if (a.scope === "group") return true;
      if (a.scope === "facility") return p.facilityIds.includes(a.facilityId);
      return p.departmentId === a.departmentId;
    });
    people = [...people, ...tasksStaff];
  }
  return people.filter((p) => p.role !== "hmo-rep");
}

/** Where this person may post a notice. Group admins: everywhere. Admins and the Medical Director: their facility and its departments. Heads: their own area. */
export function announceTargets(p: Practitioner): Audience[] {
  const out: Audience[] = [];
  const departments = activeOnly(listRecords("departments"));
  const wholeFacility = (facilityId: ID) => {
    out.push({ scope: "facility", facilityId });
    for (const d of departments.filter((x) => x.facilityId === facilityId)) out.push({ scope: "department", facilityId, departmentId: d.id });
  };

  if (p.role === "group-super-admin") {
    out.push({ scope: "group" });
    for (const f of activeOnly(listRecords("facilities"))) wholeFacility(f.id);
  } else if (p.role === "facility-admin") {
    p.facilityIds.forEach(wholeFacility);
  } else if (isMedicalDirector(p) && p.facilityIds.includes(p.medicalDirectorOf!)) {
    wholeFacility(p.medicalDirectorOf!);
  } else if (p.accessLevel === "head") {
    // A role head (for example the Matron) can notify their facilities
    p.facilityIds.forEach((facilityId) => out.push({ scope: "facility", facilityId }));
  }
  // Heads of a department can notify that department
  if (p.role !== "group-super-admin") {
    for (const id of headedDepartments(p.id)) {
      const d = departments.find((x) => x.id === id);
      if (d) out.push({ scope: "department", facilityId: d.facilityId, departmentId: d.id });
    }
  }

  const seen = new Set<string>();
  return out.filter((a) => {
    const key = JSON.stringify(a);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

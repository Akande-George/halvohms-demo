/**
 * Referring a patient to a hospital outside the group, and the details a
 * printed referral letter needs (who it is to, how urgent, why).
 *
 * An outside hospital has no record in our system, so its name and contact
 * details are kept on the referral itself (FHIR ServiceRequest). The letter
 * is printed for the patient to carry, or emailed to the hospital.
 */
import { z } from "zod";
import type { ID, RequestPriority, ServiceRequest } from "@/lib/types";
import { findExternalHospital } from "@/lib/codes/external-hospitals";
import { nowIso } from "@/lib/utils/time";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { assertCan } from "./access";
import { logAudit } from "./audit";
import { loadEncounter } from "./encounters";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords } from "./records";

const optionalText = z.string().trim().max(200).optional().transform((v) => v || undefined);

export const externalReferralSchema = z
  .object({
    /** From the list of known hospitals; leave empty to type the hospital in */
    directoryId: z.string().optional(),
    name: z.string().trim().min(3, "Enter the hospital's name").max(120),
    city: z.string().trim().min(2, "Enter the town or city").max(80),
    state: optionalText,
    address: optionalText,
    phone: z
      .string()
      .trim()
      .regex(/^(\+?234|0)[0-9 ]{9,13}$/, "Use a Nigerian number, for example 0803 123 4567")
      .optional()
      .or(z.literal("").transform(() => undefined)),
    email: z.string().trim().email("Enter a valid email address").optional().or(z.literal("").transform(() => undefined)),
    method: z.enum(["print", "email"]),
  })
  .refine((v) => v.method !== "email" || !!v.email, { path: ["email"], message: "Give the hospital's email address to send it by email" });

export type ExternalReferralInput = z.input<typeof externalReferralSchema>;

/**
 * Refer the patient to a hospital outside the group. Creates the referral
 * and its letter. Nothing appears in any of our inboxes: the letter travels
 * with the patient (printed) or by email.
 */
export function referExternally(encounterId: ID, input: ExternalReferralInput, reason: string, letter: string, priority: RequestPriority = "routine"): { referral: ServiceRequest; letterId: ID } {
  const user = assertCan("encounters", "update");
  const encounter = loadEncounter(encounterId);
  if (richTextLength(reason) < 5) throw new RuleError("Give the reason for referral.");
  const target = externalReferralSchema.parse(input);
  const known = target.directoryId ? findExternalHospital(target.directoryId) : undefined;

  const referral = insertRecord(
    "serviceRequests",
    {
      resourceType: "ServiceRequest",
      facilityId: encounter.facilityId,
      patientId: encounter.patientId,
      encounterId,
      category: "referral",
      code: { system: "LOCAL", code: "REFER-EXT", display: `Referral to ${target.name}` },
      priority,
      // Sent: no one in the group has to receive it
      stage: "authorised",
      requesterId: user.id,
      requestedAt: nowIso(),
      clinicalNote: reason.trim(),
      externalTarget: { name: target.name, city: target.city, state: target.state ?? known?.state, address: target.address, phone: target.phone, email: target.email, directoryId: known?.id },
      referralDelivery: { method: target.method, sentTo: target.method === "email" ? target.email : undefined, at: nowIso(), by: user.id },
    },
    user.id,
    "sr",
  );
  const doc = insertRecord(
    "documents",
    { resourceType: "DocumentReference", facilityId: encounter.facilityId, patientId: encounter.patientId, encounterId, title: `Referral letter to ${target.name}`, kind: "referral-letter", body: letter, serviceRequestId: referral.id },
    user.id,
    "doc",
  );
  const how = target.method === "email" ? `emailed to ${target.email}` : "printed for the patient";
  logAudit({ action: "create", resourceType: "ServiceRequest", resourceId: referral.id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Referred outside the group to ${target.name}, ${target.city} (${how}): ${richTextToPlain(reason)}` });
  return { referral, letterId: doc.id };
}

/** The letter saved with a referral, so it can be printed straight after sending. */
export function getReferralLetterId(referralId: ID): ID | undefined {
  return activeOnly(listRecords("documents")).find((d) => d.serviceRequestId === referralId && d.kind === "referral-letter")?.id;
}

/** What the printed letter shows about the referral. */
export interface ReferralPrintInfo {
  to: string;
  /** Address, phone and email, for outside hospitals */
  toLines: string[];
  outsideGroup: boolean;
  priority: RequestPriority;
  reason?: string;
  delivery?: ServiceRequest["referralDelivery"];
}

/** Who a referral is addressed to, for the printed letter. */
export function referralPrintInfo(referralId: ID): ReferralPrintInfo {
  const referral = findRecord("serviceRequests", referralId);
  if (!referral || referral.category !== "referral") throw new NotFoundError("Referral", referralId);
  const ext = referral.externalTarget;
  if (ext) {
    const lines = [ext.address, [ext.city, ext.state].filter(Boolean).join(", "), ext.phone && `Tel ${ext.phone}`, ext.email].filter((l): l is string => !!l);
    return { to: ext.name, toLines: lines, outsideGroup: true, priority: referral.priority, reason: referral.clinicalNote, delivery: referral.referralDelivery };
  }
  const facility = referral.targetFacilityId ? findRecord("facilities", referral.targetFacilityId) : undefined;
  const department = referral.targetDepartmentId ? findRecord("departments", referral.targetDepartmentId) : undefined;
  const to = department ? `${department.name}, ${findRecord("facilities", referral.facilityId)?.name ?? ""}` : (facility?.name ?? referral.code.display);
  const toLines = facility ? [`${facility.address.line}, ${facility.address.city}, ${facility.address.state}`, facility.phone].filter(Boolean) : [];
  return { to, toLines, outsideGroup: false, priority: referral.priority, reason: referral.clinicalNote };
}

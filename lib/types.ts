/**
 * Data model for the HMS demo.
 *
 * Shapes follow HL7 FHIR R4 resource names and fields where one exists
 * (Patient, Practitioner, Encounter, Observation ...). Where FHIR has no
 * simple match (beds, rosters, invoices) we use plain names and note the
 * closest FHIR resource in a comment.
 *
 * House rules that apply to every record:
 *  - Times are UTC ISO strings. Display in Africa/Lagos (see lib/utils/time.ts).
 *  - Money is integer kobo (₦1 = 100 kobo). Display as naira.
 *  - Clinical data is never deleted. Use `recordStatus` instead.
 */

// ─── Small building blocks ──────────────────────────────────────────────

export type ID = string;
/** UTC timestamp, e.g. "2026-12-06T09:30:00.000Z" */
export type ISODateTime = string;
/** Calendar date, e.g. "1987-04-12" */
export type ISODate = string;
/** Money in kobo. ₦2,500 is stored as 250000. */
export type Kobo = number;

/** A facility id, or "all" for the consolidated group view. */
export type FacilityScope = ID | "all";

/** Lifecycle of a stored record. We never hard delete. */
export type RecordStatus = "active" | "entered-in-error" | "archived";

/** Fields every stored record carries. */
export interface BaseRecord {
  id: ID;
  /** Facility that owns the record. `null` only for group-level records (organisation, HMOs, plans). */
  facilityId: ID | null;
  recordStatus: RecordStatus;
  createdBy: ID;
  createdAt: ISODateTime;
  updatedBy: ID;
  updatedAt: ISODateTime;
}

/** Code systems used in Coding.system */
/** CVX is the CDC vaccine code list that FHIR Immunization uses. */
export type CodeSystem = "ICD-10" | "LOINC" | "ATC" | "CPT" | "ICD-10-PCS" | "UCUM" | "CVX" | "LOCAL";

/** FHIR Coding: a code plus its human-readable text. */
export interface Coding {
  system: CodeSystem;
  code: string;
  display: string;
}

/** FHIR Quantity, with a UCUM unit code. */
export interface Quantity {
  value: number;
  /** UCUM unit code, e.g. "mg/dL", "10*3/uL" */
  unit: string;
}

export interface HumanName {
  prefix?: string;
  given: string;
  middle?: string;
  family: string;
}

export interface Address {
  line: string;
  city: string;
  lga?: string;
  state: string;
  country: "NG";
}

export type Gender = "male" | "female" | "other" | "unknown";

// ─── Organisation and facility hierarchy ────────────────────────────────
// Organisation > Facility (can nest) > Department > Ward > Room > Bed

/**
 * The hospital the demo is set up for. The visitor types the name on the
 * start page; every facility, MPI id and staff number is built from it.
 */
export interface HospitalProfile {
  /** e.g. "Lagoon Hospitals" */
  name: string;
  /** 2 to 4 capital letters used in codes, e.g. "LH" → facility code "LH-ILR" */
  code: string;
}

/** FHIR Organization. The hospital group itself. */
export interface Organisation extends BaseRecord {
  resourceType: "Organization";
  name: string;
  shortName: string;
  /** Short code used as the prefix of facility codes, MPI ids and staff numbers */
  code: string;
  address: Address;
  phone: string;
  email: string;
}

export type FacilityType = "main-hospital" | "sub-hospital" | "clinic" | "laboratory" | "diagnostic-centre";
export type CareLevel = "primary" | "secondary" | "tertiary";

/** A hospital, branch, clinic or lab. FHIR Location (type=facility) + Organization.partOf. */
export interface Facility extends BaseRecord {
  resourceType: "Location";
  organisationId: ID;
  /** Parent facility, so sub hospitals sit under a main hospital and clinics under a sub hospital. */
  parentFacilityId: ID | null;
  /** Short internal code, e.g. "HLV-ILR" */
  code: string;
  /** Nigeria Health Facility Registry ID */
  nhfrId: string;
  name: string;
  type: FacilityType;
  level: CareLevel;
  address: Address;
  phone: string;
  active: boolean;
  /** Has a staff and visitor cafeteria with a kitchen that also feeds the wards */
  hasCafeteria?: boolean;
}

/** FHIR Organization (type=dept) inside a facility. */
export interface Department extends BaseRecord {
  facilityId: ID;
  name: string;
  code: string;
  kind: "clinical" | "diagnostic" | "support" | "administrative";
  /** Head of department (a Practitioner). They get the "head" access level. */
  headId?: ID;
}

export type WardType = "general" | "maternity" | "paediatric" | "surgical" | "icu" | "private";

/** FHIR Location (physicalType=wa). */
export interface Ward extends BaseRecord {
  facilityId: ID;
  departmentId: ID;
  name: string;
  type: WardType;
  gender: "male" | "female" | "mixed";
  /** Daily bed charge */
  dailyRateKobo: Kobo;
}

/** FHIR Location (physicalType=ro). */
export interface Room extends BaseRecord {
  facilityId: ID;
  wardId: ID;
  name: string;
}

export type BedStatus = "available" | "occupied" | "cleaning" | "reserved" | "out-of-service";

/** FHIR Location (physicalType=bd). */
export interface Bed extends BaseRecord {
  facilityId: ID;
  wardId: ID;
  roomId: ID;
  label: string;
  bedStatus: BedStatus;
  patientId: ID | null;
  encounterId: ID | null;
}

// ─── Roles and staff ────────────────────────────────────────────────────

export type RoleId =
  | "group-super-admin"
  | "facility-admin"
  | "administrator"
  | "doctor"
  | "specialist"
  | "nurse"
  | "pharmacist"
  | "lab-scientist"
  | "radiographer"
  | "front-desk"
  | "cashier"
  | "hr-officer"
  | "hmo-rep"
  | "store-officer"
  | "theatre-coordinator"
  | "catering-officer"
  | "quality-officer"
  | "dispatcher"
  | "paramedic"
  | "emt"
  | "ambulance-driver"
  | "mortuary-attendant"
  | "cleaner"
  | "porter";

/** Professional regulators in Nigeria. RRBN registers radiographers. */
export type Regulator = "MDCN" | "NMCN" | "PCN" | "MLSCN" | "RRBN";

export interface ProfessionalLicence {
  number: string;
  regulator: Regulator;
  issuedDate: ISODate;
  expiryDate: ISODate;
}

/**
 * FHIR Practitioner (+ PractitionerRole). Used for every staff member,
 * clinical or not, because each one is also a user of the system.
 */
export type AccessLevel = "staff" | "senior" | "head";

/**
 * Which front desk a front desk officer works at.
 * - outpatient: the main front desk. Posts patients to any department.
 * - departmental: a desk inside one department (e.g. the antenatal clinic).
 *   Posts patients to that department only (the officer's departmentId).
 * Neither kind picks the doctor: they send the patient to the nurses, and
 * a nurse or doctor assigns the doctor later.
 */
export type FrontDeskType = "outpatient" | "departmental";

/**
 * Doctors are attending (fully trained, practise on their own) or resident
 * (in training, supervised). A resident's discharge summaries, and operations
 * they lead as surgeon, wait for their supervising attending to co-sign.
 * Interns (house officers) are supervised the same way as residents.
 */
export type DoctorGrade = "attending" | "resident";

/** A co-signature an attending owes on a resident's work. */
export interface CoSignature {
  /** The attending who must sign */
  supervisorId: ID;
  /** The resident whose work it is */
  residentId: ID;
  status: "pending" | "signed";
  signedAt?: ISODateTime;
}

export interface Practitioner extends BaseRecord {
  resourceType: "Practitioner";
  /** Staff number, e.g. "HLV-0012" */
  staffNumber: string;
  name: HumanName;
  gender: Gender;
  phone: string;
  email: string;
  role: RoleId;
  /**
   * Seniority within the role. "staff" is the default. A senior or head gets
   * extra permissions on top of the role (see LEVEL_EXTRAS in permissions.ts),
   * for example a Matron (head nurse) approves nurses' leave and runs the rota.
   */
  accessLevel?: AccessLevel;
  /** Job title shown in the UI, e.g. "Consultant obstetrician" */
  title: string;
  specialty?: string;
  /** Facilities this person may work in. Group super admins list every facility. */
  facilityIds: ID[];
  departmentId?: ID;
  /** Front desk officers only. Missing means "outpatient". */
  deskType?: FrontDeskType;
  /** Doctors only. Missing means "attending"; specialists are always attending. */
  grade?: DoctorGrade;
  /** Residents only: the attending who supervises them and co-signs their work */
  supervisorId?: ID;
  /**
   * Doctors and consultants only: the facility this person is Medical Director
   * of. Each facility has at most one. A doctor without it is a Medical Officer.
   */
  medicalDirectorOf?: ID;
  licence?: ProfessionalLicence;
  /** Clinicians must have two-factor sign-in. */
  twoFactorEnabled: boolean;
  /** For HMO reps: the payer they work for. They only see that payer's data. */
  payerId?: ID;
  employmentStatus: "active" | "on-leave" | "suspended" | "exited";
  hireDate: ISODate;
  /** Demo only: the account the role picker signs in as for this role */
  demoAccount?: boolean;
  /** Demo only: an extra role-picker sign-in at a different access level (e.g. a staff nurse next to the Matron) */
  demoVariant?: boolean;
}

// ─── Patients and the master patient index ─────────────────────────────

/** Per-facility medical record number. One patient can have several. */
export interface FacilityMrn {
  facilityId: ID;
  mrn: string;
  assignedAt: ISODateTime;
}

export interface AllergyIntolerance {
  id: ID;
  substance: string;
  /** ATC code or ATC group prefix (e.g. "J01C" for penicillins) when the allergy is to a medicine */
  atcCode?: string;
  reaction: string;
  severity: "mild" | "moderate" | "severe";
  recordedAt: ISODateTime;
}

export interface NextOfKin {
  name: string;
  relationship: string;
  phone: string;
}

/** FHIR Patient. `facilityId` is the facility that first registered them. */
export interface Patient extends BaseRecord {
  resourceType: "Patient";
  /** Group-wide master patient index id. One person, one MPI id. */
  mpiId: string;
  mrns: FacilityMrn[];
  name: HumanName;
  gender: Gender;
  birthDate: ISODate;
  phone: string;
  email?: string;
  /** National Identification Number */
  nin?: string;
  address: Address;
  maritalStatus: "single" | "married" | "divorced" | "widowed" | "unknown";
  occupation?: string;
  bloodGroup?: BloodGroup;
  genotype?: "AA" | "AS" | "AC" | "SS" | "SC";
  allergies: AllergyIntolerance[];
  nextOfKin?: NextOfKin;
  active: boolean;
  /** Set when this record was merged into another after a duplicate check */
  mergedIntoId?: ID;
  /** Babies born here: the mother's patient id (FHIR RelatedPerson, relationship MTH) */
  motherId?: ID;
  /** Set when a doctor records the death (FHIR Patient.deceasedDateTime) */
  deceased?: { at: ISODateTime; deathRecordId: ID };
}

// ─── Privacy (Nigeria Data Protection Act 2023) ─────────────────────────

export type ConsentPurpose =
  | "treatment"
  | "share-with-hmo"
  | "share-across-facilities"
  | "sms-reminders"
  | "research";

/** FHIR Consent */
export interface Consent extends BaseRecord {
  resourceType: "Consent";
  patientId: ID;
  purpose: ConsentPurpose;
  consentStatus: "active" | "withdrawn";
  method: "written" | "verbal" | "digital";
  givenAt: ISODateTime;
  withdrawnAt?: ISODateTime;
  witnessId?: ID;
  expiresAt?: ISODateTime;
}

// ─── Appointments, schedules and encounters ─────────────────────────────

export type AppointmentStatus = "booked" | "arrived" | "checked-in" | "fulfilled" | "cancelled" | "noshow";

/** FHIR Appointment */
export interface Appointment extends BaseRecord {
  resourceType: "Appointment";
  facilityId: ID;
  patientId: ID;
  /** The doctor. Empty until a nurse or doctor assigns one (front desk never does). */
  practitionerId?: ID;
  departmentId: ID;
  start: ISODateTime;
  end: ISODateTime;
  appointmentStatus: AppointmentStatus;
  reason: string;
  /** Queue number given at check-in */
  queueNumber?: number;
  encounterId?: ID;
}

/** FHIR Schedule: when a practitioner runs a clinic. */
export interface Schedule extends BaseRecord {
  resourceType: "Schedule";
  facilityId: ID;
  practitionerId: ID;
  departmentId: ID;
  /** 0 = Sunday ... 6 = Saturday */
  dayOfWeek: number;
  /** Local Lagos time, "08:00" */
  startTime: string;
  endTime: string;
  slotMinutes: number;
}

export type EncounterClass = "AMB" | "EMER" | "IMP";
export type EncounterStatus = "planned" | "arrived" | "triaged" | "in-progress" | "finished" | "cancelled";

export interface SoapNote {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
}

export interface Hospitalisation {
  wardId: ID;
  bedId: ID;
  admittedAt: ISODateTime;
  admittedBy: ID;
  admissionReason: string;
  dischargedAt?: ISODateTime;
  dischargedBy?: ID;
  dischargeSummary?: string;
  dischargeDisposition?: "home" | "referred" | "against-advice" | "died";
}

/** FHIR Encounter: one visit or admission. */
export interface Encounter extends BaseRecord {
  resourceType: "Encounter";
  facilityId: ID;
  patientId: ID;
  /** The doctor seeing the patient. Empty while the visit waits for one. */
  practitionerId?: ID;
  departmentId: ID;
  class: EncounterClass;
  encounterStatus: EncounterStatus;
  periodStart: ISODateTime;
  periodEnd?: ISODateTime;
  reason: string;
  appointmentId?: ID;
  soap?: SoapNote;
  hospitalisation?: Hospitalisation;
  /** Coverage used to pay for this visit, if any */
  coverageId?: ID;
}

// ─── Clinical findings ──────────────────────────────────────────────────

/** HL7 abnormal flags: normal, high, low, critical high, critical low, abnormal. */
export type Interpretation = "N" | "H" | "L" | "HH" | "LL" | "A";

export interface ReferenceRange {
  low?: number;
  high?: number;
  text?: string;
}

/** FHIR Observation: one vital sign or lab result. */
export interface Observation extends BaseRecord {
  resourceType: "Observation";
  facilityId: ID;
  patientId: ID;
  encounterId?: ID;
  category: "vital-signs" | "laboratory" | "imaging";
  /** LOINC code */
  code: Coding;
  valueQuantity?: Quantity;
  valueString?: string;
  referenceRange?: ReferenceRange;
  interpretation?: Interpretation;
  observationStatus: "preliminary" | "final" | "amended";
  effectiveAt: ISODateTime;
  performerId: ID;
  /** Lab request that produced this result */
  serviceRequestId?: ID;
}

/** FHIR Condition: a diagnosis, coded in ICD-10. */
export interface Condition extends BaseRecord {
  resourceType: "Condition";
  facilityId: ID;
  patientId: ID;
  encounterId?: ID;
  /** ICD-10 code */
  code: Coding;
  clinicalStatus: "active" | "resolved" | "inactive";
  verificationStatus: "provisional" | "confirmed" | "refuted";
  onsetDate?: ISODate;
  recorderId: ID;
  note?: string;
}

/** Nursing note on an admitted patient. Closest FHIR match: Observation/ClinicalImpression narrative. */
export interface NursingNote extends BaseRecord {
  facilityId: ID;
  patientId: ID;
  encounterId: ID;
  authorId: ID;
  writtenAt: ISODateTime;
  shift: "morning" | "afternoon" | "night";
  text: string;
}

/** Who should do a job from the ward round. */
export type RoundJobOwner = "doctor" | "nurse" | "pharmacist" | "lab" | "physiotherapy" | "dietitian" | "social-work";

/** A job agreed on the ward round, ticked off by the team during the day. */
export interface RoundJob {
  id: ID;
  text: string;
  owner: RoundJobOwner;
  urgent: boolean;
  done: boolean;
  doneBy?: ID;
  doneAt?: ISODateTime;
}

/** The ward round safety checklist. true = reviewed and fine, false = needs action. */
export interface RoundChecklist {
  vte: boolean;
  antibiotics: boolean;
  lines: boolean;
  fluids: boolean;
  nutrition: boolean;
  pain: boolean;
  mobility: boolean;
  pressureAreas: boolean;
}

export type EscalationPlan = "full" | "ward-based" | "dnacpr";
export type RoundDecision = "continue" | "step-up" | "discharge-soon" | "discharge-today";

/**
 * One patient's review on a ward round. FHIR ClinicalImpression (status
 * completed), linked to the admission. Never deleted; mistakes are marked
 * entered-in-error.
 */
export interface WardRoundReview extends BaseRecord {
  resourceType: "ClinicalImpression";
  facilityId: ID;
  patientId: ID;
  encounterId: ID;
  wardId: ID;
  /** Lagos date of the round, e.g. "2026-12-07" */
  roundDate: ISODate;
  reviewedAt: ISODateTime;
  leadId: ID;
  /** Others present: nurse in charge, pharmacist, students */
  teamIds: ID[];
  /** S: how the patient says they are; overnight events */
  progress: string;
  /** O: examination findings */
  examination: string;
  /** A: the clinical impression */
  impression: string;
  /** P: the plan */
  plan: string;
  checklist: RoundChecklist;
  escalation: EscalationPlan;
  decision: RoundDecision;
  expectedDischarge?: ISODate;
  /** NEWS2 at the time of review, for the record */
  news2?: number;
  jobs: RoundJob[];
}

/** FHIR DocumentReference: referral letters, consent forms, discharge summaries. */
export interface DocumentReference extends BaseRecord {
  resourceType: "DocumentReference";
  facilityId: ID;
  patientId: ID;
  encounterId?: ID;
  title: string;
  kind: DocumentKind;
  /** The letter's text, or a short description of an uploaded file */
  body: string;
  /** An uploaded file (scan, photo or PDF). The demo keeps it in the browser as a data URL. */
  attachment?: DocumentAttachment;
  /** Written by a resident: waits for the supervising attending to co-sign before it can be printed */
  cosign?: CoSignature;
  /** The order this letter belongs to, e.g. the referral a referral letter goes with (FHIR basedOn) */
  serviceRequestId?: ID;
}

export type DocumentKind = "referral-letter" | "consent-form" | "discharge-summary" | "ambulance-handover" | "death-certificate" | "medical-report" | "sick-note" | "external-result" | "scan" | "other";

export interface DocumentAttachment {
  fileName: string;
  /** MIME type, e.g. application/pdf */
  contentType: string;
  sizeBytes: number;
  /** data: URL. A real backend would keep the file in object storage and store a link here. */
  dataUrl: string;
}

// ─── Orders (lab, imaging, procedures, referrals) ───────────────────────

export type ServiceCategory = "laboratory" | "imaging" | "procedure" | "referral";
export type RequestPriority = "routine" | "urgent" | "stat";

/** Where a lab or imaging request is in its workflow. */
export type OrderStage = "ordered" | "sample-collected" | "in-progress" | "resulted" | "authorised" | "cancelled";

export interface SpecimenInfo {
  type: string;
  barcode: string;
  collectedAt: ISODateTime;
  collectedBy: ID;
}

/** DICOM-ready identifiers so a real PACS can be plugged in later. */
export interface ImagingStudyRef {
  modality: "CR" | "US" | "CT" | "MR" | "MG" | "XA";
  accessionNumber: string;
  /** DICOM Study Instance UID, filled when the study is acquired */
  studyInstanceUid?: string;
  /** Link to the PACS viewer, later */
  pacsViewerUrl?: string;
}

/** FHIR ServiceRequest */
export interface ServiceRequest extends BaseRecord {
  resourceType: "ServiceRequest";
  facilityId: ID;
  patientId: ID;
  encounterId?: ID;
  category: ServiceCategory;
  /** LOINC for lab, local/CPT for imaging and procedures */
  code: Coding;
  priority: RequestPriority;
  stage: OrderStage;
  requesterId: ID;
  requestedAt: ISODateTime;
  clinicalNote?: string;
  specimen?: SpecimenInfo;
  /** Samples the lab turned down (e.g. haemolysed); a new sample is then needed */
  sampleRejections?: { reason: string; at: ISODateTime; by: ID }[];
  imaging?: ImagingStudyRef;
  /** For referrals: the facility the patient is sent to */
  targetFacilityId?: ID;
  /** For referrals inside the same facility: the department the patient is sent to */
  targetDepartmentId?: ID;
  /** For department referrals: the new visit opened in that department's queue */
  targetEncounterId?: ID;
  /** A quick test recorded at the bedside, not sent to the lab */
  pointOfCare?: boolean;
  /** For referrals to a hospital outside the group: where the patient is sent */
  externalTarget?: ExternalReferralTarget;
  /** How the referral letter left the building (outside hospitals only) */
  referralDelivery?: ReferralDelivery;
  /** Invoice the charge for this order went on */
  invoiceId?: ID;
}

/** A hospital outside the group. Kept on the referral itself, since it has no record in our system. */
export interface ExternalReferralTarget {
  name: string;
  city: string;
  state?: string;
  address?: string;
  phone?: string;
  email?: string;
  /** Nigeria Health Facility Registry ID, when known */
  nhfrId?: string;
  /** Set when picked from the list of known hospitals (lib/codes/external-hospitals.ts) */
  directoryId?: string;
}

export interface ReferralDelivery {
  /** "print": the letter is printed and handed to the patient. "email": sent to the hospital's email address. */
  method: "print" | "email";
  /** The email address, for "email" */
  sentTo?: string;
  at: ISODateTime;
  by: ID;
}

/** FHIR DiagnosticReport: the signed-off result of a ServiceRequest. */
export interface DiagnosticReport extends BaseRecord {
  resourceType: "DiagnosticReport";
  facilityId: ID;
  patientId: ID;
  serviceRequestId: ID;
  category: "laboratory" | "imaging";
  code: Coding;
  reportStatus: "preliminary" | "final" | "amended";
  resultObservationIds: ID[];
  conclusion?: string;
  performerId: ID;
  authorisedBy?: ID;
  authorisedAt?: ISODateTime;
  imaging?: ImagingStudyRef;
  /** Critical values must be phoned to the clinician before sign-off */
  criticalCall?: { calledTo: string; note: string; at: ISODateTime; by: ID };
}

// ─── Medicines ──────────────────────────────────────────────────────────

export type DoseForm =
  | "tablet"
  | "capsule"
  | "syrup"
  | "suspension"
  | "injection"
  | "infusion"
  | "inhaler"
  | "cream"
  | "suppository"
  | "sachet"
  | "drops";

export type Route = "oral" | "IV" | "IM" | "SC" | "topical" | "inhaled" | "rectal" | "vaginal" | "ophthalmic";

/** A drug in the formulary. FHIR Medication. Generic name first. */
export interface Drug {
  id: ID;
  genericName: string;
  brandNames: string[];
  /** WHO ATC code */
  atcCode: string;
  strength: string;
  form: DoseForm;
  route: Route;
  /** What one stock unit is, e.g. "tablet", "vial", "bottle", "pack of 24" */
  unit: string;
  defaultFrequency: string;
  priceKobo: Kobo;
  reorderLevel: number;
  controlled: boolean;
}

/** A drug in the group's catalogue, stored so admins can add, edit and archive drugs. FHIR Medication. */
export interface CatalogueDrug extends BaseRecord, Drug {
  id: ID;
  resourceType: "Medication";
}

/** FHIR MedicationRequest: a prescription line. */
export interface MedicationRequest extends BaseRecord {
  resourceType: "MedicationRequest";
  facilityId: ID;
  patientId: ID;
  encounterId?: ID;
  drugId: ID;
  /** ATC coding */
  medication: Coding;
  genericName: string;
  strength: string;
  form: DoseForm;
  route: Route;
  /** e.g. "BD" (twice daily), "TDS", "8 hourly" */
  frequency: string;
  dose: string;
  durationDays: number;
  quantity: number;
  instructions?: string;
  requestStatus: "active" | "on-hold" | "completed" | "cancelled";
  dispenseStatus: "pending" | "partly-dispensed" | "dispensed";
  requesterId: ID;
  authoredAt: ISODateTime;
  /** Warnings the prescriber chose to override, with their reason */
  overriddenWarnings?: { warning: string; reason: string }[];
  /** Set when the pharmacist puts it on hold to query the prescriber */
  hold?: { reason: string; by: ID; at: ISODateTime };
  /**
   * Injections the patient comes back to the clinic for (for example a weekly
   * epoetin or a 3-monthly contraceptive injection). Each dose is an InjectionDose.
   */
  injectionCourse?: InjectionCourse;
}

/**
 * A diagnosis a doctor added because it was missing from the built-in ICD-10
 * list. It still has a real ICD-10 code (needed for HMO claims). Shared by the
 * whole group, so it shows in everyone's search from then on.
 */
export interface AddedDiagnosisCode extends BaseRecord {
  resourceType: "CodeSystemConcept";
  code: string;
  display: string;
}

/** How a clinic injection course is spread out: `doses` injections, one every `everyDays` days. */
export interface InjectionCourse {
  doses: number;
  everyDays: number;
  firstDate: ISODate;
}

export type InjectionSite = "left-deltoid" | "right-deltoid" | "left-gluteal" | "right-gluteal" | "left-thigh" | "right-thigh" | "abdomen" | "left-arm-vein" | "right-arm-vein";

/**
 * One injection in a clinic course (FHIR MedicationAdministration, outpatient).
 * Booked when the course is prescribed; the nurse who gives it is recorded.
 * A dose still "scheduled" after its date shows as missed. Never deleted.
 */
export interface InjectionDose extends BaseRecord {
  resourceType: "MedicationAdministration";
  facilityId: ID;
  patientId: ID;
  medicationRequestId: ID;
  /** 1, 2, 3 ... in the course */
  doseNumber: number;
  scheduledDate: ISODate;
  doseStatus: "scheduled" | "given" | "cancelled";
  givenAt?: ISODateTime;
  /** The nurse who gave it */
  givenBy?: ID;
  site?: InjectionSite;
  note?: string;
  /** Why it was cancelled (course stopped, patient died) */
  cancelReason?: string;
}

/** FHIR MedicationDispense */
export interface MedicationDispense extends BaseRecord {
  resourceType: "MedicationDispense";
  facilityId: ID;
  patientId: ID;
  medicationRequestId: ID;
  drugId: ID;
  batchId: ID;
  quantity: number;
  dispenserId: ID;
  handedOverAt: ISODateTime;
  invoiceId?: ID;
  /** The pharmacist confirmed they explained how to take it */
  counselled?: boolean;
}

/** FHIR MedicationAdministration: a dose given on the ward (the MAR). */
export interface MedicationAdministration extends BaseRecord {
  resourceType: "MedicationAdministration";
  facilityId: ID;
  patientId: ID;
  encounterId: ID;
  medicationRequestId: ID;
  scheduledAt: ISODateTime;
  administeredAt?: ISODateTime;
  administeredBy?: ID;
  adminStatus: "due" | "given" | "missed" | "refused" | "held";
  note?: string;
}

// ─── Lab, imaging and procedure catalogues ──────────────────────────────

/**
 * How one result is written down: a number with a unit and normal range,
 * or a choice from a list. A single test is one of these; a test with
 * several results (a panel) has one per field.
 */
export interface ResultDefinition {
  /** "numeric" results have a unit and range; "coded" results pick from options */
  resultType: "numeric" | "coded";
  /** UCUM unit code */
  unit?: string;
  referenceRange?: ReferenceRange;
  /** Values below/above these are critical (LL / HH) */
  criticalLow?: number;
  criticalHigh?: number;
  options?: string[];
  /** The coded option that counts as normal */
  normalOption?: string;
}

/** One result box in a test with several results, e.g. "Platelets" in a full blood count. */
export interface LabTestField extends ResultDefinition {
  /** LOINC code, or a local code for a field the hospital made up */
  code: string;
  codeSystem: "LOINC" | "LOCAL";
  name: string;
}

export interface LabTest {
  id: ID;
  /** LOINC code, or a local code (codeSystem "LOCAL") for a test the hospital added without one */
  loinc: string;
  /** Defaults to LOINC */
  codeSystem?: "LOINC" | "LOCAL";
  name: string;
  shortName: string;
  specimen: "blood" | "serum" | "plasma" | "urine" | "stool" | "sputum" | "swab";
  /** "numeric" results have a unit and range; "coded" results pick from options. Ignored when `fields` is set. */
  resultType: "numeric" | "coded";
  /** UCUM unit code */
  unit?: string;
  referenceRange?: ReferenceRange;
  /** Values below/above these are critical (LL / HH) */
  criticalLow?: number;
  criticalHigh?: number;
  options?: string[];
  /** The coded option that counts as normal */
  normalOption?: string;
  priceKobo: Kobo;
  turnaroundHours: number;
  /** A test with several results (FHIR: one Observation per field under one DiagnosticReport) */
  fields?: LabTestField[];
  /** A quick test done at the bedside, in clinic or in the community, recorded by a nurse or doctor without the lab */
  pointOfCare?: boolean;
}

/** A lab test the hospital added to its own catalogue (FHIR ActivityDefinition with ObservationDefinitions). */
export interface CatalogueLabTest extends BaseRecord, LabTest {
  id: ID;
  resourceType: "ActivityDefinition";
}

export interface ImagingTest {
  id: ID;
  code: string;
  name: string;
  modality: ImagingStudyRef["modality"];
  priceKobo: Kobo;
}

export interface ProcedureDef {
  id: ID;
  code: string;
  system: "CPT" | "ICD-10-PCS" | "LOCAL";
  name: string;
  category: "minor" | "major" | "obstetric" | "diagnostic";
  /** Code of the department that does it ("surg", "obg", "med"), matched to Department.code */
  departmentCode: string;
  priceKobo: Kobo;
  durationMinutes: number;
}

// ─── Inpatient care and theatre ─────────────────────────────────────────

export interface ChecklistItem {
  label: string;
  done: boolean;
  doneBy?: ID;
  doneAt?: ISODateTime;
}

/** A place on the surgical team. A team can have several people in the same role (e.g. two assistants). */
export type TheatreTeamRole = "surgeon" | "assistant" | "resident" | "intern" | "anaesthetist" | "scrub-nurse" | "circulating-nurse";

/** A planned operation. FHIR Appointment (surgery) + Procedure. */
export interface TheatreBooking extends BaseRecord {
  facilityId: ID;
  patientId: ID;
  encounterId?: ID;
  procedureId: ID;
  /** The department doing the operation (e.g. surgery, obstetrics and gynaecology) */
  departmentId?: ID;
  theatreName: string;
  scheduledStart: ISODateTime;
  durationMinutes: number;
  team: { practitionerId: ID; role: TheatreTeamRole }[];
  bookingStatus: "scheduled" | "in-theatre" | "completed" | "postponed" | "cancelled";
  preOpChecklist: ChecklistItem[];
  postOpChecklist: ChecklistItem[];
  operationNote?: string;
  /** Led by a resident surgeon: the supervising attending co-signs before the operation can start */
  cosign?: CoSignature;
}

// ─── Maternal and child health ──────────────────────────────────────────

/** FHIR Immunization: one vaccine dose given (or recorded as not given, with a reason). */
export interface Immunization extends BaseRecord {
  resourceType: "Immunization";
  facilityId: ID;
  patientId: ID;
  /** CVX code of the vaccine */
  vaccineCode: Coding;
  /** Which dose on the NPI schedule this is, e.g. "penta-2" (see lib/codes/vaccines.ts) */
  scheduleDoseId: string;
  immunizationStatus: "completed" | "not-done";
  /** Why a dose was not given, e.g. "Child has a high fever today" */
  statusReason?: string;
  occurrenceAt: ISODateTime;
  lotNumber?: string;
  expirationDate?: ISODate;
  site?: string;
  route?: string;
  doseQuantity?: string;
  performerId: ID;
  /** True when copied from a child health card (given elsewhere) */
  reportedFromCard?: boolean;
  note?: string;
}

/** Things from her history and booking tests that raise the risk of a pregnancy */
export interface PregnancyHistory {
  previousCaesarean: boolean;
  previousStillbirthOrLoss: boolean;
  previousPostpartumHaemorrhage: boolean;
  multiplePregnancy: boolean;
  diabetes: boolean;
  chronicHypertension: boolean;
  hivPositive: boolean;
  sickleCellDisease: boolean;
  heightCm?: number;
}

/**
 * One pregnancy, from booking to delivery. FHIR EpisodeOfCare (type: pregnancy).
 * Gestational age and the expected delivery date are worked out from the LMP.
 */
export interface Pregnancy extends BaseRecord {
  resourceType: "EpisodeOfCare";
  facilityId: ID;
  patientId: ID;
  /** First day of the last menstrual period */
  lmp: ISODate;
  /** Expected date of delivery: LMP + 280 days (Naegele's rule), or from an early scan */
  edd: ISODate;
  /** Number of pregnancies including this one */
  gravida: number;
  /** Births after 28 weeks before this pregnancy */
  parity: number;
  history: PregnancyHistory;
  bookedAt: ISODateTime;
  bookedBy: ID;
  episodeStatus: "active" | "in-labour" | "delivered" | "ended";
  /** Why it ended without a delivery here, e.g. "Miscarriage at 10 weeks" */
  endReason?: string;
  labourRecordId?: ID;
}

export type Proteinuria = "nil" | "trace" | "1+" | "2+" | "3+";
export type FetalPresentation = "cephalic" | "breech" | "transverse" | "not-sure";

/** One antenatal clinic visit. FHIR Encounter (ANC contact) with its Observations folded in. */
export interface AntenatalVisit extends BaseRecord {
  resourceType: "AntenatalVisit";
  facilityId: ID;
  patientId: ID;
  pregnancyId: ID;
  visitAt: ISODateTime;
  gestationWeeks: number;
  systolic: number;
  diastolic: number;
  weightKg?: number;
  /** Symphysis-fundal height in centimetres */
  fundalHeightCm?: number;
  /** Fetal heart rate, beats a minute */
  fetalHeartRate?: number;
  presentation?: FetalPresentation;
  proteinuria: Proteinuria;
  oedema: boolean;
  haemoglobin?: number;
  vaginalBleeding: boolean;
  reducedFetalMovements: boolean;
  note?: string;
  nextVisitDate?: ISODate;
  seenBy: ID;
}

/** One partograph check during labour (WHO partograph, modified) */
export interface PartographEntry {
  at: ISODateTime;
  /** Cervical dilatation, 0 to 10 cm */
  dilatationCm: number;
  fetalHeartRate: number;
  /** Contractions in 10 minutes */
  contractionsPer10Min: number;
  liquor?: "intact" | "clear" | "meconium" | "blood-stained";
  systolic?: number;
  diastolic?: number;
  recordedBy: ID;
}

export type DeliveryMode = "spontaneous-vaginal" | "assisted-vaginal" | "caesarean";

export interface BabyOutcome {
  sex: "male" | "female";
  weightGrams: number;
  apgar1: number;
  apgar5: number;
  outcome: "live-birth" | "stillbirth";
  /** The baby's own patient record, for live births */
  patientId?: ID;
}

/** Labour and delivery. FHIR Encounter (labour) + Procedure (delivery). */
export interface LabourRecord extends BaseRecord {
  resourceType: "LabourRecord";
  facilityId: ID;
  patientId: ID;
  pregnancyId: ID;
  admittedAt: ISODateTime;
  /** When active labour started (cervix 4 cm or more). The alert line runs from here. */
  activePhaseAt?: ISODateTime;
  entries: PartographEntry[];
  labourStatus: "in-labour" | "delivered";
  delivery?: {
    at: ISODateTime;
    mode: DeliveryMode;
    bloodLossMl: number;
    perineum: "intact" | "first-degree-tear" | "second-degree-tear" | "episiotomy" | "not-applicable";
    babies: BabyOutcome[];
    deliveredBy: ID;
    note?: string;
  };
}

// ─── Billing ────────────────────────────────────────────────────────────

export type ChargeCategory =
  | "consultation"
  | "laboratory"
  | "imaging"
  | "drug"
  | "procedure"
  | "bed"
  | "registration"
  | "consumable"
  | "meals"
  | "ambulance"
  | "mortuary"
  | "blood"
  | "other";

/** One price in a facility's price list. FHIR ChargeItemDefinition. */
export interface PriceListItem extends BaseRecord {
  facilityId: ID;
  /** Links back to the catalogue: LOINC code, drug id, procedure code ... */
  code: string;
  name: string;
  category: ChargeCategory;
  priceKobo: Kobo;
}

export interface InvoiceLine {
  id: ID;
  category: ChargeCategory;
  code: string;
  description: string;
  quantity: number;
  unitPriceKobo: Kobo;
  totalKobo: Kobo;
  /** Who pays this line */
  payer: "self" | "insurance";
  /** What created the line, so modules stay linked */
  sourceType?: "ServiceRequest" | "MedicationDispense" | "Encounter" | "Bed" | "TheatreBooking" | "SupplyDelivery" | "LabourRecord" | "CafeteriaSale" | "AmbulanceTrip" | "MortuaryCase" | "InjectionDose" | "BiologicallyDerivedProduct";
  sourceId?: ID;
  addedAt: ISODateTime;
  /** Where the price came from: the facility price list, or the HMO's agreed tariff */
  priceSource?: "list" | "tariff";
  /** Why a line the HMO would normally pay is the patient's, e.g. "Not on the NHIA drug list" */
  payerNote?: string;
}

/**
 * An HMO's or scheme's agreed prices and drug list (tariff and scheme management).
 * Prices are a percentage of each facility's list price by category, with fixed
 * prices for named items. Only covered lines use the tariff.
 */
export interface PayerTariff extends BaseRecord {
  resourceType: "PayerTariff";
  payerId: ID;
  name: string;
  effectiveFrom: ISODate;
  /** Percent of the facility list price, by category. A missing category means list price. */
  categoryPercent: Partial<Record<ChargeCategory, number>>;
  /** Fixed agreed prices for single items (code from the price list), at every facility */
  overrides: { code: string; name: string; priceKobo: Kobo }[];
  /** Drugs the scheme pays for: "all", or a list of drug ids (the scheme's formulary) */
  formulary: "all" | ID[];
}

export type InvoiceStatus = "draft" | "issued" | "part-paid" | "paid" | "void";

/** FHIR Invoice */
export interface Invoice extends BaseRecord {
  resourceType: "Invoice";
  facilityId: ID;
  invoiceNumber: string;
  patientId: ID;
  encounterId?: ID;
  coverageId?: ID;
  lines: InvoiceLine[];
  totalKobo: Kobo;
  /** Part the patient pays */
  patientShareKobo: Kobo;
  /** Part the HMO or NHIA pays */
  insuranceShareKobo: Kobo;
  /** What the patient has paid so far */
  paidKobo: Kobo;
  invoiceStatus: InvoiceStatus;
  issuedAt?: ISODateTime;
}

export type PaymentMethod = "cash" | "pos" | "bank-transfer" | "insurance";

/** A payment against an invoice. FHIR PaymentReconciliation (simplified). */
export interface Payment extends BaseRecord {
  facilityId: ID;
  invoiceId: ID;
  patientId: ID;
  amountKobo: Kobo;
  method: PaymentMethod;
  receiptNumber: string;
  reference?: string;
  receivedBy: ID;
  receivedAt: ISODateTime;
}

// ─── Insurance (NHIA and HMOs) ──────────────────────────────────────────

/** FHIR Organization (type=pay). An HMO, NHIA or a state scheme. */
export interface Payer extends BaseRecord {
  resourceType: "Organization";
  payerType: "nhia" | "hmo" | "state-scheme";
  name: string;
  code: string;
  phone: string;
  email: string;
  /** Days the payer promises to settle approved claims in */
  paymentTermsDays: number;
}

export interface BenefitLimit {
  category: ChargeCategory;
  /** Yearly limit per enrollee for this category; omitted means no separate limit */
  annualLimitKobo?: Kobo;
  /** Percent the patient pays (co-pay), e.g. 10 */
  copayPercent: number;
  requiresPreAuth: boolean;
}

/** FHIR InsurancePlan */
export interface InsurancePlan extends BaseRecord {
  resourceType: "InsurancePlan";
  payerId: ID;
  name: string;
  tier: "basic" | "standard" | "premium";
  annualLimitKobo: Kobo;
  benefits: BenefitLimit[];
}

/** FHIR Coverage: a patient's enrolment with a payer. */
export interface Coverage extends BaseRecord {
  resourceType: "Coverage";
  patientId: ID;
  payerId: ID;
  planId: ID;
  /** HMO or NHIA enrollee number */
  enrolleeId: string;
  relationship: "self" | "spouse" | "child" | "other";
  employer?: string;
  periodStart: ISODate;
  periodEnd: ISODate;
  coverageStatus: "active" | "suspended" | "expired";
  /** Running total of benefits used this year */
  usedKobo: Kobo;
}

export type PreAuthStatus = "requested" | "approved" | "queried" | "denied" | "expired";

/** Pre-authorisation. FHIR Claim (use=preauthorization) plus its ClaimResponse, kept together for simplicity. */
export interface PreAuthorisation extends BaseRecord {
  facilityId: ID;
  patientId: ID;
  coverageId: ID;
  payerId: ID;
  encounterId?: ID;
  services: { code: Coding; amountKobo: Kobo }[];
  totalKobo: Kobo;
  diagnosis: Coding[];
  preAuthStatus: PreAuthStatus;
  /** Code the HMO issues on approval, quoted on the claim */
  authCode?: string;
  requestedBy: ID;
  requestedAt: ISODateTime;
  respondedBy?: ID;
  respondedAt?: ISODateTime;
  responseNote?: string;
}

export type ClaimStatus = "draft" | "submitted" | "queried" | "approved" | "rejected" | "paid";

export interface ClaimItem {
  sequence: number;
  code: Coding;
  quantity: number;
  unitPriceKobo: Kobo;
  netKobo: Kobo;
}

export interface ClaimHistoryEntry {
  status: ClaimStatus;
  at: ISODateTime;
  by: ID;
  note?: string;
}

/** FHIR Claim (use=claim) */
export interface Claim extends BaseRecord {
  resourceType: "Claim";
  facilityId: ID;
  claimNumber: string;
  patientId: ID;
  coverageId: ID;
  payerId: ID;
  encounterId?: ID;
  invoiceId?: ID;
  preAuthCode?: string;
  diagnosis: Coding[];
  items: ClaimItem[];
  totalKobo: Kobo;
  claimStatus: ClaimStatus;
  submittedAt?: ISODateTime;
  history: ClaimHistoryEntry[];
}

/** FHIR ClaimResponse: the payer's decision on a claim. */
export interface ClaimResponse extends BaseRecord {
  resourceType: "ClaimResponse";
  facilityId: ID;
  claimId: ID;
  payerId: ID;
  outcome: "approved" | "partly-approved" | "queried" | "rejected";
  approvedKobo: Kobo;
  note?: string;
  reviewerId: ID;
  reviewedAt: ISODateTime;
  /** Set when the payer pays */
  paymentRef?: string;
  paidAt?: ISODateTime;
}

// ─── Inventory and procurement ──────────────────────────────────────────

/** Non-drug stock item (consumables, reagents, linen). Drugs come from the Drug catalogue. */
export interface InventoryItem {
  id: ID;
  name: string;
  category: "consumable" | "reagent" | "linen" | "equipment" | "stationery";
  unit: string;
  reorderLevel: number;
  unitCostKobo: Kobo;
}

/** A non-drug stock item in the group's catalogue (store item). */
export interface CatalogueItem extends BaseRecord, InventoryItem {
  id: ID;
  resourceType: "SupplyItem";
}

/** A batch of stock in one facility. Works for drugs and other items. */
export interface StockBatch extends BaseRecord {
  facilityId: ID;
  itemType: "drug" | "item";
  itemId: ID;
  batchNumber: string;
  expiryDate?: ISODate;
  quantity: number;
  unitCostKobo: Kobo;
  supplier: string;
  receivedAt: ISODateTime;
}

export type StockMovementType = "receive" | "dispense" | "issue" | "patient-use" | "transfer-out" | "transfer-in" | "adjust" | "expire";

export interface StockMovement extends BaseRecord {
  facilityId: ID;
  itemType: "drug" | "item";
  itemId: ID;
  batchId: ID;
  movementType: StockMovementType;
  /** Positive adds stock, negative removes it */
  quantity: number;
  reference?: string;
  at: ISODateTime;
}

export interface RequestLine {
  itemType: "drug" | "item";
  itemId: ID;
  quantity: number;
}

/** Internal request for stock from the store. */
export interface Requisition extends BaseRecord {
  facilityId: ID;
  requisitionNumber: string;
  departmentId: ID;
  lines: RequestLine[];
  requisitionStatus: "submitted" | "approved" | "issued" | "rejected";
  requestedBy: ID;
  /** Why it is needed (optional) */
  note?: string;
  decidedBy?: ID;
  decidedAt?: ISODateTime;
  /** Reason given when rejected */
  decisionNote?: string;
  issuedBy?: ID;
  issuedAt?: ISODateTime;
}

export interface PurchaseOrder extends BaseRecord {
  facilityId: ID;
  poNumber: string;
  supplier: string;
  /** receivedQuantity grows with each delivery (goods received note) */
  lines: (RequestLine & { unitCostKobo: Kobo; receivedQuantity?: number })[];
  totalKobo: Kobo;
  poStatus: "draft" | "sent" | "partly-received" | "received" | "cancelled";
  sentBy?: ID;
  sentAt?: ISODateTime;
  cancelReason?: string;
}

/** What actually left the sending store, so the receiver gets the same batch, expiry and cost. */
export interface DispatchedBatch {
  itemType: "drug" | "item";
  itemId: ID;
  batchNumber: string;
  expiryDate?: ISODate;
  quantity: number;
  unitCostKobo: Kobo;
}

export interface StockTransfer extends BaseRecord {
  /** Sending facility */
  facilityId: ID;
  toFacilityId: ID;
  transferNumber: string;
  lines: RequestLine[];
  transferStatus: "requested" | "in-transit" | "received" | "rejected";
  note?: string;
  dispatchedBatches?: DispatchedBatch[];
  dispatchedBy?: ID;
  dispatchedAt?: ISODateTime;
  receivedBy?: ID;
  receivedAt?: ISODateTime;
  rejectReason?: string;
}

// ─── HR, roster and on-call ─────────────────────────────────────────────

export type LeaveType = "annual" | "sick" | "maternity" | "study" | "compassionate";

export interface LeaveRequest extends BaseRecord {
  facilityId: ID;
  practitionerId: ID;
  leaveType: LeaveType;
  startDate: ISODate;
  endDate: ISODate;
  reason: string;
  /** "cancelled" = withdrawn by the staff member before it was decided */
  leaveStatus: "pending" | "approved" | "rejected" | "cancelled";
  decidedBy?: ID;
  decidedAt?: ISODateTime;
  /** Reason given when rejected */
  decisionNote?: string;
}

export interface AttendanceRecord extends BaseRecord {
  facilityId: ID;
  practitionerId: ID;
  date: ISODate;
  clockIn?: ISODateTime;
  clockOut?: ISODateTime;
  attendanceStatus: "present" | "late" | "absent" | "on-leave";
  /** Set when HR corrects the record, e.g. "Forgot to clock in, confirmed by ward manager" */
  correctionNote?: string;
}

export type ShiftType = "morning" | "afternoon" | "night";

export interface Shift extends BaseRecord {
  facilityId: ID;
  practitionerId: ID;
  departmentId: ID;
  date: ISODate;
  shiftType: ShiftType;
  /** Why it was saved despite a warning (e.g. a second shift that day) */
  overrideReason?: string;
  /** Set when the shift moved to a colleague through a swap */
  swapId?: ID;
}

export type OnCallCover = "night" | "24h";

export interface OnCallSlot extends BaseRecord {
  facilityId: ID;
  practitionerId: ID;
  specialty: string;
  start: ISODateTime;
  end: ISODateTime;
  overrideReason?: string;
}

/**
 * A swap goes: pending (waiting for the colleague) → accepted (waiting for
 * the roster manager) → approved or rejected. The colleague can decline and
 * the requester can cancel before the manager decides.
 */
export type SwapStatus = "pending" | "accepted" | "declined" | "approved" | "rejected" | "cancelled";

export interface ShiftSwapRequest extends BaseRecord {
  facilityId: ID;
  shiftId: ID;
  fromPractitionerId: ID;
  toPractitionerId: ID;
  reason: string;
  swapStatus: SwapStatus;
  respondedAt?: ISODateTime;
  decidedBy?: ID;
  decidedAt?: ISODateTime;
  decisionNote?: string;
}

// ─── Messaging and announcements ─────────────────────────────────────────

export type ConversationKind = "direct" | "department" | "facility" | "heads";

/** A stored one-to-one chat. Group chats are not stored: their ids are worked out (see messaging-groups.ts). */
export interface Conversation extends BaseRecord {
  facilityId: ID;
  kind: "direct";
  memberIds: [ID, ID];
}

/** Who an announcement is for. */
export type Audience =
  | { scope: "group" }
  | { scope: "facility"; facilityId: ID }
  | { scope: "department"; facilityId: ID; departmentId: ID };

/** SBAR: the four headings of a shift handover note. */
export interface HandoverNote {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

/** FHIR Communication: one message, handover, swap card, announcement or system note. */
export interface Communication extends BaseRecord {
  resourceType: "Communication";
  /** null for whole-group announcements */
  facilityId: ID | null;
  category: "message" | "handover" | "swap" | "announcement" | "system";
  priority: "routine" | "urgent";
  /** Chats: a stored id or "conv-dep-…" / "conv-fac-…" / "conv-heads-…" */
  conversationId?: ID;
  /** Announcements only */
  audience?: Audience;
  /** Absent for "system" */
  senderId?: ID;
  sent: ISODateTime;
  /** Announcements */
  title?: string;
  text?: string;
  handover?: HandoverNote;
  subjectPatientId?: ID;
  aboutSwapId?: ID;
}

/** Who has read a message or chat, and who has acknowledged an urgent notice. */
export interface ReadReceipt extends BaseRecord {
  practitionerId: ID;
  communicationId?: ID;
  conversationId?: ID;
  readAt: ISODateTime;
  acknowledgedAt?: ISODateTime;
}

// ─── Task view (cleaners and porters) ───────────────────────────────────

export interface WorkTask extends BaseRecord {
  facilityId: ID;
  taskType: "cleaning" | "porterage";
  description: string;
  location: string;
  assigneeId?: ID;
  taskStatus: "open" | "in-progress" | "done";
  dueAt: ISODateTime;
}

// ─── Security and audit ─────────────────────────────────────────────────

export type AuditAction =
  | "read"
  | "list"
  | "create"
  | "update"
  | "status-change"
  | "break-glass"
  | "sign-in"
  | "sign-out"
  | "export"
  | "reset";

/** FHIR AuditEvent. Append only. */
export interface AuditEvent {
  id: ID;
  at: ISODateTime;
  userId: ID;
  role: RoleId;
  facilityId: ID | null;
  action: AuditAction;
  resourceType: string;
  resourceId?: ID;
  patientId?: ID;
  /** Required for break-glass entries */
  reason?: string;
  breakGlass: boolean;
  summary: string;
}

/** Emergency access to a patient the user would not normally see. */
export interface BreakGlassGrant {
  id: ID;
  userId: ID;
  patientId: ID;
  reason: string;
  grantedAt: ISODateTime;
  expiresAt: ISODateTime;
}

/** Who is using the demo right now. */
export interface Session {
  practitionerId: ID;
  role: RoleId;
  /** Facility the user is looking at, or "all" (group admins only) */
  activeFacility: FacilityScope;
  signedInAt: ISODateTime;
}

// ─── Quality and patient safety ─────────────────────────────────────────

export type QualityCaseKind = "incident" | "complaint" | "compliment" | "suggestion";
export type QualityCaseStatus = "open" | "assigned" | "closed";

/**
 * Something the quality control officer follows up: a patient safety
 * incident (maps to FHIR AdverseEvent in a real backend) or patient and
 * family feedback (a complaint, compliment or suggestion). Never deleted;
 * closed cases keep their outcome and history.
 */
export interface QualityCase extends BaseRecord {
  resourceType: "QualityCase";
  facilityId: ID;
  /** Short reference shown to staff, e.g. "QC-ILR-0007" */
  reference: string;
  kind: QualityCaseKind;
  title: string;
  description: string;
  /** Incidents and complaints: how serious */
  severity?: "low" | "moderate" | "severe";
  /** Who raised it */
  source: "patient" | "relative" | "staff" | "audit";
  patientId?: ID;
  departmentId?: ID;
  caseStatus: QualityCaseStatus;
  /** Staff member asked to look into it */
  assigneeId?: ID;
  /** What was found and done, required to close */
  outcome?: string;
  closedAt?: ISODateTime;
  /** Notes added while following it up, oldest first */
  updates: { at: ISODateTime; by: ID; text: string }[];
}

// ─── Ambulance service ──────────────────────────────────────────────────

/** BLS = basic life support (EMT crew); ALS = advanced life support (paramedic crew). */
export type AmbulanceType = "BLS" | "ALS";
export type AmbulanceStatus = "available" | "on-call" | "out-of-service";

/** One ambulance (a FHIR Device in a real backend). */
export interface Ambulance extends BaseRecord {
  resourceType: "Ambulance";
  facilityId: ID;
  /** Radio call sign, e.g. "ILR-AMB-1" */
  callSign: string;
  plateNumber: string;
  type: AmbulanceType;
  ambulanceStatus: AmbulanceStatus;
  /** Why it is out of service, e.g. "Brake repair" */
  outOfServiceReason?: string;
}

/** Red = life-threatening, amber = serious, green = minor. */
export type TripPriority = "red" | "amber" | "green";
export type TripStatus =
  | "awaiting-dispatch"
  | "dispatched"
  | "on-scene"
  | "transporting"
  | "arrived"
  | "handed-over"
  | "no-transport"
  | "cancelled";
export type CrewRole = "paramedic" | "emt" | "driver";

/** Vital signs taken by the crew. Same units as the ward (LOINC vital signs), plus the Glasgow coma scale. */
export interface CrewVitals {
  systolic?: number;
  diastolic?: number;
  heartRate?: number;
  respiratoryRate?: number;
  temperature?: number;
  spo2?: number;
  /** Glasgow coma scale, 3 to 15 */
  gcs?: number;
}

/** One entry in the crew's care record on the way. */
export interface PrehospitalEntry {
  at: ISODateTime;
  by: ID;
  /** vitals; treatment = first aid and procedures (EMT or paramedic); medicine = paramedics only */
  kind: "vitals" | "treatment" | "medicine";
  text: string;
  vitals?: CrewVitals;
}

/**
 * One emergency call and the ambulance trip that answers it, from the call
 * to the handover in the emergency department. Never deleted: cancelled
 * calls keep their reason.
 */
export interface AmbulanceTrip extends BaseRecord {
  resourceType: "AmbulanceTrip";
  facilityId: ID;
  /** e.g. "AMB-ILR-0004" */
  reference: string;
  source: "112" | "hospital-line" | "police" | "other";
  callerName: string;
  callerPhone: string;
  address: string;
  landmark?: string;
  /** What happened, in the caller's words */
  complaint: string;
  priority: TripPriority;
  /** Known patient, if the caller gave a name we found */
  patientId?: ID;
  /** What the caller or crew can tell about the casualty */
  casualty: { name?: string; gender: Gender; approxAge?: number };
  ambulanceId?: ID;
  crew: { role: CrewRole; practitionerId: ID }[];
  tripStatus: TripStatus;
  /** Every status change, oldest first (used for response times) */
  timeline: { status: TripStatus; at: ISODateTime; by: ID }[];
  care: PrehospitalEntry[];
  /** Set when the crew hand the patient over to the emergency department */
  handover?: { at: ISODateTime; by: ID; encounterId: ID; summary: string };
  /** Why it was cancelled, or why nobody was taken to hospital */
  outcomeReason?: string;
}

// ─── Deaths and the mortuary ────────────────────────────────────────────

/** How the death came about. Anything but "natural" is reported to the police and coroner. */
export type MannerOfDeath = "natural" | "accident" | "assault" | "self-harm" | "undetermined";
export type PlaceOfDeath = "ward" | "emergency" | "theatre" | "brought-in-dead" | "other";

/** One cause on the certificate: an ICD-10 code, and how long before death it started. */
export interface CauseOfDeath {
  code: string;
  display: string;
  /** e.g. "3 days", "2 years" */
  interval?: string;
}

/**
 * A death, certified by a doctor, in the shape of the WHO medical certificate
 * of cause of death (MCCD). In FHIR this is an Observation of death plus a
 * Composition for the certificate. Never deleted; a mistake is marked
 * entered-in-error.
 */
export interface DeathRecord extends BaseRecord {
  resourceType: "DeathRecord";
  facilityId: ID;
  patientId: ID;
  /** The visit or admission the patient died in, if any */
  encounterId?: ID;
  diedAt: ISODateTime;
  /** The doctor who confirmed and certified the death */
  certifiedById: ID;
  place: PlaceOfDeath;
  /** Part I: the chain of events, the immediate cause first, the underlying cause last */
  causeChain: CauseOfDeath[];
  /** Part II: other conditions that contributed */
  contributing: CauseOfDeath[];
  manner: MannerOfDeath;
  /** Unnatural deaths and people brought in dead are coroner cases: the body is held until police clearance */
  coronerCase: boolean;
  /** e.g. "MCCD-ILR-2026-0004" */
  certificateNumber: string;
  /** The Medical Director's countersignature. The body is released only after this. */
  countersigned?: { by: ID; at: ISODateTime };
  notes?: string;
}

export type MortuaryCaseStatus = "in-mortuary" | "released";
export type ReleaseIdType = "nin" | "drivers-licence" | "voters-card" | "passport";

/** A body kept in the hospital mortuary, from admission to release to the family. */
export interface MortuaryCase extends BaseRecord {
  resourceType: "MortuaryCase";
  facilityId: ID;
  patientId: ID;
  deathRecordId: ID;
  /** Body tag, e.g. "MRT-ILR-0007" */
  tagNumber: string;
  /** Cold room space, e.g. "A3" */
  space: string;
  admittedAt: ISODateTime;
  /** Valuables and clothing received with the body */
  property: string;
  embalmedAt?: ISODateTime;
  /** Coroner case: cannot be released until the police clear it */
  coronerHold: boolean;
  policeClearance?: { at: ISODateTime; by: ID; officer: string; reference: string };
  caseStatus: MortuaryCaseStatus;
  release?: {
    at: ISODateTime;
    by: ID;
    collectorName: string;
    relationship: string;
    phone: string;
    idType: ReleaseIdType;
    idNumber: string;
    undertaker?: string;
  };
}

// ─── Blood bank ─────────────────────────────────────────────────────────

export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";
export type BloodComponent = "whole-blood" | "packed-red-cells" | "platelets" | "fresh-frozen-plasma" | "cryoprecipitate";
/**
 * quarantine: received, waiting for infection screening.
 * available: screened clear, on the shelf.
 * reserved: crossmatched for one patient.
 * issued: sent to the ward or theatre for that patient.
 * discarded: reactive screen, expired, damaged or returned too late (never deleted).
 */
export type BloodUnitStatus = "quarantine" | "available" | "reserved" | "issued" | "discarded";
export type ScreenResult = "non-reactive" | "reactive";

/** Transfusion-transmissible infection screen done on every unit before use. */
export interface BloodScreening {
  hiv: ScreenResult;
  hbsag: ScreenResult;
  hcv: ScreenResult;
  syphilis: ScreenResult;
  at: ISODateTime;
  by: ID;
}

/** One bag of blood or blood component. FHIR BiologicallyDerivedProduct. */
export interface BloodUnit extends BaseRecord {
  resourceType: "BiologicallyDerivedProduct";
  facilityId: ID;
  /** Bag label, e.g. "BB-ILR-0012" */
  unitNumber: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  volumeMl: number;
  collectedAt: ISODateTime;
  expiresAt: ISODateTime;
  source: "donation" | "supplier";
  /** A family or voluntary donor (donations) */
  donor?: { name: string; phone: string; kind: "voluntary" | "family-replacement" };
  /** Where it came from (supplier), e.g. the National Blood Service Commission centre */
  supplier?: string;
  screening?: BloodScreening;
  unitStatus: BloodUnitStatus;
  /** Crossmatched for this patient; the reservation lapses after 72 hours */
  reservation?: { patientId: ID; encounterId: ID; at: ISODateTime; by: ID; expiresAt: ISODateTime };
  issue?: { at: ISODateTime; by: ID; patientId: ID; encounterId: ID; collectedBy: string; invoiceId?: ID };
  discard?: { at: ISODateTime; by: ID; reason: string };
}

// ─── The whole demo database ────────────────────────────────────────────

/**
 * Every collection the demo stores. Each key becomes one localStorage entry.
 * When we move to PostgreSQL, each key becomes a table.
 */
export interface Database {
  organisations: Organisation[];
  drugs: CatalogueDrug[];
  /** Lab tests the hospital added; the built-in ones are in lib/codes/loinc.ts */
  labTests: CatalogueLabTest[];
  supplyItems: CatalogueItem[];
  facilities: Facility[];
  departments: Department[];
  wards: Ward[];
  rooms: Room[];
  beds: Bed[];
  practitioners: Practitioner[];
  patients: Patient[];
  consents: Consent[];
  appointments: Appointment[];
  schedules: Schedule[];
  encounters: Encounter[];
  observations: Observation[];
  conditions: Condition[];
  nursingNotes: NursingNote[];
  wardRounds: WardRoundReview[];
  menuItems: MenuItem[];
  cafeteriaSales: CafeteriaSale[];
  dietOrders: DietOrder[];
  mealDeliveries: MealDelivery[];
  documents: DocumentReference[];
  serviceRequests: ServiceRequest[];
  diagnosticReports: DiagnosticReport[];
  medicationRequests: MedicationRequest[];
  medicationDispenses: MedicationDispense[];
  medicationAdministrations: MedicationAdministration[];
  theatreBookings: TheatreBooking[];
  qualityCases: QualityCase[];
  ambulances: Ambulance[];
  ambulanceTrips: AmbulanceTrip[];
  injectionDoses: InjectionDose[];
  addedDiagnosisCodes: AddedDiagnosisCode[];
  deathRecords: DeathRecord[];
  mortuaryCases: MortuaryCase[];
  bloodUnits: BloodUnit[];
  immunizations: Immunization[];
  pregnancies: Pregnancy[];
  antenatalVisits: AntenatalVisit[];
  labourRecords: LabourRecord[];
  priceList: PriceListItem[];
  tariffs: PayerTariff[];
  invoices: Invoice[];
  payments: Payment[];
  payers: Payer[];
  insurancePlans: InsurancePlan[];
  coverages: Coverage[];
  preAuthorisations: PreAuthorisation[];
  claims: Claim[];
  claimResponses: ClaimResponse[];
  stockBatches: StockBatch[];
  stockMovements: StockMovement[];
  requisitions: Requisition[];
  purchaseOrders: PurchaseOrder[];
  stockTransfers: StockTransfer[];
  leaveRequests: LeaveRequest[];
  attendance: AttendanceRecord[];
  shifts: Shift[];
  onCallSlots: OnCallSlot[];
  swapRequests: ShiftSwapRequest[];
  workTasks: WorkTask[];
  auditEvents: AuditEvent[];
  breakGlassGrants: BreakGlassGrant[];
  conversations: Conversation[];
  communications: Communication[];
  readReceipts: ReadReceipt[];
}

export type CollectionName = keyof Database;
/** The record type stored in a collection, e.g. RecordOf<"patients"> is Patient */
export type RecordOf<K extends CollectionName> = Database[K][number];

// ─── Cafeteria and ward meals ────────────────────────────────────────────

export type MenuCategory = "breakfast" | "mains" | "swallow" | "protein" | "snacks" | "drinks";

/** Who a dish suits, so the kitchen can match it to a patient's diet. */
export type DietTag = "diabetic" | "low-salt" | "soft" | "vegetarian" | "high-protein";

/** A dish or drink on a facility's cafeteria menu. FHIR NutritionProduct (simplified). */
export interface MenuItem extends BaseRecord {
  resourceType: "NutritionProduct";
  facilityId: ID;
  name: string;
  description: string;
  category: MenuCategory;
  priceKobo: Kobo;
  /** Off when sold out today; the dish stays on the menu */
  available: boolean;
  dietTags: DietTag[];
}

export type CafeteriaCustomer = "staff" | "visitor" | "patient";
/** "patient-bill" puts the meal on the patient's hospital invoice instead of taking money now. */
export type CafeteriaPayment = "cash" | "pos" | "bank-transfer" | "patient-bill";

export interface CafeteriaSaleLine {
  menuItemId: ID;
  name: string;
  quantity: number;
  unitPriceKobo: Kobo;
  totalKobo: Kobo;
}

/** One sale at the cafeteria till. Never deleted: a mistake is voided with a reason. */
export interface CafeteriaSale extends BaseRecord {
  resourceType: "ChargeItem";
  facilityId: ID;
  saleNumber: string;
  customer: CafeteriaCustomer;
  /** The staff member, when a staff member buys */
  staffId?: ID;
  /** The admitted patient, when the meal goes on their bill */
  patientId?: ID;
  encounterId?: ID;
  lines: CafeteriaSaleLine[];
  totalKobo: Kobo;
  paymentMethod: CafeteriaPayment;
  saleStatus: "completed" | "voided";
  soldAt: ISODateTime;
  voidReason?: string;
}

/** Hospital diets a nurse or doctor can order for an inpatient. */
export type DietType = "normal" | "diabetic" | "low-salt" | "soft" | "fluids-only" | "renal" | "nil-by-mouth";

/** The diet ordered for one admitted patient. FHIR NutritionOrder (simplified). A new order replaces the old one. */
export interface DietOrder extends BaseRecord {
  resourceType: "NutritionOrder";
  facilityId: ID;
  patientId: ID;
  encounterId: ID;
  diet: DietType;
  /** For example "No pepper" or "Small portions" */
  note?: string;
  orderStatus: "active" | "replaced" | "ended";
  orderedAt: ISODateTime;
  orderedBy: ID;
}

export type MealTime = "breakfast" | "lunch" | "supper";

/** The kitchen sent one meal round to one ward. */
export interface MealDelivery extends BaseRecord {
  facilityId: ID;
  wardId: ID;
  /** Lagos calendar date */
  date: ISODate;
  meal: MealTime;
  /** Patients fed; those nil by mouth are not counted */
  servings: number;
  sentAt: ISODateTime;
}

/**
 * Text for the "Try the demo" role picker: how roles are grouped and
 * what each one can try. Purely presentation, no data.
 */
import type { RoleId } from "@/lib/types";

export const ROLE_GROUPS: { label: string; roles: RoleId[] }[] = [
  { label: "Management", roles: ["group-super-admin", "facility-admin", "administrator", "hr-officer"] },
  { label: "Clinical", roles: ["doctor", "specialist", "nurse", "theatre-coordinator"] },
  { label: "Diagnostics and pharmacy", roles: ["lab-scientist", "radiographer", "pharmacist"] },
  { label: "Front office and finance", roles: ["front-desk", "cashier", "store-officer"] },
  { label: "Catering", roles: ["catering-officer"] },
  { label: "Quality and patient safety", roles: ["quality-officer"] },
  { label: "Ambulance service", roles: ["dispatcher", "paramedic", "emt", "ambulance-driver"] },
  { label: "Mortuary", roles: ["mortuary-attendant"] },
  { label: "Partners and support", roles: ["hmo-rep", "cleaner", "porter"] },
];

export const ROLE_TRY: Record<RoleId, string> = {
  "group-super-admin": "See all three facilities at once, compare them, add a sub hospital and read the audit log.",
  "facility-admin": "Run one hospital: staff, beds, prices, stock and claims.",
  administrator: "Add new staff, give them a role and facilities, and turn on two-factor sign-in.",
  doctor: "Call patients from the queue, write SOAP notes, diagnose with ICD-10, order tests and prescribe.",
  specialist: "Review referrals, plan surgery and see results across the patient's visits.",
  nurse: "Triage the queue, record vitals, give ward medicines and write nursing notes.",
  pharmacist: "Dispense prescriptions from the batch that expires first and watch low stock.",
  "lab-scientist": "Collect samples, enter LOINC results and authorise them.",
  radiographer: "Work the imaging list and write reports ready for PACS.",
  "front-desk": "Register patients with the duplicate check, book appointments and check people in.",
  cashier: "Take full or part payments, print receipts and chase balances.",
  "hr-officer": "Add staff, approve leave, track attendance and watch licence expiry dates.",
  "hmo-rep": "Review pre-authorisations and claims for your own enrollees only.",
  "store-officer": "Raise purchase orders, receive stock and move it between facilities.",
  "theatre-coordinator": "Manage the theatre list, team and pre-op checklists.",
  "mortuary-attendant": "Receive bodies into the mortuary with their property, keep the register, and release each body to the family once the police and paperwork allow.",
  dispatcher: "Take emergency calls, send the nearest free ambulance and crew, and follow every trip until the patient is handed over.",
  paramedic: "Lead the ambulance crew: assess at the scene, record vitals, care and medicines on the way, and hand over to the emergency team.",
  emt: "Crew the ambulance: take vitals, give first aid on the way, and hand over to the emergency team.",
  "ambulance-driver": "Drive the ambulance and update the trip: on scene, on the way to hospital, arrived.",
  "quality-officer": "Watch waiting times, missed medicines, warning scores and claim rejections, and follow up incidents, complaints and compliments until they are closed.",
  "catering-officer": "Run the cafeteria till for staff and visitors, keep the menu up to date and send meals to the wards by diet.",
  cleaner: "A simple task list: bed cleans after discharge.",
  porter: "A simple task list: moving patients and samples.",
};

/** Extra text for sign-ins at a senior or head level, keyed "role:level". */
export const LEVEL_TRY: Record<string, string> = {
  // Front desk: keyed by desk type instead of level
  "doctor:medical-director": "The Medical Director: everything a Medical Officer does, plus the doctors' leave and rota, the quality measures, and countersigning every death certificate before a body is released.",
  "doctor:resident": "A doctor in training: see patients, write notes and book operations. Discharge summaries and operations you lead wait for your consultant to co-sign.",
  "front-desk:outpatient": "The main front desk: register patients, book them into any department and send them to the nurses. The nurses or doctors assign the doctor.",
  "front-desk:departmental": "A clinic's own front desk: book and check in patients for obstetrics and gynaecology only, then send them to the nurses.",
  "catering-officer:head": "The catering manager: everything the catering officer does, plus menu prices, voiding sales and the kitchen team's rota and leave.",
  "nurse:head": "The Matron: everything a nurse does, plus the nurses' rota, their leave requests, staff records and attendance, and her department's supply requests.",
};

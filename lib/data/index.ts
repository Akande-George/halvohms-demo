/**
 * The front door to the data layer. Pages import from "@/lib/data" only.
 *
 * Today every function reads and writes the browser's localStorage (through
 * store.ts). Later these same functions can call a real API backed by
 * PostgreSQL, and the pages will not need to change.
 *
 * Not exported on purpose: store read/write and records.ts helpers, so pages
 * cannot skip the permission and audit checks.
 */
export { subscribe, getVersion, isStorageFull } from "./store";
export * from "./errors";
export * from "./schemas";
export * from "./session";
export { breakGlass, canAccessPatient, hasActiveBreakGlass, allowedFacilityIds, resolveScope } from "./access";
export { getAuditEvents, getPatientAccessLog, type AuditFilter } from "./audit";
export * from "./catalogue";
export * from "./facilities";
export * from "./staff";
export * from "./patients";
export * from "./chart";
export * from "./privacy";
export * from "./appointments";
export * from "./encounters";
export * from "./clinical";
export * from "./orders";
export * from "./pharmacy";
export * from "./billing";
export * from "./insurance";
export * from "./inpatient";
export * from "./theatre";
export * from "./inventory";
export * from "./procurement";
export * from "./inventory-desk";
export * from "./staff-admin";
export * from "./hr-desk";
export * from "./hr";
export * from "./roster";
export * from "./roster-swaps";
export * from "./handover-patients";
export * from "./swap-card";
export * from "./swap-messages";
export * from "./on-call";
export * from "./roster-desk";
export * from "./tasks";
export * from "./reports";
export * from "./reset";
export * from "./demo-setup";
export * from "./demo-visitors";
export * from "./patient-index";
export * from "./front-office";
export * from "./front-desk-rules";
export * from "./supervision";
export * from "./messaging-groups";
export * from "./quality";
export * from "./quality-metrics";
// Only the checked functions; trip loaders stay inside the data layer
export { cancelAmbulanceCall, dispatchAmbulance, logAmbulanceCall, setAmbulanceInService } from "./ambulance";
export * from "./ambulance-crew";
export * from "./ambulance-board";
export * from "./ambulance-schemas";
export { courseDates, doseState, everyLabel, getInjectionClinic, getInjectionCourses, INJECTION_ROUTES, recordInjection, SITE_LABEL, stopInjectionCourse, type ClinicDoseRow, type DoseRow, type DoseState, type InjectionCourseView } from "./injections";
export { appointMedicalDirector, getMedicalDirectors, type MedicalDirectorRow } from "./medical-director";
export { countersignDeath, getDeathRecordForPatient, getDeathRegister, MANNER_LABEL, MORTUARY_SPACES, PLACE_LABEL, recordDeath, underlyingCause, type DeathRow } from "./deaths";
export * from "./death-schemas";
export { admitToMortuary, daysKept, getFreeMortuarySpaces, getMortuaryBoard, recordEmbalming, recordPoliceClearance, releaseBody, type AwaitingRow, type MortuaryRow } from "./mortuary";
export * from "./consultation";
export * from "./laboratory";
export * from "./pharmacy-board";
export * from "./wards";
export * from "./cashier";
export * from "./claims-desk";
export * from "./facility-desk";
export * from "./user-admin";
export * from "./group-reports";
export * from "./audit-desk";
export * from "./imaging";
export * from "./theatre-desk";
export * from "./journey";
export * from "./timeline";
export * from "./documents";
export * from "./external-referrals";
export * from "./lab-catalogue";
export * from "./lab-results";
export * from "./point-of-care";
export * from "./blood-bank";
export * from "./blood-units";
export * from "./tariffs";
export * from "./supplies";
export * from "./catalogue-admin";
export * from "./setup-admin";
export * from "./immunisations";
export * from "./maternity-schemas";
export * from "./antenatal-risk";
export * from "./maternity";
export * from "./labour";
export * from "./teams";
export * from "./departments-desk";
export * from "./ward-round-schemas";
export * from "./cafeteria-schemas";
export * from "./cafeteria";
export * from "./ward-meals";
export * from "./ward-round";
export * from "./ward-round-actions";
export * from "./messaging-schemas";
export * from "./messages";
export * from "./announcements";

/**
 * Builds the complete demo database for the visitor's hospital
 * (Halvo Hospital until they type their own name).
 *
 * The order matters: facilities before staff, stock before prescriptions
 * (dispensing takes from batches), clinical data before claims (claims are
 * built from invoices). Dates are relative to `now`, so the demo always
 * looks like it is happening today.
 */
import type { Database, HospitalProfile } from "@/lib/types";
import { createContext } from "./context";
import { DEFAULT_HOSPITAL } from "./profile";
import { seedOrganisation } from "./organisation";
import { seedPayers } from "./insurance";
import { seedTariffs } from "./tariffs";
import { seedCatalogue } from "./catalogue";
import { seedStaff } from "./staff";
import { seedPatients } from "./patients";
import { seedPriceList } from "./charges";
import { seedStock, seedOperations } from "./operations";
import { seedClinical } from "./clinical";
import { seedClaims } from "./claims";
import { seedMaternity } from "./maternity";
import { seedImmunisations } from "./immunisations";
import { seedWardRounds } from "./ward-rounds";
import { seedCafeteria } from "./cafeteria";
import { seedSupervision } from "./supervision";
import { seedQualityCases } from "./quality";
import { seedAmbulanceService } from "./ambulance";
import { seedMortuary } from "./mortuary";
import { seedInjectionCourses } from "./injections";
import { seedMessaging } from "./messaging";
import { seedBloodBank } from "./blood-bank";

export function buildSeed(now: Date = new Date(), profile: HospitalProfile = DEFAULT_HOSPITAL): Database {
  const ctx = createContext(now, profile);
  seedOrganisation(ctx);
  seedCatalogue(ctx);
  seedPayers(ctx);
  seedTariffs(ctx);
  seedStaff(ctx);
  seedPatients(ctx);
  seedPriceList(ctx);
  seedStock(ctx);
  seedClinical(ctx);
  seedClaims(ctx);
  seedOperations(ctx);
  // Last, so the random choices above stay the same as before these were added
  seedMaternity(ctx);
  seedImmunisations(ctx);
  seedWardRounds(ctx);
  seedCafeteria(ctx);
  seedSupervision(ctx);
  seedQualityCases(ctx);
  seedAmbulanceService(ctx);
  seedInjectionCourses(ctx);
  seedMortuary(ctx);
  seedMessaging(ctx);
  // Last, so its fixed stock never shifts any other part of the seed
  seedBloodBank(ctx);
  return ctx.db;
}

export { STORY } from "./patients";
export { FAC, ORG_ID } from "./organisation";
export { DEFAULT_HOSPITAL, suggestHospitalCode } from "./profile";
export { PAYER } from "./insurance";

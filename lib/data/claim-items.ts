/**
 * Turning bill lines into claim lines. Shared by the seed and by
 * createClaimFromInvoice so new claims look exactly like seeded ones.
 */
import type { ClaimItem, Coding, InsurancePlan, Invoice, InvoiceLine } from "@/lib/types";
import { findDrug } from "@/lib/codes/atc";
import { lineShares } from "./billing-math";

/** A FHIR Coding for a bill line, in the code system that suits its category. */
export function lineCoding(line: InvoiceLine): Coding {
  switch (line.category) {
    case "laboratory":
      return { system: "LOINC", code: line.code, display: line.description };
    case "drug": {
      const drug = findDrug(line.code);
      return { system: "ATC", code: drug?.atcCode ?? line.code, display: line.description };
    }
    case "imaging":
    case "procedure":
      return { system: "CPT", code: line.code, display: line.description };
    default:
      return { system: "LOCAL", code: line.code, display: line.description };
  }
}

/** The HMO's share of each insured line (after the patient's co-pay). Lines with nothing to claim are left out. */
export function claimItemsFor(invoice: Invoice, plan: InsurancePlan | undefined): ClaimItem[] {
  return invoice.lines
    .filter((line) => line.payer === "insurance")
    .map((line) => ({ code: lineCoding(line), quantity: line.quantity, unitPriceKobo: line.unitPriceKobo, netKobo: lineShares(line, plan).insurance }))
    .filter((item) => item.netKobo > 0)
    .map((item, i) => ({ sequence: i + 1, ...item }));
}

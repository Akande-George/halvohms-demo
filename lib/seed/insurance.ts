/**
 * Payers: NHIA plus five HMOs and a state scheme. The HMO names are invented
 * for the demo; NHIA is the national scheme every Nigerian hospital deals with.
 */
import type { BenefitLimit, ChargeCategory, ID, InsurancePlan, Payer } from "@/lib/types";
import { nairaToKobo } from "@/lib/utils/money";
import { stamp, type SeedContext } from "./context";

export const PAYER = {
  NHIA: "pay-nhia",
  HARMATTAN: "pay-harmattan",
  ZUMA: "pay-zuma",
  SAHEL: "pay-sahel",
  LAGOON: "pay-lagoon",
  KWARA: "pay-kwara",
} as const;

const PAYERS: Pick<Payer, "id" | "payerType" | "name" | "code" | "phone" | "email" | "paymentTermsDays">[] = [
  { id: PAYER.NHIA, payerType: "nhia", name: "National Health Insurance Authority (NHIA)", code: "NHIA", phone: "+2348001234642", email: "claims@nhia.example", paymentTermsDays: 60 },
  { id: PAYER.HARMATTAN, payerType: "hmo", name: "Harmattan Health HMO", code: "HHM", phone: "+2348031230001", email: "claims@harmattanhealth.example", paymentTermsDays: 30 },
  { id: PAYER.ZUMA, payerType: "hmo", name: "Zuma Rock Health Plans", code: "ZRH", phone: "+2348091230002", email: "providers@zumarock.example", paymentTermsDays: 45 },
  { id: PAYER.SAHEL, payerType: "hmo", name: "Sahel Care HMO", code: "SCH", phone: "+2347031230003", email: "claims@sahelcare.example", paymentTermsDays: 30 },
  { id: PAYER.LAGOON, payerType: "hmo", name: "Lagoon Shield Health", code: "LSH", phone: "+2348121230004", email: "care@lagoonshield.example", paymentTermsDays: 30 },
  { id: PAYER.KWARA, payerType: "state-scheme", name: "Kwara Community Health Scheme", code: "KCHS", phone: "+2348061230005", email: "kchs@kwara-scheme.example", paymentTermsDays: 90 },
];

/** Build a benefit list. Categories not listed are not covered (patient pays). */
function benefits(
  copay: Partial<Record<ChargeCategory, number>>,
  preAuth: ChargeCategory[],
  limits: Partial<Record<ChargeCategory, number>> = {},
): BenefitLimit[] {
  return (Object.keys(copay) as ChargeCategory[]).map((category) => ({
    category,
    copayPercent: copay[category] ?? 0,
    requiresPreAuth: preAuth.includes(category),
    annualLimitKobo: limits[category] !== undefined ? nairaToKobo(limits[category]) : undefined,
  }));
}

interface PlanSeed {
  id: ID;
  payerId: ID;
  name: string;
  tier: InsurancePlan["tier"];
  annualNaira: number;
  benefits: BenefitLimit[];
}

const PLANS: PlanSeed[] = [
  // NHIA: 10% co-pay on drugs, the rest covered; procedures and imaging need pre-authorisation
  { id: "plan-nhia-formal", payerId: PAYER.NHIA, name: "Formal sector social health insurance", tier: "standard", annualNaira: 1_000_000,
    benefits: benefits({ consultation: 0, laboratory: 0, drug: 10, imaging: 0, procedure: 0, bed: 0, consumable: 0 }, ["procedure", "imaging"], { bed: 300_000 }) },
  { id: "plan-hhm-bronze", payerId: PAYER.HARMATTAN, name: "Harmattan Bronze", tier: "basic", annualNaira: 500_000,
    benefits: benefits({ consultation: 0, laboratory: 0, drug: 20 }, []) },
  { id: "plan-hhm-gold", payerId: PAYER.HARMATTAN, name: "Harmattan Gold", tier: "premium", annualNaira: 5_000_000,
    benefits: benefits({ consultation: 0, laboratory: 0, drug: 0, imaging: 0, procedure: 0, bed: 0, registration: 0, consumable: 0 }, ["procedure"]) },
  { id: "plan-zrh-standard", payerId: PAYER.ZUMA, name: "Zuma Standard", tier: "standard", annualNaira: 1_500_000,
    benefits: benefits({ consultation: 0, laboratory: 0, drug: 10, imaging: 10, procedure: 10, bed: 0 }, ["procedure", "imaging"]) },
  { id: "plan-sch-plus", payerId: PAYER.SAHEL, name: "Sahel Care Plus", tier: "standard", annualNaira: 2_000_000,
    benefits: benefits({ consultation: 0, laboratory: 0, drug: 0, imaging: 0, procedure: 0, bed: 0, consumable: 0 }, ["procedure"]) },
  { id: "plan-lsh-corporate", payerId: PAYER.LAGOON, name: "Lagoon Corporate", tier: "premium", annualNaira: 3_000_000,
    benefits: benefits({ consultation: 0, laboratory: 0, drug: 0, imaging: 0, procedure: 0, bed: 0 }, ["procedure", "imaging"]) },
  { id: "plan-lsh-basic", payerId: PAYER.LAGOON, name: "Lagoon Basic", tier: "basic", annualNaira: 400_000,
    benefits: benefits({ consultation: 0, laboratory: 10, drug: 20 }, []) },
  { id: "plan-kchs-community", payerId: PAYER.KWARA, name: "Community basic package", tier: "basic", annualNaira: 300_000,
    benefits: benefits({ consultation: 0, laboratory: 0, drug: 10, bed: 0 }, ["bed"]) },
];

export function seedPayers(ctx: SeedContext): void {
  const at = new Date(Date.UTC(2019, 0, 15)).toISOString();
  for (const payer of PAYERS) {
    ctx.db.payers.push({ resourceType: "Organization", ...stamp(null, at), ...payer });
  }
  for (const plan of PLANS) {
    ctx.db.insurancePlans.push({
      id: plan.id,
      resourceType: "InsurancePlan",
      ...stamp(null, at),
      payerId: plan.payerId,
      name: plan.name,
      tier: plan.tier,
      annualLimitKobo: nairaToKobo(plan.annualNaira),
      benefits: plan.benefits,
    });
  }
}

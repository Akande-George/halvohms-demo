/**
 * HMO and scheme tariffs: the prices each payer has agreed with the group,
 * and the drugs it pays for. In force since 1 January, like the price list.
 */
import { DRUGS } from "@/lib/codes/atc";
import { stamp, type SeedContext } from "./context";
import { PAYER } from "./insurance";

/** Drugs NHIA does not pay for in this demo. The patient pays for these at the list price. */
const NHIA_NOT_COVERED = new Set(["drug-cefuroxime", "drug-enoxaparin", "drug-losartan", "drug-loratadine", "drug-cetirizine", "drug-tramadol"]);

export function seedTariffs(ctx: SeedContext): void {
  const year = ctx.now.getUTCFullYear();
  const effectiveFrom = `${year}-01-01`;
  const at = new Date(Date.UTC(year, 0, 2)).toISOString();
  ctx.db.tariffs.push(
    {
      id: "tariff-nhia",
      resourceType: "PayerTariff",
      ...stamp(null, at),
      payerId: PAYER.NHIA,
      name: "NHIA provider tariff",
      effectiveFrom,
      categoryPercent: { consultation: 70, laboratory: 75, imaging: 80, drug: 85, procedure: 70, bed: 80, consumable: 90 },
      overrides: [
        { code: "CONS-GP", name: "General outpatient consultation", priceKobo: 500_000 },
        { code: "CONS-SPEC", name: "Specialist consultation", priceKobo: 1_000_000 },
      ],
      formulary: DRUGS.map((d) => d.id).filter((id) => !NHIA_NOT_COVERED.has(id)),
    },
    {
      id: "tariff-harmattan",
      resourceType: "PayerTariff",
      ...stamp(null, at),
      payerId: PAYER.HARMATTAN,
      name: "Harmattan Health agreed rates",
      effectiveFrom,
      categoryPercent: { consultation: 90, laboratory: 90, imaging: 90, procedure: 85 },
      overrides: [],
      formulary: "all",
    },
    {
      id: "tariff-lagoon",
      resourceType: "PayerTariff",
      ...stamp(null, at),
      payerId: PAYER.LAGOON,
      name: "Lagoon Shield corporate rates",
      effectiveFrom,
      categoryPercent: { laboratory: 85, drug: 95 },
      overrides: [{ code: "CONS-GP", name: "General outpatient consultation", priceKobo: 650_000 }],
      formulary: "all",
    },
  );
}

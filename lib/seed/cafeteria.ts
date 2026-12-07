/**
 * The cafeterias at the Ilorin and Lagos hospitals (the Offa clinic has none):
 * a catering department and team, a Nigerian menu in naira, today's sales and
 * each inpatient's hospital diet. No random numbers: added last, so every
 * other seeded record stays the same.
 */
import type { CafeteriaSale, DietTag, DietType, ID, MenuCategory, Practitioner } from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { daysAgo, stamp, type SeedContext } from "./context";
import { dep, FAC } from "./organisation";
import { emailDomain } from "./profile";

// [name, description, section, price in naira, diet tags]
type Dish = [string, string, MenuCategory, number, DietTag[]];

const MENU: Dish[] = [
  ["Pap (ogi) and akara", "Hot corn pap with three bean cakes", "breakfast", 700, ["vegetarian", "soft"]],
  ["Oat porridge", "Unsweetened oats with milk, sugar on the side", "breakfast", 800, ["diabetic", "soft", "vegetarian"]],
  ["Bread and egg sauce", "Sliced bread with tomato and egg sauce", "breakfast", 900, ["vegetarian"]],
  ["Yam and egg sauce", "Boiled yam with scrambled egg in tomato sauce", "breakfast", 1200, ["vegetarian"]],
  ["Moi moi", "Steamed bean pudding with egg", "breakfast", 600, ["high-protein", "soft", "vegetarian"]],
  ["Jollof rice and plantain", "Party jollof with fried plantain", "mains", 1500, []],
  ["Fried rice and coleslaw", "Vegetable fried rice with coleslaw", "mains", 1500, []],
  ["Ofada rice and ayamase", "Local rice with green pepper stew", "mains", 1800, []],
  ["White rice and stew", "Plain rice with tomato stew", "mains", 1200, []],
  ["Beans and plantain (ewa agoyin)", "Soft beans with pepper sauce and plantain", "mains", 1200, ["vegetarian", "high-protein"]],
  ["Yam porridge (asaro)", "Yam cooked soft in palm oil and peppers", "mains", 1200, ["soft", "vegetarian"]],
  ["Boiled rice and vegetable sauce (low salt)", "Cooked for the wards: no stock cubes, little salt", "mains", 1300, ["low-salt", "diabetic"]],
  ["Amala and ewedu with gbegiri", "Yam flour swallow with jute leaf and bean soup", "swallow", 1500, []],
  ["Pounded yam and egusi", "Pounded yam with melon seed soup", "swallow", 1800, []],
  ["Eba and okra soup", "Garri swallow with fresh okra soup", "swallow", 1300, []],
  ["Wheat swallow and efo riro", "Wheat swallow with spinach stew, low in sugar", "swallow", 1600, ["diabetic"]],
  ["Fried chicken (one piece)", "Seasoned and fried", "protein", 1500, ["high-protein"]],
  ["Grilled fish (titus)", "Mackerel, grilled", "protein", 1800, ["high-protein", "low-salt"]],
  ["Beef (two pieces)", "Stewed beef", "protein", 1000, ["high-protein"]],
  ["Boiled egg", "One egg", "protein", 300, ["high-protein", "diabetic", "soft"]],
  ["Fish pepper soup", "Catfish in light pepper broth", "protein", 2500, ["high-protein", "soft"]],
  ["Meat pie", "Baked pastry with minced meat", "snacks", 700, []],
  ["Puff-puff (5 pieces)", "Fried sweet dough", "snacks", 400, ["vegetarian"]],
  ["Fruit salad", "Pawpaw, pineapple and watermelon", "snacks", 900, ["vegetarian", "diabetic", "soft"]],
  ["Chin chin (pack)", "Crunchy fried snack", "snacks", 500, ["vegetarian"]],
  ["Bottled water (75 cl)", "", "drinks", 300, ["diabetic", "low-salt"]],
  ["Zobo (50 cl)", "Hibiscus drink, lightly sweetened", "drinks", 500, ["vegetarian"]],
  ["Kunu (50 cl)", "Millet drink", "drinks", 500, ["vegetarian"]],
  ["Tea with milk", "Hot tea, sugar on the side", "drinks", 400, ["diabetic"]],
  ["Malt drink", "Can", "drinks", 600, []],
];

/** Sold out this morning, to show the switch */
const SOLD_OUT = ["Fish pepper soup"];
/** Lagos prices are about 20% higher, rounded to the nearest ₦50 */
const LAGOS_UPLIFT = 1.2;

/** Hospital diets for inpatients, by the admission's ICD-10 code */
const DIET_BY_CODE: Record<string, [DietType, string?]> = {
  "E11.9": ["diabetic", "No sugary drinks"],
  I10: ["low-salt"],
  "I50.9": ["low-salt", "Fluid limit 1.5 litres a day"],
  "N18.9": ["renal", "Low potassium, fluid limit"],
  "B50.9": ["soft", "Small portions, often"],
  "A01.0": ["soft"],
};

export function seedCafeteria(ctx: SeedContext): void {
  for (const f of ctx.db.facilities) if (f.id === FAC.ILR || f.id === FAC.LAG) f.hasCafeteria = true;
  const team = seedCateringTeam(ctx);
  for (const facilityId of [FAC.ILR, FAC.LAG]) seedMenu(ctx, facilityId, team[facilityId]);
  seedSales(ctx, FAC.ILR, team[FAC.ILR]);
  seedDiets(ctx);
}

/** A catering department at each cafeteria, with its team. */
function seedCateringTeam(ctx: SeedContext): Record<ID, ID> {
  const at = daysAgo(ctx, 400, "08:00");
  const people: [ID, Practitioner["name"], Practitioner["gender"], string, boolean, Practitioner["accessLevel"]][] = [
    [FAC.ILR, { prefix: "Mrs", given: "Iyabo", family: "Ogunleye" }, "female", "Catering manager", false, "head"],
    [FAC.ILR, { prefix: "Mr", given: "Emeka", family: "Nwankwo" }, "male", "Catering officer", true, undefined],
    [FAC.LAG, { prefix: "Mrs", given: "Funke", family: "Bakare" }, "female", "Catering officer", false, undefined],
  ];
  // Carry on the staff numbering after the last seeded staff member
  let n = Math.max(...ctx.db.practitioners.map((p) => Number(p.id.split("-").pop()) || 0));
  const leadOf: Record<ID, ID> = {};
  for (const [facilityId, name, gender, title, demoAccount, accessLevel] of people) {
    n += 1;
    const id = `stf-${pad(n, 3)}`;
    ctx.db.practitioners.push({
      id,
      resourceType: "Practitioner",
      ...stamp(facilityId, at),
      staffNumber: `${ctx.profile.code}-${pad(n, 4)}`,
      name,
      gender,
      phone: `+23480${pad(31_000_000 + n * 7919, 8)}`,
      email: `${name.given}.${name.family}@${emailDomain(ctx.profile)}`.toLowerCase(),
      role: "catering-officer",
      title,
      facilityIds: [facilityId],
      departmentId: dep(facilityId, "cat"),
      twoFactorEnabled: false,
      employmentStatus: "active",
      hireDate: "2021-06-01",
      ...(accessLevel ? { accessLevel } : {}),
      // The manager is a second sign-in on the role picker
      ...(demoAccount ? { demoAccount: true } : accessLevel === "head" ? { demoVariant: true } : {}),
    });
    leadOf[facilityId] ??= id;
  }
  for (const facilityId of [FAC.ILR, FAC.LAG]) {
    ctx.db.departments.push({ id: dep(facilityId, "cat"), ...stamp(facilityId, at), name: "Catering and nutrition", code: "CAT", kind: "support", headId: facilityId === FAC.ILR ? leadOf[facilityId] : undefined });
  }
  return leadOf;
}

function seedMenu(ctx: SeedContext, facilityId: ID, by: ID): void {
  const at = daysAgo(ctx, 30, "07:00");
  const code = facilityId.split("-").pop();
  MENU.forEach(([name, description, category, naira, dietTags], i) => {
    const price = facilityId === FAC.LAG ? Math.round((naira * LAGOS_UPLIFT) / 50) * 50 : naira;
    ctx.db.menuItems.push({
      id: `menu-${code}-${pad(i + 1, 3)}`,
      resourceType: "NutritionProduct",
      ...stamp(facilityId, at, by),
      name,
      description,
      category,
      priceKobo: price * 100,
      available: !SOLD_OUT.includes(name),
      dietTags,
    });
  });
}

// [Lagos time today, customer, payment, [dish index, quantity][]]
type SaleSeed = [string, CafeteriaSale["customer"], CafeteriaSale["paymentMethod"], [number, number][]];
const SALES: SaleSeed[] = [
  ["07:20", "staff", "pos", [[0, 1], [28, 1]]],
  ["07:45", "visitor", "cash", [[3, 1], [25, 1]]],
  ["08:10", "staff", "bank-transfer", [[1, 1], [19, 2]]],
  ["08:40", "visitor", "cash", [[4, 2], [26, 2]]],
  ["09:15", "staff", "pos", [[21, 1], [29, 1]]],
  ["09:50", "visitor", "pos", [[23, 1], [25, 2]]],
  ["10:20", "staff", "cash", [[22, 1], [27, 1]]],
];

/** This morning at the Ilorin till: staff breakfasts and visitors. One sale was voided. */
function seedSales(ctx: SeedContext, facilityId: ID, by: ID): void {
  const menu = ctx.db.menuItems.filter((m) => m.facilityId === facilityId);
  const staff = ctx.db.practitioners.filter((p) => p.facilityIds.includes(facilityId) && p.role !== "catering-officer" && p.role !== "hmo-rep" && p.employmentStatus === "active");
  SALES.forEach(([time, customer, paymentMethod, picks], i) => {
    const lines = picks.map(([index, quantity]) => {
      const item = menu[index];
      return { menuItemId: item.id, name: item.name, quantity, unitPriceKobo: item.priceKobo, totalKobo: item.priceKobo * quantity };
    });
    const at = daysAgo(ctx, 0, time);
    const voided = i === 3;
    ctx.db.cafeteriaSales.push({
      id: `caf-${pad(i + 1, 4)}`,
      resourceType: "ChargeItem",
      ...stamp(facilityId, at, by),
      saleNumber: `CAF-ILR-${pad(i + 1, 5)}`,
      customer,
      staffId: customer === "staff" ? staff[(i * 5) % staff.length]?.id : undefined,
      lines,
      totalKobo: lines.reduce((t, l) => t + l.totalKobo, 0),
      paymentMethod,
      saleStatus: voided ? "voided" : "completed",
      soldAt: at,
      ...(voided ? { voidReason: "Rung up twice by mistake" } : {}),
    });
  });
}

/** Diets ordered for inpatients by condition, and today's breakfast sent to the Ilorin wards. */
function seedDiets(ctx: SeedContext): void {
  let n = 0;
  const nurseAt = (facilityId: ID) => ctx.db.practitioners.find((p) => p.role === "nurse" && p.facilityIds.includes(facilityId))?.id ?? "system";
  const stays = ctx.db.encounters.filter((e) => e.class === "IMP" && e.hospitalisation && !e.hospitalisation.dischargedAt && (e.facilityId === FAC.ILR || e.facilityId === FAC.LAG));
  const todayLagos = lagosDay(daysAgo(ctx, 0, "12:00"));
  // Patients on today's theatre list fast from midnight
  const fasting = new Set(ctx.db.theatreBookings.filter((t) => t.bookingStatus === "scheduled" && lagosDay(t.scheduledStart) === todayLagos).map((t) => t.encounterId));
  for (const e of stays) {
    const code = ctx.db.conditions.find((c) => c.encounterId === e.id)?.code.code ?? "";
    const diet: [DietType, string?] | undefined = fasting.has(e.id) ? ["nil-by-mouth", "Fasting for theatre today"] : DIET_BY_CODE[code];
    if (!diet) continue;
    n += 1;
    const at = daysAgo(ctx, 1, "11:00");
    const by = nurseAt(e.facilityId);
    ctx.db.dietOrders.push({
      id: `diet-${pad(n, 4)}`,
      resourceType: "NutritionOrder",
      ...stamp(e.facilityId, at, by),
      patientId: e.patientId,
      encounterId: e.id,
      diet: diet[0],
      note: diet[1],
      orderStatus: "active",
      orderedAt: at,
      orderedBy: by,
    });
  }
  // Breakfast has gone out to every Ilorin ward with patients
  let m = 0;
  for (const ward of ctx.db.wards.filter((w) => w.facilityId === FAC.ILR)) {
    const servings = ctx.db.beds.filter((b) => b.wardId === ward.id && b.bedStatus === "occupied" && !fasting.has(b.encounterId ?? undefined)).length;
    if (!servings) continue;
    m += 1;
    const at = daysAgo(ctx, 0, "07:30");
    ctx.db.mealDeliveries.push({ id: `meal-${pad(m, 4)}`, ...stamp(FAC.ILR, at, ctx.db.practitioners.find((p) => p.role === "catering-officer" && p.demoAccount)?.id), wardId: ward.id, date: todayLagos, meal: "breakfast", servings, sentAt: at });
  }
}

/** The Lagos calendar date of a UTC time. Lagos is UTC+1 all year. */
function lagosDay(iso: string): string {
  return new Date(Date.parse(iso) + 60 * 60_000).toISOString().slice(0, 10);
}

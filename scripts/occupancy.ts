/** Quick report: beds filled per facility in a fresh seed, and seed size. Run: npx tsx scripts/occupancy.ts */
import { buildSeed } from "@/lib/seed";

const db = buildSeed();
for (const f of db.facilities) {
  const beds = db.beds.filter((b) => db.wards.find((w) => w.id === b.wardId)?.facilityId === f.id);
  const occupied = beds.filter((b) => b.bedStatus === "occupied").length;
  console.log(`${f.code}: ${occupied} of ${beds.length} beds occupied`);
}
console.log(`patients: ${db.patients.length}, seed size: ${Math.round(JSON.stringify(db).length / 1024)} KB`);

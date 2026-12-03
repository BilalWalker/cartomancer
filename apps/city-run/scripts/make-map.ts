// Writes the map file of every map: maps/city.map.json from the first town,
// then maps/<id>.map.json for each map plan. The ground of every map is in
// its map file, as shapes.
// Run with: npm run make-map
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { cityMapText } from "../src/city-map-text.js";
import { PLANS } from "../src/maps/index.js";
import { planMapText } from "../src/maps/plan-files.js";

const target = fileURLToPath(new URL("../maps/city.map.json", import.meta.url));
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, cityMapText(), "utf8");
console.log(`Wrote ${target}`);

for (const plan of PLANS) {
  const mapTarget = fileURLToPath(new URL(`../maps/${plan.id}.map.json`, import.meta.url));
  writeFileSync(mapTarget, planMapText(plan), "utf8");
  console.log(`Wrote ${mapTarget}`);
}

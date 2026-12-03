// Writes the map file and the ground picture of every map:
// maps/city.map.json and assets/city-ground.svg from the first town, then
// maps/<id>.map.json and assets/<id>-ground.svg for each map plan.
// Run with: npm run make-map
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { layout } from "../src/city-layout.js";
import { cityMapText } from "../src/city-map-text.js";
import { groundArtSvg } from "../src/ground-art.js";
import { PLANS } from "../src/maps/index.js";
import { planFiles } from "../src/maps/plan-files.js";
import { palette } from "../src/palette.js";

const target = fileURLToPath(new URL("../maps/city.map.json", import.meta.url));
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, cityMapText(), "utf8");
console.log(`Wrote ${target}`);

const ground = fileURLToPath(new URL("../assets/city-ground.svg", import.meta.url));
mkdirSync(dirname(ground), { recursive: true });
writeFileSync(ground, groundArtSvg(layout, palette), "utf8");
console.log(`Wrote ${ground}`);

for (const plan of PLANS) {
  const files = planFiles(plan);
  const mapTarget = fileURLToPath(new URL(`../maps/${plan.id}.map.json`, import.meta.url));
  writeFileSync(mapTarget, files.mapText, "utf8");
  console.log(`Wrote ${mapTarget}`);
  const groundTarget = fileURLToPath(new URL(`../assets/${plan.id}-ground.svg`, import.meta.url));
  writeFileSync(groundTarget, files.groundSvg, "utf8");
  console.log(`Wrote ${groundTarget}`);
}

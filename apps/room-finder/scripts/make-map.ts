// Writes maps/clinic.map.json and assets/clinic-floor-plan.svg from the
// layout and the palette.
// Run with: npm run make-map
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { clinicFloorPlanText, clinicMapText } from "./clinic-files.js";

function write(relative: string, text: string): void {
  const target = fileURLToPath(new URL(relative, import.meta.url));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text, "utf8");
  console.log(`Wrote ${target}`);
}

write("../maps/clinic.map.json", clinicMapText());
write("../assets/clinic-floor-plan.svg", clinicFloorPlanText());

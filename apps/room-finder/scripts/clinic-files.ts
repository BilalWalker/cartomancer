// The exact text of the two generated files. Pure: the script writes them and
// the test compares the files on disk with them.
import { clinicLayout } from "../src/map/clinic-layout.js";
import { buildMap } from "../src/map/map-builder.js";
import { palette } from "../src/palette.js";
import { drawFloorPlan } from "./draw-floor-plan.js";

/** The exact text of `maps/clinic.map.json`, ending with one newline. */
export function clinicMapText(): string {
  return JSON.stringify(buildMap(clinicLayout, palette), null, 2) + "\n";
}

/** The exact text of `assets/clinic-floor-plan.svg`. */
export function clinicFloorPlanText(): string {
  return drawFloorPlan(clinicLayout, palette);
}

// The map file of a map plan as text. Pure and deterministic: the make-map
// script writes it, a test compares with it. The ground is in the map file
// itself, as ground areas, so a plan needs no picture.
import { buildMap } from "../map-builder.js";
import { mapFileText } from "../map-file-text.js";
import { buildPlan } from "./build-plan.js";
import type { MapPlan } from "./plan.js";

/** The text of `maps/<id>.map.json`, ending with one newline. */
export function planMapText(plan: MapPlan): string {
  return mapFileText(buildMap(buildPlan(plan).layout, plan.palette));
}

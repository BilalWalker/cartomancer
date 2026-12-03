// The two files of a map plan as text: the map file and the ground picture.
// Pure and deterministic: the make-map script writes them, a test compares.
import { buildMap } from "../map-builder.js";
import { buildPlan } from "./build-plan.js";
import { planGroundSvg } from "./plan-art.js";
import type { MapPlan } from "./plan.js";

export interface PlanFiles {
  /** The text of `maps/<id>.map.json`, ending with one newline. */
  mapText: string;
  /** The text of `assets/<id>-ground.svg`. */
  groundSvg: string;
}

export function planFiles(plan: MapPlan): PlanFiles {
  const built = buildPlan(plan);
  return {
    mapText: JSON.stringify(buildMap(built.layout, plan.palette), null, 2) + "\n",
    groundSvg: planGroundSvg(built),
  };
}

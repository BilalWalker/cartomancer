import { Engine } from "@kit/index.js";
import { DISTANCE_UNIT_LABEL } from "../../../apps/city-run/src/voice.js";

/** The Hero's engine: distances are written in metres, as City Run writes them. */
export function createHeroEngine(): Engine {
  return new Engine({ distanceUnitLabel: DISTANCE_UNIT_LABEL });
}

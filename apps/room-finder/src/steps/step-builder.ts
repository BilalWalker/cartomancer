// Step_Builder: turns a route into the written steps of the Step_List. It
// reads only the geometry of `Route.parts` (never the engine's guidance), so
// the steps stay a separate view of the same route. Consecutive straight-on
// parts are joined into one distance, and each left, right or turn-back joint
// ends a step. The last step names the destination. Pure: no clock, no DOM.
import { classifyTurn, headingOfSegment } from "@kit/index.js";
import type { Route, Turn } from "@kit/index.js";
import * as voice from "../voice.js";

export interface Step {
  /** Walking distance of this step, in world units. */
  distanceWorldUnits: number;
  /** The turn that ends this step; absent on the arrival step. */
  turn?: Turn;
  text: string;
}

/** The signed heading change from `before` to `after`, in (-180, 180]. */
function headingChange(before: number, after: number): number {
  let delta = (((after - before) % 360) + 360) % 360;
  if (delta > 180) delta -= 360;
  return delta;
}

function distanceText(worldUnits: number): string {
  return `${Math.round(worldUnits)} ${voice.DISTANCE_UNIT_LABEL}`;
}

export function buildSteps(route: Route, destinationName: string): Step[] {
  const steps: Step[] = [];
  if (route.parts.length === 0) return steps;

  let walked = 0;
  let previousHeading: number | undefined;
  for (const part of route.parts) {
    const length = Math.hypot(part.end.x - part.start.x, part.end.y - part.start.y);
    // A part without length has no heading and cannot start a turn.
    if (length === 0) continue;
    const heading = headingOfSegment(part.start, part.end);
    if (previousHeading !== undefined) {
      const turn = classifyTurn(headingChange(previousHeading, heading));
      if (turn !== "straight-on") {
        steps.push({
          distanceWorldUnits: walked,
          turn,
          text: voice.stepTurn(turn, distanceText(walked)),
        });
        walked = 0;
      }
    }
    walked += length;
    previousHeading = heading;
  }
  steps.push({ distanceWorldUnits: walked, text: voice.stepArrival(destinationName) });
  return steps;
}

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

/**
 * Which side of the last stretch the Room is on, from the heading of that
 * stretch and the direction from the end of the route to the Room. A Room
 * level with the end of the route, or in line with the stretch, is ahead; a
 * Room behind the walker is named by the side it lies on.
 */
function arrivalSide(
  lastHeading: number,
  routeEnd: { x: number; y: number },
  room: { x: number; y: number } | undefined,
): voice.ArrivalSide {
  if (room === undefined || (room.x === routeEnd.x && room.y === routeEnd.y)) return "ahead";
  const delta = headingChange(lastHeading, headingOfSegment(routeEnd, room));
  const turn = classifyTurn(delta);
  if (turn === "left" || turn === "right") return turn;
  if (turn === "turn-back") return delta < 0 ? "left" : "right";
  return "ahead";
}

/**
 * `roomPosition` is where the destination Room stands; without it (a tapped
 * spot has no Room) the arrival line says the spot is ahead.
 */
export function buildSteps(
  route: Route,
  destinationName: string,
  roomPosition?: { x: number; y: number },
): Step[] {
  const steps: Step[] = [];
  // A found route without parts starts where it ends (two Rooms at the same
  // point of a corridor): there is nothing to walk, only the arrival to say.
  if (route.parts.length === 0) {
    return [{ distanceWorldUnits: 0, text: voice.stepArrival(destinationName, "ahead") }];
  }

  let walked = 0;
  let previousHeading: number | undefined;
  let routeEnd = route.parts[0]!.start;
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
    routeEnd = part.end;
  }
  const side = previousHeading === undefined ? "ahead" : arrivalSide(previousHeading, routeEnd, roomPosition);
  // The last stretch is said too; one that rounds to 0 is not worth a word.
  const lastStretch = Math.round(walked) > 0 ? distanceText(walked) : undefined;
  steps.push({ distanceWorldUnits: walked, text: voice.stepArrival(destinationName, side, lastStretch) });
  return steps;
}

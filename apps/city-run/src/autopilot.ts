// Autopilot: Controls that follow the remaining route. Pure, used by tests
// and the Test_Probe. It aims at a look-ahead point on the route and slows
// down when the heading error to that point is large.
import type { Route } from "@kit/index.js";

import type { Car } from "./driving/car";
import { NO_CONTROLS } from "./input/controls";
import type { Controls } from "./input/controls";

/** World units along the route from the nearest route point to the aim point. */
export const LOOK_AHEAD = 25;
/** Heading errors (degrees) at or below this give no steering. */
export const DEAD_ZONE_DEGREES = 3;
/** Error below this: full target speed. */
export const SMALL_ERROR_DEGREES = 20;
/** Error below this (and above SMALL): medium target speed. */
export const MEDIUM_ERROR_DEGREES = 45;
export const TARGET_SPEED_STRAIGHT = 40;
export const TARGET_SPEED_MEDIUM = 25;
export const TARGET_SPEED_SHARP = 15;
/** The car brakes when its speed is above target plus this. */
export const BRAKE_MARGIN = 6;

interface Pt {
  x: number;
  y: number;
}

function polyline(route: Route): Pt[] {
  const pts: Pt[] = [];
  for (const part of route.parts) {
    const last = pts[pts.length - 1];
    if (!last || last.x !== part.start.x || last.y !== part.start.y) pts.push(part.start);
    pts.push(part.end);
  }
  return pts;
}

/** The point `distance` along the polyline from its nearest point to (x, y). */
function aimPoint(pts: Pt[], x: number, y: number, distance: number): Pt {
  let bestSeg = 0;
  let bestT = 0;
  let bestD = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
    const d = Math.hypot(a.x + t * dx - x, a.y + t * dy - y);
    if (d < bestD) {
      bestD = d;
      bestSeg = i;
      bestT = t;
    }
  }
  let left = distance;
  let from: Pt = {
    x: pts[bestSeg].x + bestT * (pts[bestSeg + 1].x - pts[bestSeg].x),
    y: pts[bestSeg].y + bestT * (pts[bestSeg + 1].y - pts[bestSeg].y),
  };
  for (let i = bestSeg + 1; i < pts.length; i++) {
    const to = pts[i];
    const segLen = Math.hypot(to.x - from.x, to.y - from.y);
    if (segLen >= left && segLen > 0) {
      const f = left / segLen;
      return { x: from.x + f * (to.x - from.x), y: from.y + f * (to.y - from.y) };
    }
    left -= segLen;
    from = to;
  }
  return from;
}

/** Normalise degrees to (-180, 180]. */
function normaliseError(degrees: number): number {
  let e = degrees % 360;
  if (e > 180) e -= 360;
  else if (e <= -180) e += 360;
  return e;
}

/** Target speed for a heading error in degrees (absolute value). */
export function targetSpeed(absErrorDegrees: number): number {
  if (absErrorDegrees < SMALL_ERROR_DEGREES) return TARGET_SPEED_STRAIGHT;
  if (absErrorDegrees < MEDIUM_ERROR_DEGREES) return TARGET_SPEED_MEDIUM;
  return TARGET_SPEED_SHARP;
}

/** Controls that follow the remaining route. No route or an empty one: no controls. */
export function autopilotControls(car: Car, remainingRoute: Route | undefined): Controls {
  if (!remainingRoute || remainingRoute.parts.length === 0) return NO_CONTROLS;
  const pts = polyline(remainingRoute);
  if (pts.length < 2) return NO_CONTROLS;

  const aim = aimPoint(pts, car.x, car.y, LOOK_AHEAD);
  const desired = (Math.atan2(aim.y - car.y, aim.x - car.x) * 180) / Math.PI;
  const error = normaliseError(desired - car.headingDegrees);

  const target = targetSpeed(Math.abs(error));
  return {
    throttle: car.speed < target,
    brake: car.speed > target + BRAKE_MARGIN,
    left: error < -DEAD_ZONE_DEGREES,
    right: error > DEAD_ZONE_DEGREES,
  };
}

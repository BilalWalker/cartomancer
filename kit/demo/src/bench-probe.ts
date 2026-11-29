// Read-only state for the Playwright checks (the Frame_Benchmark and the Gate).
// The page exposes it only when the address has the "?bench" query. It reads the
// Engine and changes nothing in it.

import type { Engine } from "../../engine/src/index.js";
import type { Destination, Position, Route } from "../../engine/src/types.js";

/** How many points of the remaining route one read returns. */
export const PROBE_POINT_LIMIT = 40;

export interface ProbePoint {
  x: number;
  y: number;
}

export interface ProbeState {
  mapVersion: number;
  position: Position | null;
  /** How many times the Engine's route object was replaced (a click, a reroute, a No_Way_Result). */
  routeChanges: number;
  /** The destination of the route found last, or null without a route. */
  destination: Destination | null;
  /** Length of the whole route found last, or null. */
  routeLength: number | null;
  /** Start of the whole route found last, or null. */
  routeStart: ProbePoint | null;
  /** Distance left on the remaining route, or null without guidance. */
  distanceLeft: number | null;
  arrived: boolean;
  /** Number of parts of the remaining route. */
  remainingParts: number;
  /** The first points of the remaining route, in order. */
  remainingPoints: ProbePoint[];
  /** The message of the last No_Way_Result, or null. */
  noWayMessage: string | null;
}

export interface BenchProbe {
  /** Notes a replaced route object. Called on a timer so no replacement is missed. */
  poll(): void;
  read(): ProbeState;
  places(): Array<{ id: string; name: string; x: number; y: number }>;
}

/** The points of a route as one chain: the first start, then every end. */
export function routePoints(route: Route, limit: number = PROBE_POINT_LIMIT): ProbePoint[] {
  const first = route.parts[0];
  if (first === undefined) return [];
  const points: ProbePoint[] = [{ x: first.start.x, y: first.start.y }];
  for (const part of route.parts) {
    if (points.length >= limit) break;
    points.push({ x: part.end.x, y: part.end.y });
  }
  return points;
}

export function createBenchProbe(engine: Engine): BenchProbe {
  let seen: Route | undefined = engine.getRoute();
  let noWaySeen = engine.getLastNoWayResult();
  let changes = 0;

  const poll = (): void => {
    const route = engine.getRoute();
    const noWay = engine.getLastNoWayResult();
    if (route !== seen || noWay !== noWaySeen) changes++;
    seen = route;
    noWaySeen = noWay;
  };

  return {
    poll,
    read() {
      poll();
      const route = engine.getRoute();
      const remaining = engine.getRemainingRoute();
      const guidance = engine.getGuidance();
      const noWay = engine.getLastNoWayResult();
      const firstPart = route?.parts[0];
      return {
        mapVersion: engine.getMapVersion(),
        position: engine.getPosition() ?? null,
        routeChanges: changes,
        destination: route?.destination ?? null,
        routeLength: route?.lengthWorldUnits ?? null,
        routeStart: firstPart === undefined ? null : { x: firstPart.start.x, y: firstPart.start.y },
        distanceLeft: guidance.distanceLeftWorldUnits ?? null,
        arrived: guidance.arrived === true,
        remainingParts: remaining?.parts.length ?? 0,
        remainingPoints: remaining === undefined ? [] : routePoints(remaining),
        noWayMessage: noWay?.message ?? null,
      };
    },
    places() {
      return engine.getPlaces().map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y }));
    },
  };
}

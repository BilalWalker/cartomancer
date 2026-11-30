// Test_Probe: `window.__cityRun`, installed only when the page address has
// the `test` query parameter. Browser checks use it to read the run and to
// drive it. Plain data and functions; no call throws to the page. Reads no
// clock: time is whatever the frame loop feeds the game.
import type { Route } from "@kit/index.js";

import { autopilotControls } from "./autopilot.js";
import type { Page } from "./page-types.js";

/** A car this far (world units) from every part of the route counts as clearly off it. */
export const OFF_ROUTE_UNITS = 60;

export interface ProbeState {
  /** Run phase, or "none" when the map did not load. */
  phase: string;
  elapsedMs: number;
  distanceUnits: number;
  rerouteCount: number;
  car: { x: number; y: number; headingDegrees: number; speed: number };
  destinationId: string | undefined;
  destinationName: string | undefined;
  overlayOpen: boolean;
  resultVisible: boolean;
  autopilot: boolean;
}

export interface ProbePlace {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface TestProbe {
  /** A fresh plain snapshot of the run, read live on every call. */
  getState(): ProbeState;
  /** Drive along the remaining route (true) or give the controls back (false). */
  setAutopilot(on: boolean): void;
  /** Move the car to a street clearly off the route. False when there is none. */
  nudgeOffRoute(): boolean;
  /** Every place on the map. */
  getPlaces(): ProbePlace[];
}

interface Pt {
  x: number;
  y: number;
}

function distanceToPart(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function distanceToRoute(p: Pt, route: Route): number {
  let best = Infinity;
  for (const part of route.parts) best = Math.min(best, distanceToPart(p, part.start, part.end));
  return best;
}

const EMPTY_STATE: ProbeState = {
  phase: "none",
  elapsedMs: 0,
  distanceUnits: 0,
  rerouteCount: 0,
  car: { x: 0, y: 0, headingDegrees: 0, speed: 0 },
  destinationId: undefined,
  destinationName: undefined,
  overlayOpen: false,
  resultVisible: false,
  autopilot: false,
};

/** Build the probe for a page. Exposed for tests. */
export function createTestProbe(page: Page): TestProbe {
  let autopilot = false;

  const getState = (): ProbeState => {
    try {
      const game = page.getGame();
      if (!game) return { ...EMPTY_STATE, car: { ...EMPTY_STATE.car } };
      const car = game.getCar();
      const destination = game.getDestination();
      const engine = page.getEngine();
      return {
        phase: game.getRunPhase(),
        elapsedMs: game.getElapsedMs(),
        distanceUnits: game.getDistanceUnits(),
        rerouteCount: engine.getRerouteCount(),
        car: { x: car.x, y: car.y, headingDegrees: car.headingDegrees, speed: car.speed },
        destinationId: destination?.id,
        destinationName: destination?.name,
        overlayOpen: page.isOverlayOpen(),
        resultVisible: game.getResult() !== undefined,
        autopilot,
      };
    } catch {
      return { ...EMPTY_STATE, car: { ...EMPTY_STATE.car } };
    }
  };

  const setAutopilot = (on: boolean): void => {
    try {
      autopilot = on === true;
      if (autopilot) {
        const engine = page.getEngine();
        page.setControlsOverride((car) => autopilotControls(car, engine.getRemainingRoute()));
      } else {
        page.setControlsOverride(undefined);
      }
    } catch {
      autopilot = false;
    }
  };

  const nudgeOffRoute = (): boolean => {
    try {
      const game = page.getGame();
      const engine = page.getEngine();
      const route = engine.getRoute();
      const map = engine.getMap();
      if (!game || !route || !map) return false;
      let best: { node: Pt; id: string; d: number } | undefined;
      for (const node of map.nodes) {
        const d = distanceToRoute(node, route);
        if (d > OFF_ROUTE_UNITS && (!best || d < best.d)) best = { node, id: node.id, d };
      }
      if (!best) return false;
      // Face along a usable road that starts at this node.
      let heading = 0;
      for (const road of map.roads) {
        if (!map.usableRoadIds.has(road.id)) continue;
        const otherId =
          road.fromNodeId === best.id ? road.toNodeId : road.toNodeId === best.id ? road.fromNodeId : undefined;
        const other = otherId === undefined ? undefined : map.nodes.find((n) => n.id === otherId);
        if (!other) continue;
        heading = (Math.atan2(other.y - best.node.y, other.x - best.node.x) * 180) / Math.PI;
        break;
      }
      return game.placeCar(best.node.x, best.node.y, heading);
    } catch {
      return false;
    }
  };

  const getPlaces = (): ProbePlace[] => {
    try {
      return page.getEngine().getPlaces().map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y }));
    } catch {
      return [];
    }
  };

  return { getState, setAutopilot, nudgeOffRoute, getPlaces };
}

/**
 * Install `target.__cityRun` only when `search` (for example "?test&seed=1")
 * has the `test` parameter. Otherwise nothing is set. Returns whether the
 * probe was installed.
 */
export function installTestProbe(target: { __cityRun?: unknown }, page: Page, search: string): boolean {
  let wanted = false;
  try {
    wanted = new URLSearchParams(search).has("test");
  } catch {
    wanted = false;
  }
  if (!wanted) return false;
  target.__cityRun = createTestProbe(page);
  return true;
}

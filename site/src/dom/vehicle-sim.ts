import type { Destination, Engine, PlaceData } from "@kit/index.js";
import { autopilotControls } from "../../../apps/city-run/src/autopilot.js";
import type { Car } from "../../../apps/city-run/src/driving/car.js";
import { FixedStepper } from "../../../apps/city-run/src/driving/stepper.js";
import { driveStep, makeDriveWorld } from "../../../apps/city-run/src/driving/world-step.js";
import type { DriveWorld } from "../../../apps/city-run/src/driving/world-step.js";
import { DEFAULT_START_PLACE } from "../../../apps/city-run/src/game.js";
import { loadCity } from "../../../apps/city-run/src/load-city.js";
import { createRng } from "../../../apps/city-run/src/run/rng.js";
import { pickNextPlace } from "../core/next-place.js";
import { pageVoice } from "../core/page-voice.js";

export interface VehicleSimDeps {
  /** An engine that already has the City Run map loaded. */
  engine: Engine;
  /** Shows a line in the Guidance_Line. */
  showLine: (text: string) => void;
  /** Random source in [0, 1). Default: a seeded generator, so runs repeat. */
  rng?: () => number;
  /** Called each time the simulation itself sets a new destination. */
  onDestinationSet?: () => void;
  /**
   * Start still (reduced motion). The vehicle is placed once on the depot with one
   * feedPosition so that the first drawn frame shows it, no destination is set, and
   * `frame` does nothing until `start` is called.
   */
  idle?: boolean;
}

export interface VehicleSim {
  /** Leaves the still state: sets the first destination and lets `frame` drive. Safe to call twice. */
  start(): void;
  /** True from creation with `idle` until `start` is called. */
  isIdle(): boolean;
  /** One frame: fixed steps, one feedPosition, then arrival handling. */
  frame(nowMs: number, dtMs: number): void;
  getVehicle(): Car;
  /** The destination the vehicle is driving to, or undefined when it has none. */
  getDestination(): Destination | undefined;
  /**
   * Records a destination the visitor chose (the engine already holds it), so that the
   * next pick differs from it and a refused click can restore it.
   */
  adoptDestination(destination: Destination): void;
  /**
   * Loads other map text into the engine, then puts the vehicle and its destination back,
   * because `loadMap` clears the position and the route. The driving world is rebuilt from the
   * new map. When the earlier destination has no route any more, another place with a route
   * is chosen. A load error leaves the engine, the vehicle and the destination as they were.
   */
  reloadMap(text: string, nowMs: number): ReloadResult;
}

/**
 * What a reload did with the destination:
 * - `kept`: the earlier destination has a route (or the vehicle had none to keep);
 * - `started`: there was no destination and a new one now has a route;
 * - `replaced`: the earlier destination has no way, and another place now has a route;
 * - `stuck`: no place has a way from the vehicle, so there is no route.
 * `message` is the engine's own no-way message for `replaced` and `stuck`.
 */
export type ReloadResult =
  | { ok: true; outcome: "kept" | "started" }
  | { ok: true; outcome: "replaced" | "stuck"; message: string }
  | { ok: false; message: string };

const DEFAULT_SEED = 20261204;

function headingToward(from: { x: number; y: number }, to: { x: number; y: number }, fallback: number): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return dx === 0 && dy === 0 ? fallback : (Math.atan2(dy, dx) * 180) / Math.PI;
}

/**
 * The Hero's Vehicle: City Run's driving step and Autopilot, with a new
 * destination from `pickNextPlace` on each arrival. It reads no clock; the
 * frame loop passes the time in. Places are chosen without regard to the
 * 200-unit minimum City Run uses.
 */
export function createVehicleSim(deps: VehicleSimDeps): VehicleSim {
  const { engine } = deps;
  const rng = deps.rng ?? createRng(DEFAULT_SEED);
  const stepper = new FixedStepper();
  const map = engine.getMap();
  let world: DriveWorld | undefined = map ? makeDriveWorld(map) : undefined;
  const places = engine.getPlaces();
  const canDrive = world !== undefined && places.length >= 2;
  let vehicle: Car = { x: places[0]?.x ?? 0, y: places[0]?.y ?? 0, headingDegrees: 0, speed: 0 };
  let lastPlaceId: string | undefined;
  let stuck = false;
  let activeDestination: Destination | undefined;

  let lastFailure: string | undefined;
  const probe = (place: PlaceData): boolean => {
    const answer = engine.setDestination({ placeId: place.id });
    if ("parts" in answer) return true;
    lastFailure = answer.message;
    return false;
  };

  /** Sets a route to a different reachable place; false when there is none. */
  function chooseNext(from: string | undefined): boolean {
    const next = pickNextPlace({ places, currentPlaceId: from, canReach: probe, rng });
    if (!next) {
      engine.clearDestination();
      activeDestination = undefined;
      return false;
    }
    engine.setDestination({ placeId: next.id });
    lastPlaceId = next.id;
    activeDestination = { placeId: next.id };
    deps.onDestinationSet?.();
    return true;
  }

  function faceRoute(): void {
    const first = engine.getRoute()?.parts[0];
    if (first) {
      vehicle = { ...vehicle, headingDegrees: headingToward(first.start, first.end, vehicle.headingDegrees) };
    }
  }

  let idle = deps.idle === true;
  const depot = [...places].sort(
    (a, b) => Number(b.id === DEFAULT_START_PLACE) - Number(a.id === DEFAULT_START_PLACE),
  )[0];

  // Start on a place that has a route to another place, the depot first.
  if (!canDrive) {
    deps.showLine(pageVoice.nowhereToDrive());
    idle = false;
  } else if (idle) {
    const start = depot as PlaceData;
    vehicle = { x: start.x, y: start.y, headingDegrees: 0, speed: 0 };
    engine.feedPosition({ x: start.x, y: start.y, headingDegrees: 0 }, 0);
    lastPlaceId = start.id;
  } else {
    const starts = [...places].sort(
      (a, b) => Number(b.id === DEFAULT_START_PLACE) - Number(a.id === DEFAULT_START_PLACE),
    );
    let started = false;
    for (const start of starts) {
      vehicle = { x: start.x, y: start.y, headingDegrees: 0, speed: 0 };
      engine.feedPosition({ x: start.x, y: start.y, headingDegrees: 0 }, 0);
      if (chooseNext(start.id)) {
        faceRoute();
        started = true;
        break;
      }
    }
    if (!started) {
      const first = starts[0] as PlaceData;
      vehicle = { x: first.x, y: first.y, headingDegrees: 0, speed: 0 };
      engine.feedPosition({ x: first.x, y: first.y, headingDegrees: 0 }, 0);
      stuck = true;
      deps.showLine(pageVoice.noDestination());
    }
  }

  return {
    start(): void {
      if (!idle) return;
      idle = false;
      if (activeDestination !== undefined) {
        faceRoute();
        return;
      }
      if (chooseNext(lastPlaceId)) faceRoute();
      else {
        stuck = true;
        deps.showLine(pageVoice.noDestination());
      }
    },
    isIdle(): boolean {
      return idle;
    },
    frame(nowMs: number, dtMs: number): void {
      if (idle) return;
      if (canDrive && !stuck) {
        for (const stepMs of stepper.advance(dtMs)) {
          vehicle = driveStep(world as DriveWorld, vehicle, autopilotControls(vehicle, engine.getRemainingRoute()), stepMs);
        }
      }
      engine.feedPosition({ x: vehicle.x, y: vehicle.y, headingDegrees: vehicle.headingDegrees }, nowMs);
      if (canDrive && !stuck && engine.getGuidance().arrived) {
        if (chooseNext(lastPlaceId)) faceRoute();
        else {
          stuck = true;
          deps.showLine(pageVoice.noDestination());
        }
      }
    },
    getVehicle(): Car {
      return vehicle;
    },
    getDestination(): Destination | undefined {
      return activeDestination;
    },
    adoptDestination(destination: Destination): void {
      activeDestination = destination;
      lastPlaceId = "placeId" in destination ? destination.placeId : undefined;
    },
    reloadMap(text: string, nowMs: number): ReloadResult {
      const loaded = loadCity(engine, text);
      if (!loaded.ok) return { ok: false, message: loaded.message };
      const fresh = engine.getMap();
      if (fresh) world = makeDriveWorld(fresh);
      engine.feedPosition({ x: vehicle.x, y: vehicle.y, headingDegrees: vehicle.headingDegrees }, nowMs);
      stuck = false;
      lastFailure = undefined;
      if (idle || !canDrive) return { ok: true, outcome: "kept" };
      const previous = activeDestination;
      if (previous !== undefined) {
        const answer = engine.setDestination(previous);
        if ("parts" in answer) return { ok: true, outcome: "kept" };
        lastFailure = answer.message;
      }
      if (chooseNext(lastPlaceId)) {
        faceRoute();
        return previous === undefined
          ? { ok: true, outcome: "started" }
          : { ok: true, outcome: "replaced", message: lastFailure ?? "" };
      }
      stuck = true;
      return { ok: true, outcome: "stuck", message: lastFailure ?? "" };
    },
  };
}

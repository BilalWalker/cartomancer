import type { Destination, Engine, PlaceData } from "@kit/index.js";
import { autopilotControls } from "../../../apps/city-run/src/autopilot.js";
import type { Car } from "../../../apps/city-run/src/driving/car.js";
import { FixedStepper } from "../../../apps/city-run/src/driving/stepper.js";
import { driveStep, makeDriveWorld } from "../../../apps/city-run/src/driving/world-step.js";
import type { DriveWorld } from "../../../apps/city-run/src/driving/world-step.js";
import { DEFAULT_START_PLACE } from "../../../apps/city-run/src/game.js";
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
}

export interface VehicleSim {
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
}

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
  const world: DriveWorld | undefined = map ? makeDriveWorld(map) : undefined;
  const places = engine.getPlaces();
  const canDrive = world !== undefined && places.length >= 2;
  let vehicle: Car = { x: places[0]?.x ?? 0, y: places[0]?.y ?? 0, headingDegrees: 0, speed: 0 };
  let lastPlaceId: string | undefined;
  let stuck = false;
  let activeDestination: Destination | undefined;

  const probe = (place: PlaceData): boolean => "parts" in engine.setDestination({ placeId: place.id });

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

  // Start on a place that has a route to another place, the depot first.
  if (!canDrive) {
    deps.showLine(pageVoice.nowhereToDrive());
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
    frame(nowMs: number, dtMs: number): void {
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
  };
}

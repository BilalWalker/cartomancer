import type { EngineMap } from "@kit/index.js";
import type { Controls } from "../input/controls";
import { stepCar } from "./car";
import type { Car } from "./car";
import { insideBlockedArea, insideExtent, mapExtent } from "./blocked";
import type { Extent } from "./blocked";
import { makeSurfaceIndex, roadSurfaceAt } from "./surface";
import type { SurfaceIndex } from "./surface";

/** The map the car drives on, with the extent and the road lookup computed once. */
export interface DriveWorld {
  readonly map: EngineMap;
  readonly extent: Extent;
  readonly surfaces: SurfaceIndex;
}

/** Build a DriveWorld. Call once per map, not once per step. */
export function makeDriveWorld(map: EngineMap): DriveWorld {
  return { map, extent: mapExtent(map), surfaces: makeSurfaceIndex(map) };
}

/**
 * Advance the car by one step in the world. Pure, no clock.
 *
 * The surface is looked up once, at the car's current position. If the
 * stepped position would lie inside a blocked area or outside the extent,
 * the car keeps its previous position and heading and its speed becomes 0,
 * so it does not spin in place against a wall.
 *
 * The check looks only at the end point of the step. That is enough because
 * the FixedStepper (task 7.7) bounds the step length: top speed 60 units per
 * second times 1/60 s is 1 unit, so a polygon cannot be jumped over.
 */
export function driveStep(
  world: DriveWorld,
  car: Car,
  controls: Controls,
  dtMs: number,
): Car {
  const surface = roadSurfaceAt(world.surfaces, car);
  const next = stepCar(car, controls, dtMs, surface);
  if (!insideExtent(world.extent, next) || insideBlockedArea(world.map, next)) {
    return { x: car.x, y: car.y, headingDegrees: car.headingDegrees, speed: 0 };
  }
  return next;
}

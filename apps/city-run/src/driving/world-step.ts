import type { EngineMap } from "@kit/index.js";
import type { Controls } from "../input/controls";
import { stepCar } from "./car";
import type { Car } from "./car";
import { insideBlockedArea, insideExtent, mapExtent, pointInPolygon } from "./blocked";
import type { Extent, Point } from "./blocked";
import { makeSurfaceIndex, roadSurfaceAt } from "./surface";
import type { SurfaceIndex } from "./surface";

/** The map the car drives on, with the extent and the road lookup computed once. */
export interface DriveWorld {
  readonly map: EngineMap;
  readonly extent: Extent;
  readonly surfaces: SurfaceIndex;
  /** The shore of the land, when the town has one: the car cannot leave it. */
  readonly land?: readonly Point[];
  /** The shores of further lands (islands, a second shore) the car may also drive on. */
  readonly otherLands?: readonly (readonly Point[])[];
}

/**
 * Build a DriveWorld. Call once per map, not once per step. `land` is the
 * shore as a closed polygon; without it only the extent bounds the car.
 */
export function makeDriveWorld(
  map: EngineMap,
  land?: readonly Point[],
  otherLands?: readonly (readonly Point[])[],
): DriveWorld {
  const world = { map, extent: mapExtent(map), surfaces: makeSurfaceIndex(map) };
  if (land === undefined) return world;
  return otherLands === undefined || otherLands.length === 0 ? { ...world, land } : { ...world, land, otherLands };
}

/**
 * Advance the car by one step in the world. Pure, no clock.
 *
 * The surface is looked up once, at the car's current position. If the
 * stepped position would lie inside a blocked area, outside the extent or
 * off the land (in the sea, and not on a bridge),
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
  // Off every land the car may still be on a road: a bridge carries it over the water.
  const offLand =
    world.land !== undefined &&
    !pointInPolygon(next, world.land) &&
    !(world.otherLands ?? []).some((land) => pointInPolygon(next, land)) &&
    !roadSurfaceAt(world.surfaces, next).onRoad;
  if (offLand || !insideExtent(world.extent, next) || insideBlockedArea(world.map, next)) {
    return { x: car.x, y: car.y, headingDegrees: car.headingDegrees, speed: 0 };
  }
  return next;
}

// Destination choice. Pure: no clock, no Math.random, no engine import.
import type { PlaceData } from "@kit/index.js";

import { shuffled } from "./rng.js";
import type { Rng } from "./rng.js";

/** Places closer than this to the car (world units) are not chosen. */
export const DEFAULT_MIN_DISTANCE = 200;

export interface PickInput {
  places: readonly PlaceData[];
  car: { x: number; y: number };
  previousId?: string;
  rng: Rng;
  minDistance?: number;
}

/**
 * Picks a random place other than `previousId` and at least `minDistance`
 * from the car, for which `canReach` returns true. Candidates are tried in
 * shuffled order, each at most once; no call is made after a success.
 * Returns undefined when no candidate is reachable.
 */
export function pickDestination(
  input: PickInput,
  canReach: (place: PlaceData) => boolean,
): PlaceData | undefined {
  const minDistance = input.minDistance ?? DEFAULT_MIN_DISTANCE;
  const candidates = input.places.filter(
    (place) =>
      place.id !== input.previousId &&
      Math.hypot(place.x - input.car.x, place.y - input.car.y) >= minDistance,
  );
  for (const place of shuffled(candidates, input.rng)) {
    if (canReach(place)) return place;
  }
  return undefined;
}

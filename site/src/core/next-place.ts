import type { PlaceData } from "@kit/index.js";

export interface NextPlaceInput {
  places: readonly PlaceData[];
  /** The place just reached, if any. It is never chosen again. */
  currentPlaceId: string | undefined;
  /** Injected engine probe: is there a route to this place from here? */
  canReach: (place: PlaceData) => boolean;
  /** Injected random source returning a number in [0, 1). */
  rng: () => number;
}

/**
 * Picks a place other than the one just reached, among those that can be
 * reached. Returns undefined when there is none.
 */
export function pickNextPlace(input: NextPlaceInput): PlaceData | undefined {
  const candidates = input.places.filter(
    (place) => place.id !== input.currentPlaceId && input.canReach(place),
  );
  if (candidates.length === 0) return undefined;
  const raw = Math.floor(input.rng() * candidates.length);
  const index = Math.min(Math.max(raw, 0), candidates.length - 1);
  return candidates[index];
}

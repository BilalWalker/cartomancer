// The shape a view draws for the player: the `playerMarker` option.

import { outOfRange, type ViewError } from "./view-errors.js";

/** The shapes of the player marker. */
export type PlayerMarker = "arrow" | "vehicle";

/** The marker a view draws when the option is not given. */
export const DEFAULT_PLAYER_MARKER: PlayerMarker = "arrow";

/** Every allowed value of the `playerMarker` option. */
export const PLAYER_MARKERS: readonly PlayerMarker[] = ["arrow", "vehicle"];

/** Returns a ViewError naming the option and the allowed values, or nothing when the value is allowed. */
export function validatePlayerMarker(value: unknown): ViewError | undefined {
  if (value === "arrow" || value === "vehicle") return undefined;
  return outOfRange("playerMarker", 'either "arrow" or "vehicle"');
}

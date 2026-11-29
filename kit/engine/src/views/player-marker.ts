// The shape a view draws for the player: the `playerMarker` option.

import { outOfRange, type ViewError } from "./view-errors.js";

/** The shapes of the player marker. */
export type PlayerMarker = "arrow" | "vehicle";

/** The marker a view draws when the option is not given. */
export const DEFAULT_PLAYER_MARKER: PlayerMarker = "arrow";

/** Every allowed value of the `playerMarker` option. */
export const PLAYER_MARKERS: readonly PlayerMarker[] = ["arrow", "vehicle"];

/** A point in world units. */
export interface MarkerPoint {
  x: number;
  y: number;
}

/**
 * The shape of the "vehicle" marker in world units, in a flat view: a
 * rounded body and a wedge on its front. Pure, so every view can share it.
 */
export interface VehicleGeometry {
  /** The point at the middle of the front edge, ahead of the centre along the heading. */
  front: MarkerPoint;
  /** Unit vector along the heading. */
  forward: MarkerPoint;
  /** Unit vector to the right of the heading on screen (heading turned a quarter clockwise). */
  side: MarkerPoint;
  /** Body length along the heading and width across it. */
  length: number;
  width: number;
  cornerRadius: number;
  /** Centres of the four corner arcs, in drawing order, with each arc's start angle in radians. */
  corners: { centre: MarkerPoint; startRadians: number }[];
  /** The front wedge: its tip is `front`; the other two points lie behind it. */
  wedge: [MarkerPoint, MarkerPoint, MarkerPoint];
}

/** Works out the vehicle shape for a centre, a heading in degrees and an overall length. */
export function vehicleGeometry(x: number, y: number, headingDegrees: number, size: number): VehicleGeometry {
  const h = (headingDegrees * Math.PI) / 180;
  const forward = { x: Math.cos(h), y: Math.sin(h) };
  const side = { x: -forward.y, y: forward.x };
  const length = size;
  const width = size * 0.64;
  const r = size * 0.18;
  const a = length / 2 - r;
  const b = width / 2 - r;
  const at = (f: number, s: number): MarkerPoint => ({
    x: x + forward.x * f + side.x * s,
    y: y + forward.y * f + side.y * s,
  });
  const quarter = Math.PI / 2;
  const front = at(length / 2, 0);
  return {
    front,
    forward,
    side,
    length,
    width,
    cornerRadius: r,
    corners: [
      { centre: at(a, b), startRadians: h },
      { centre: at(-a, b), startRadians: h + quarter },
      { centre: at(-a, -b), startRadians: h + 2 * quarter },
      { centre: at(a, -b), startRadians: h + 3 * quarter },
    ],
    wedge: [front, at(length / 2 - size * 0.3, size * 0.2), at(length / 2 - size * 0.3, -size * 0.2)],
  };
}

/** Returns a ViewError naming the option and the allowed values, or nothing when the value is allowed. */
export function validatePlayerMarker(value: unknown): ViewError | undefined {
  if (value === "arrow" || value === "vehicle") return undefined;
  return outOfRange("playerMarker", 'either "arrow" or "vehicle"');
}

// What a whole street carries: its name and its speed. A curved road is
// many short pieces, so both are given to every road of the street the
// chosen road is part of (see `streetOf`), never to one piece alone. The
// views write the name along the street; the route finder counts a fast
// street as shorter than it is.

import { streetOf } from "./centre-line.js";
import type { Document } from "./types.js";

/** The longest name a street may have, in characters. */
export const STREET_NAME_MAX = 40;

export type StreetNameResult = { doc: Document; roads: number } | { doc: Document; error: "name-long" };

/** The name of a road, or the empty text when it has none. */
export function streetNameOf(doc: Document, roadId: string): string {
  const name = doc.roads.find((r) => r.id === roadId)?.name;
  return typeof name === "string" ? name : "";
}

/**
 * Gives the whole street of `roadId` the name (spaces at its ends are
 * dropped). An empty name takes the name away. Longer than
 * `STREET_NAME_MAX` gives `name-long`. `roads` is how many roads changed;
 * when none did, or the road is unknown, the Document is the same one.
 */
export function setStreetName(doc: Document, roadId: string, name: string): StreetNameResult {
  const wanted = name.trim();
  if (Array.from(wanted).length > STREET_NAME_MAX) return { doc, error: "name-long" };
  const street = new Set(streetOf(doc, roadId));
  let changed = 0;
  const roads = doc.roads.map((road) => {
    if (!street.has(road.id) || (road.name ?? "") === wanted) return road;
    changed += 1;
    const { name: _old, ...plain } = road;
    return wanted === "" ? plain : { ...plain, name: wanted };
  });
  return changed === 0 ? { doc, roads: 0 } : { doc: { ...doc, roads }, roads: changed };
}

/** The speeds the Road fields offer: the value kept in the map file and what it stands for. */
export const STREET_SPEEDS = { slow: 0.5, plain: 1, main: 1.4, highway: 2 } as const;

export type StreetSpeedName = keyof typeof STREET_SPEEDS;

export const STREET_SPEED_NAMES = Object.keys(STREET_SPEEDS) as StreetSpeedName[];

export function isStreetSpeedName(value: unknown): value is StreetSpeedName {
  return typeof value === "string" && (STREET_SPEED_NAMES as readonly string[]).includes(value);
}

/**
 * The offered speed a road has: the one whose value is nearest to the road's
 * `speed`, and "plain" for a road without one.
 */
export function streetSpeedOf(doc: Document, roadId: string): StreetSpeedName {
  const speed = doc.roads.find((r) => r.id === roadId)?.speed;
  if (typeof speed !== "number" || !Number.isFinite(speed) || speed <= 0) return "plain";
  let best: StreetSpeedName = "plain";
  for (const name of STREET_SPEED_NAMES) {
    if (Math.abs(STREET_SPEEDS[name] - speed) < Math.abs(STREET_SPEEDS[best] - speed)) best = name;
  }
  return best;
}

/**
 * Gives the whole street of `roadId` one of the offered speeds. "plain" is
 * kept as no field at all. `roads` is how many roads changed; when none
 * did, or the road is unknown, the Document is the same one.
 */
export function setStreetSpeed(doc: Document, roadId: string, speed: StreetSpeedName): { doc: Document; roads: number } {
  if (!isStreetSpeedName(speed)) return { doc, roads: 0 };
  const wanted = speed === "plain" ? undefined : STREET_SPEEDS[speed];
  const street = new Set(streetOf(doc, roadId));
  let changed = 0;
  const roads = doc.roads.map((road) => {
    if (!street.has(road.id) || road.speed === wanted) return road;
    changed += 1;
    const { speed: _old, ...plain } = road;
    return wanted === undefined ? plain : { ...plain, speed: wanted };
  });
  return changed === 0 ? { doc, roads: 0 } : { doc: { ...doc, roads }, roads: changed };
}

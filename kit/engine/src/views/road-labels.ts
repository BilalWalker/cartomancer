// Street names. A road may carry a `name`; roads of one name that follow one
// another are one street. A view writes the name along the street: upright,
// only where the street runs straight enough for the text and is long enough
// on the screen, repeated along a long street, and never over another street
// name. Wide streets get their names first. A map with no named road draws
// nothing here.

import type { EngineMap, Notice } from "../types.js";
import type { Camera } from "./camera.js";
import type { CanvasInterface } from "./canvas-interface.js";
import type { ResolvedStyle } from "./style.js";
import { isViewError, type ViewError } from "./view-errors.js";

interface Point {
  x: number;
  y: number;
}

/** The size of a street name, in CSS pixels. */
export const ROAD_LABEL_FONT_PX = 11;

/** A street shorter on the screen than its name times this gets no name. */
export const ROAD_LABEL_ROOM = 1.4;

/** The least distance along a street between two copies of its name, in CSS pixels. */
export const ROAD_LABEL_REPEAT_PX = 420;

/** Candidate spots are tried this far apart along a street, in CSS pixels. */
export const ROAD_LABEL_STEP_PX = 40;

/** The stretch under a name may be at most this much longer than the straight line between its ends. */
export const ROAD_LABEL_BEND = 1.06;

/** The most names one view draws. */
export const ROAD_LABEL_MAX = 60;

/** How see-through the text is, so that it reads as part of the ground. */
export const ROAD_LABEL_ALPHA = 0.78;

/** One street: its name, its widest road, and its points in order. */
export interface NamedStreet {
  name: string;
  width: number;
  points: Point[];
}

/** One placed name: where its middle is on the screen, and its turn in radians (always upright). */
export interface RoadLabel {
  name: string;
  x: number;
  y: number;
  angle: number;
  width: number;
  height: number;
}

const streetsOf = new WeakMap<EngineMap, NamedStreet[]>();

/**
 * The named streets of a map: roads with the same non-empty name that join
 * end to end are walked as one line. Where three or more roads of a name
 * meet, the street ends and new ones start. Widest first, then by name.
 */
export function namedStreets(map: EngineMap): NamedStreet[] {
  const known = streetsOf.get(map);
  if (known !== undefined) return known;
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const byName = new Map<string, typeof map.roads>();
  for (const road of map.roads) {
    const name = typeof road.name === "string" ? road.name.trim() : "";
    if (name === "") continue;
    const list = byName.get(name);
    if (list) list.push(road);
    else byName.set(name, [road]);
  }
  const streets: NamedStreet[] = [];
  for (const [name, roads] of byName) {
    const touching = new Map<string, typeof map.roads>();
    for (const road of roads) {
      for (const id of [road.fromNodeId, road.toNodeId]) {
        const list = touching.get(id);
        if (list) list.push(road);
        else touching.set(id, [road]);
      }
    }
    const used = new Set<string>();
    const walk = (first: (typeof roads)[number]): void => {
      used.add(first.id);
      const ids = [first.fromNodeId, first.toNodeId];
      let width = first.width;
      for (const forward of [true, false]) {
        let road = first;
        for (;;) {
          const end = forward ? (ids[ids.length - 1] as string) : (ids[0] as string);
          const here = touching.get(end) ?? [];
          if (here.length !== 2) break;
          const next = here[0] === road ? here[1] : here[0];
          if (next === undefined || used.has(next.id)) break;
          used.add(next.id);
          width = Math.max(width, next.width);
          const far = next.fromNodeId === end ? next.toNodeId : next.fromNodeId;
          if (forward) ids.push(far);
          else ids.unshift(far);
          road = next;
        }
      }
      const points: Point[] = [];
      for (const id of ids) {
        const node = nodes.get(id);
        if (node !== undefined && Number.isFinite(node.x) && Number.isFinite(node.y)) points.push({ x: node.x, y: node.y });
      }
      if (points.length >= 2) streets.push({ name, width, points });
    };
    // Start at the loose ends, so a street is walked from one end to the other.
    for (const road of roads) {
      if (used.has(road.id)) continue;
      const loose = [road.fromNodeId, road.toNodeId].some((id) => (touching.get(id) ?? []).length !== 2);
      if (loose) walk(road);
    }
    for (const road of roads) if (!used.has(road.id)) walk(road);
  }
  streets.sort((a, b) => b.width - a.width || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  streetsOf.set(map, streets);
  return streets;
}

/** The point at distance `at` along a screen line with the running lengths `sums`. */
function along(line: readonly Point[], sums: readonly number[], at: number): Point {
  let i = 1;
  while (i < sums.length - 1 && (sums[i] as number) < at) i += 1;
  const a = line[i - 1] as Point;
  const b = line[i] as Point;
  const span = (sums[i] as number) - (sums[i - 1] as number);
  const t = span > 0 ? (at - (sums[i - 1] as number)) / span : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Where the street names go on the screen. `project` takes a map point to
 * the screen (or says why not); `measure` gives the width of a name in CSS
 * pixels. Pure: the same inputs give the same labels.
 */
export function placeRoadLabels(
  streets: readonly NamedStreet[],
  project: (point: Point) => Point | ViewError,
  viewport: { width: number; height: number },
  measure: (name: string) => number,
  fontPx: number = ROAD_LABEL_FONT_PX,
): RoadLabel[] {
  const labels: RoadLabel[] = [];
  const discs: { x: number; y: number; r: number }[] = [];
  const radius = fontPx * 0.75;
  for (const street of streets) {
    if (labels.length >= ROAD_LABEL_MAX) break;
    // The stretches of the street that can be put on the screen.
    const runs: Point[][] = [[]];
    for (const point of street.points) {
      const s = project(point);
      if (isViewError(s) || !Number.isFinite(s.x) || !Number.isFinite(s.y)) {
        if ((runs[runs.length - 1] as Point[]).length > 0) runs.push([]);
        continue;
      }
      (runs[runs.length - 1] as Point[]).push(s);
    }
    const width = measure(street.name);
    if (!(width > 0)) continue;
    for (const line of runs) {
      if (line.length < 2) continue;
      const sums = [0];
      for (let i = 1; i < line.length; i += 1) {
        const a = line[i - 1] as Point;
        const b = line[i] as Point;
        sums.push((sums[i - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
      }
      const total = sums[sums.length - 1] as number;
      if (total < width * ROAD_LABEL_ROOM) continue;
      let lastAt = -Infinity;
      // Try the middle of the street first, then outwards, so a short street is named in its middle.
      const spots: number[] = [];
      for (let offset = 0; total / 2 + offset <= total - width / 2 || total / 2 - offset >= width / 2; offset += ROAD_LABEL_STEP_PX) {
        if (total / 2 + offset <= total - width / 2) spots.push(total / 2 + offset);
        if (offset > 0 && total / 2 - offset >= width / 2) spots.push(total / 2 - offset);
      }
      const placedAt: number[] = [];
      for (const at of spots) {
        if (labels.length >= ROAD_LABEL_MAX) break;
        if (placedAt.some((p) => Math.abs(p - at) < ROAD_LABEL_REPEAT_PX)) continue;
        const from = along(line, sums, at - width / 2);
        const to = along(line, sums, at + width / 2);
        const chord = Math.hypot(to.x - from.x, to.y - from.y);
        // Too bent under the text, or folded by the projection.
        if (chord <= 0 || width > chord * ROAD_LABEL_BEND) continue;
        const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        if (mid.x < width / 2 || mid.y < fontPx || mid.x > viewport.width - width / 2 || mid.y > viewport.height - fontPx) continue;
        // The name as a row of discs, for a cheap test against the names already placed.
        const count = Math.max(2, Math.ceil(chord / radius));
        const mine = Array.from({ length: count + 1 }, (_, k) => ({
          x: from.x + ((to.x - from.x) * k) / count,
          y: from.y + ((to.y - from.y) * k) / count,
          r: radius,
        }));
        if (mine.some((m) => discs.some((d) => Math.hypot(m.x - d.x, m.y - d.y) < m.r + d.r))) continue;
        let angle = Math.atan2(to.y - from.y, to.x - from.x);
        if (angle > Math.PI / 2) angle -= Math.PI;
        else if (angle <= -Math.PI / 2) angle += Math.PI;
        labels.push({ name: street.name, x: mid.x, y: mid.y, angle, width, height: fontPx });
        discs.push(...mine);
        placedAt.push(at);
        lastAt = at;
      }
      void lastAt;
    }
  }
  return labels;
}

/**
 * Writes the street names of the map: each in the place label text colour
 * over a soft edge in the place label background colour, so it reads on any
 * road. `project` defaults to the flat camera. Draws nothing, and measures
 * nothing, for a map with no named road.
 */
export function drawRoadLabels(
  canvas: CanvasInterface,
  map: EngineMap,
  style: ResolvedStyle,
  camera: Camera,
  project: (point: Point) => Point | ViewError,
): Notice[] {
  const streets = namedStreets(map);
  if (streets.length === 0) return [];
  const font = `${ROAD_LABEL_FONT_PX}px sans-serif`;
  const widths = new Map<string, number>();
  const measure = (name: string): number => {
    const known = widths.get(name);
    if (known !== undefined) return known;
    const width = canvas.measureText(name, font).width;
    widths.set(name, width);
    return width;
  };
  const labels = placeRoadLabels(streets, project, { width: camera.viewportWidth, height: camera.viewportHeight }, measure);
  if (labels.length === 0) return [];
  canvas.save();
  canvas.setLineDash([]);
  for (const label of labels) {
    canvas.save();
    canvas.translate(label.x, label.y);
    canvas.rotate(label.angle);
    canvas.setGlobalAlpha(ROAD_LABEL_ALPHA);
    canvas.setFillColor(style.placeLabelBackgroundColor);
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      canvas.drawText(label.name, dx, dy, font, "center");
    }
    canvas.setFillColor(style.placeLabelTextColor);
    canvas.drawText(label.name, 0, 0, font, "center");
    canvas.restore();
  }
  canvas.restore();
  return [];
}

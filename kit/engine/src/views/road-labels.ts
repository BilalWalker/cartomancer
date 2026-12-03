// Street names. A road may carry a `name`; roads of one name that follow one
// another are one street. A view writes the name along the street: upright,
// only where the street runs straight enough for the text and is long enough
// on the screen, repeated along a long street, and never over another street
// name. Wide streets get their names first. A map with no named road draws
// nothing here.

import type { EngineMap, Notice } from "../types.js";
import type { Camera } from "./camera.js";
import type { CanvasInterface, CanvasLayer } from "./canvas-interface.js";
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

/**
 * A street's name can stand at its middle and at every multiple of this
 * distance from the middle, in map units. The spots are places on the map,
 * not on the screen: a name stays on its spot of the street while the view
 * moves, turns or zooms, and only appears or goes.
 */
export const ROAD_LABEL_SPOT_STEP = 48;

/** The slope of the street is measured this far to each side of a spot, in map units. */
const SPOT_PROBE = 6;

/** The stretch under a name may be at most this much longer than the straight line between its ends. */
export const ROAD_LABEL_BEND = 1.06;

/** The most names one view draws. */
export const ROAD_LABEL_MAX = 60;

/** How see-through the text is, so that it reads as part of the ground. */
export const ROAD_LABEL_ALPHA = 0.78;

/** The most names a view draws that follows a moving player, where every frame is drawn anew. */
export const ROAD_LABEL_MAX_MOVING = 14;

/** In such a view, the most spots tried on one stretch of a street that blocks hide. */
export const ROAD_LABEL_TRIES_MOVING = 3;

/** One street: its name, its widest road, its points in order, each with the height of the road there. */
export interface NamedStreet {
  name: string;
  width: number;
  points: StreetPoint[];
  /** The ids of the roads of the street; absent for a street made by hand in a test. */
  roadIds?: string[];
}

/** A point of a street: where it is on the map and how high the road stands there (0 or absent on the ground). */
export interface StreetPoint extends Point {
  height?: number;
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
      const roadIds = [first.id];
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
          roadIds.push(next.id);
          width = Math.max(width, next.width);
          const far = next.fromNodeId === end ? next.toNodeId : next.fromNodeId;
          if (forward) ids.push(far);
          else ids.unshift(far);
          road = next;
        }
      }
      const points: StreetPoint[] = [];
      for (const id of ids) {
        const node = nodes.get(id);
        if (node === undefined || !Number.isFinite(node.x) || !Number.isFinite(node.y)) continue;
        const raised = typeof node.elevation === "number" && Number.isFinite(node.elevation) && node.elevation > 0;
        points.push(raised ? { x: node.x, y: node.y, height: node.elevation as number } : { x: node.x, y: node.y });
      }
      if (points.length >= 2) streets.push({ name, width, points, roadIds });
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

/** A street is looked at only within this many CSS pixels of the view's edges. */
export const ROAD_LABEL_MARGIN_PX = 60;

/**
 * The part of the segment a-b inside the box, or undefined when none of it
 * is. A street that runs far off the screen (in a tilted view a far point
 * may land a million pixels away) is cut to what can carry a name.
 */
function clipToBox(a: Point, b: Point, left: number, top: number, right: number, bottom: number): [Point, Point] | undefined {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const edges: Array<[number, number]> = [
    [-dx, a.x - left],
    [dx, right - a.x],
    [-dy, a.y - top],
    [dy, bottom - a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return undefined;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return undefined;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return undefined;
      if (t < t1) t1 = t;
    }
  }
  return [
    t0 === 0 ? a : { x: a.x + dx * t0, y: a.y + dy * t0 },
    t1 === 1 ? b : { x: a.x + dx * t1, y: a.y + dy * t1 },
  ];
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

/** How far along a street each of its points lies, in map units; worked out once for a street. */
const lengthsOf = new WeakMap<NamedStreet, number[]>();

function lengthsAlong(street: NamedStreet): number[] {
  let sums = lengthsOf.get(street);
  if (sums === undefined) {
    sums = [0];
    for (let i = 1; i < street.points.length; i += 1) {
      const a = street.points[i - 1] as Point;
      const b = street.points[i] as Point;
      sums.push((sums[i - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
    }
    lengthsOf.set(street, sums);
  }
  return sums;
}

/** The point of a street at a distance along it, with the height of the road there. */
function spotAt(street: NamedStreet, sums: readonly number[], at: number): { point: Point; height: number } {
  let i = 1;
  while (i < sums.length - 1 && (sums[i] as number) < at) i += 1;
  const a = street.points[i - 1] as StreetPoint;
  const b = street.points[i] as StreetPoint;
  const span = (sums[i] as number) - (sums[i - 1] as number);
  const t = span > 0 ? Math.min(1, Math.max(0, (at - (sums[i - 1] as number)) / span)) : 0;
  const ha = a.height ?? 0;
  const hb = b.height ?? 0;
  return { point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, height: ha + (hb - ha) * t };
}

/**
 * The spots of a street in the order they are tried: the middle first, then
 * the spots at even multiples of ever smaller steps (so the spots a far view
 * shows are among those a near view shows), nearer to the middle first.
 */
function spotOrder(count: number): number[] {
  const order: { k: number; rank: number }[] = [];
  for (let k = -count; k <= count; k += 1) {
    let rank = 0;
    if (k === 0) rank = 64;
    else for (let m = Math.abs(k); m % 2 === 0; m /= 2) rank += 1;
    order.push({ k, rank });
  }
  order.sort((p, q) => q.rank - p.rank || Math.abs(p.k) - Math.abs(q.k) || p.k - q.k);
  return order.map((o) => o.k);
}

/**
 * Where the street names go on the screen. `project` takes a map point (and
 * the height of the road there) to the screen, or says why not; `measure`
 * gives the width of a name in CSS pixels; at most `most` names are placed.
 *
 * A name stands only on fixed spots of its street (see
 * `ROAD_LABEL_SPOT_STEP`), so it does not slide along the street when the
 * view moves: it is where it is on the map, as the street is. Two copies of
 * a name keep `ROAD_LABEL_REPEAT_PX` apart on the screen. Pure: the same
 * inputs give the same labels.
 */
export function placeRoadLabels(
  streets: readonly NamedStreet[],
  project: (point: Point, height: number) => Point | ViewError,
  viewport: { width: number; height: number },
  measure: (name: string) => number,
  fontPx: number = ROAD_LABEL_FONT_PX,
  most: number = ROAD_LABEL_MAX,
  avoid: {
    rects?: readonly { x: number; y: number; width: number; height: number }[];
    discs?: readonly { x: number; y: number; r: number }[];
    covered?: (x: number, y: number) => boolean;
    /** The most spots of one street that may be found hidden before the street is left; every spot when left out. */
    tries?: number;
  } = {},
): RoadLabel[] {
  const labels: RoadLabel[] = [];
  // What a name may not touch: the names placed before it, and the place markers given. Each is
  // a group of discs with the box round them, so a name is compared only with groups near it.
  interface Group {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    discs: readonly { x: number; y: number; r: number }[];
  }
  const groupOf = (discs: readonly { x: number; y: number; r: number }[]): Group => {
    const group = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity, discs };
    for (const d of discs) {
      group.minX = Math.min(group.minX, d.x - d.r);
      group.minY = Math.min(group.minY, d.y - d.r);
      group.maxX = Math.max(group.maxX, d.x + d.r);
      group.maxY = Math.max(group.maxY, d.y + d.r);
    }
    return group;
  };
  const groups: Group[] = (avoid.discs ?? []).map((d) => groupOf([d]));
  /** True when one of the discs touches a disc placed before. */
  const touchesPlaced = (mine: readonly { x: number; y: number; r: number }[]): boolean => {
    const box = groupOf(mine);
    for (const group of groups) {
      if (group.minX > box.maxX || group.maxX < box.minX || group.minY > box.maxY || group.maxY < box.minY) continue;
      for (const m of mine) {
        for (const d of group.discs) {
          if (Math.hypot(m.x - d.x, m.y - d.y) < m.r + d.r) return true;
        }
      }
    }
    return false;
  };
  const rects = avoid.rects ?? [];
  /** True when the disc touches one of the rectangles to keep clear of. */
  const onRect = (m: { x: number; y: number; r: number }): boolean =>
    rects.some((rect) => {
      const nx = Math.min(rect.x + rect.width, Math.max(rect.x, m.x));
      const ny = Math.min(rect.y + rect.height, Math.max(rect.y, m.y));
      return Math.hypot(m.x - nx, m.y - ny) < m.r;
    });
  const radius = fontPx * 0.75;
  const covered = avoid.covered;
  const place = (point: Point, height: number): Point | undefined => {
    const s = project(point, height);
    if (isViewError(s) || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return undefined;
    return s;
  };
  for (const street of streets) {
    if (labels.length >= most) break;
    const width = measure(street.name);
    if (!(width > 0)) continue;
    const sums = lengthsAlong(street);
    const total = sums[sums.length - 1] as number;
    if (!(total > 0)) continue;
    const mine: Point[] = [];
    let tried = 0;
    for (const k of spotOrder(Math.floor(total / 2 / ROAD_LABEL_SPOT_STEP))) {
      if (labels.length >= most) break;
      const at = total / 2 + k * ROAD_LABEL_SPOT_STEP;
      // Where the spot is on the screen, and how many pixels a map unit of the street takes there.
      const centre = spotAt(street, sums, at);
      const middle = place(centre.point, centre.height);
      if (middle === undefined) continue;
      if (middle.x < width / 2 || middle.y < fontPx || middle.x > viewport.width - width / 2 || middle.y > viewport.height - fontPx) continue;
      if (mine.some((m) => Math.hypot(m.x - middle.x, m.y - middle.y) < ROAD_LABEL_REPEAT_PX)) continue;
      const probe = Math.min(SPOT_PROBE, total / 2);
      const before = spotAt(street, sums, at - probe);
      const after = spotAt(street, sums, at + probe);
      const p0 = place(before.point, before.height);
      const p1 = place(after.point, after.height);
      if (p0 === undefined || p1 === undefined) continue;
      const scale = Math.hypot(p1.x - p0.x, p1.y - p0.y) / (2 * probe);
      if (!(scale > 0)) continue;
      // The name needs its width of street to each side of the spot, and a little more.
      const half = (width * ROAD_LABEL_ROOM) / 2 / scale;
      if (at - half < 0 || at + half > total) continue;
      const start = spotAt(street, sums, at - width / 2 / scale);
      const end = spotAt(street, sums, at + width / 2 / scale);
      const from = place(start.point, start.height);
      const to = place(end.point, end.height);
      if (from === undefined || to === undefined) continue;
      const chord = Math.hypot(to.x - from.x, to.y - from.y);
      // The stretch under the text, measured through the spot: too bent, or folded by the projection.
      const through = Math.hypot(middle.x - from.x, middle.y - from.y) + Math.hypot(to.x - middle.x, to.y - middle.y);
      if (chord <= 0 || through > chord * ROAD_LABEL_BEND || chord < width / ROAD_LABEL_ROOM) continue;
      // The name as a row of discs, for a cheap test against the names already placed.
      const count = Math.max(2, Math.ceil(chord / radius));
      const discs = Array.from({ length: count + 1 }, (_, n) => ({
        x: from.x + ((to.x - from.x) * n) / count,
        y: from.y + ((to.y - from.y) * n) / count,
        r: radius,
      }));
      if (discs.some(onRect) || touchesPlaced(discs)) continue;
      if (covered !== undefined) {
        // Each try costs a look at the blocks about the spot: a view drawn every frame leaves a
        // street after a few, where a town's walls hide it all along.
        tried += 1;
        if (avoid.tries !== undefined && tried > avoid.tries) break;
        // Both ends, the middle and the quarter points: a block narrower than the gaps between
        // them cannot hide much of the name.
        const sample = [0, 0.25, 0.5, 0.75, 1].map((share) => discs[Math.round(share * (discs.length - 1))] as { x: number; y: number });
        if (sample.some((m) => covered(m.x, m.y))) continue;
      }
      let angle = Math.atan2(to.y - from.y, to.x - from.x);
      if (angle > Math.PI / 2) angle -= Math.PI;
      else if (angle <= -Math.PI / 2) angle += Math.PI;
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      labels.push({ name: street.name, x: mid.x, y: mid.y, angle, width, height: fontPx });
      groups.push(groupOf(discs));
      mine.push(middle);
    }
  }
  return labels;
}

export interface RoadLabelOptions {
  /** Only streets with a road in this set are looked at: the roads a view found to be in sight. */
  roadIds?: ReadonlySet<string>;
  /** Rectangles on the screen a street name must not touch: the place labels of the frame. */
  avoidRects?: readonly { x: number; y: number; width: number; height: number }[];
  /** Discs on the screen a street name must not touch: the place markers of the frame. */
  avoidDiscs?: readonly { x: number; y: number; r: number }[];
  /**
   * True for a screen point that something standing on the map hides (a
   * raised block in front of the street). A name is not written where one of
   * the points along it is hidden; the next free spot of the street is taken.
   */
  covered?: (x: number, y: number) => boolean;
  /**
   * The view follows a moving player and draws every frame anew: fewer names
   * (`ROAD_LABEL_MAX_MOVING`), and each name is written once onto a small
   * layer of its own and that picture is drawn each frame, because writing
   * turned text is slow and drawing a small picture is not.
   */
  moving?: boolean;
}

/** A name written once: its layer and its size in CSS pixels. */
interface NamePicture {
  layer: CanvasLayer;
  width: number;
  height: number;
}

/** Space round the text on its layer, for the soft edge, in CSS pixels. */
const PICTURE_PAD_PX = 2;

/** The most name pictures one canvas keeps; past it names are written as text. */
const PICTURE_MAX = 240;

/** The pictures of the names, per canvas, by name and colours. `null`: the layer could not be made. */
const pictures = new WeakMap<object, Map<string, NamePicture | null>>();

const EDGE: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/** Writes a name with its soft edge, its middle at (0, 0) of the current transform. */
function writeName(canvas: CanvasInterface, name: string, font: string, style: ResolvedStyle, x = 0, y = 0): void {
  canvas.setFillColor(style.placeLabelBackgroundColor);
  for (const [dx, dy] of EDGE) canvas.drawText(name, x + dx, y + dy, font, "center");
  canvas.setFillColor(style.placeLabelTextColor);
  canvas.drawText(name, x, y, font, "center");
}

function pictureOf(canvas: CanvasInterface, name: string, width: number, font: string, style: ResolvedStyle): NamePicture | null {
  let known = pictures.get(canvas);
  if (known === undefined) {
    known = new Map();
    pictures.set(canvas, known);
  }
  const key = `${name}|${style.placeLabelTextColor}|${style.placeLabelBackgroundColor}`;
  const had = known.get(key);
  if (had !== undefined) return had;
  if (known.size >= PICTURE_MAX) return null;
  const w = Math.ceil(width) + 2 * PICTURE_PAD_PX;
  const h = ROAD_LABEL_FONT_PX + 2 * PICTURE_PAD_PX + 2;
  const layer = canvas.createLayer(w, h);
  if (isViewError(layer)) {
    known.set(key, null);
    return null;
  }
  layer.clear();
  writeName(layer.canvas, name, font, style, w / 2, h / 2);
  const made = { layer, width: w, height: h };
  known.set(key, made);
  return made;
}

/** The width of each name in the label font, measured once per canvas and name. */
const measured = new WeakMap<object, Map<string, number>>();

/**
 * Writes the street names of the map: each in the place label text colour
 * over a soft edge in the place label background colour, so it reads on any
 * road. Draws nothing, and measures nothing, for a map with no named road.
 */
export function drawRoadLabels(
  canvas: CanvasInterface,
  map: EngineMap,
  style: ResolvedStyle,
  camera: Camera,
  project: (point: Point, height: number) => Point | ViewError,
  options: RoadLabelOptions = {},
): Notice[] {
  const all = namedStreets(map);
  if (all.length === 0) return [];
  const inSight = options.roadIds;
  const streets = inSight === undefined ? all : all.filter((s) => s.roadIds === undefined || s.roadIds.some((id) => inSight.has(id)));
  if (streets.length === 0) return [];
  const font = `${ROAD_LABEL_FONT_PX}px sans-serif`;
  let widths = measured.get(canvas);
  if (widths === undefined) {
    widths = new Map<string, number>();
    measured.set(canvas, widths);
  }
  const known = widths;
  const measure = (name: string): number => {
    const width = known.get(name);
    if (width !== undefined) return width;
    const fresh = canvas.measureText(name, font).width;
    known.set(name, fresh);
    return fresh;
  };
  const labels = placeRoadLabels(
    streets,
    project,
    { width: camera.viewportWidth, height: camera.viewportHeight },
    measure,
    ROAD_LABEL_FONT_PX,
    options.moving === true ? ROAD_LABEL_MAX_MOVING : ROAD_LABEL_MAX,
    {
      ...(options.avoidRects === undefined ? {} : { rects: options.avoidRects }),
      ...(options.avoidDiscs === undefined ? {} : { discs: options.avoidDiscs }),
      ...(options.covered === undefined ? {} : { covered: options.covered }),
      ...(options.moving === true ? { tries: ROAD_LABEL_TRIES_MOVING } : {}),
    },
  );

  if (labels.length === 0) return [];
  canvas.save();
  canvas.setLineDash([]);
  for (const label of labels) {
    canvas.save();
    canvas.translate(label.x, label.y);
    canvas.rotate(label.angle);
    canvas.setGlobalAlpha(ROAD_LABEL_ALPHA);
    const picture = options.moving === true ? pictureOf(canvas, label.name, label.width, font, style) : null;
    if (picture !== null) {
      canvas.drawImage(picture.layer.image, -picture.width / 2, -picture.height / 2, picture.width, picture.height);
    } else {
      writeName(canvas, label.name, font, style);
    }
    canvas.restore();
  }
  canvas.restore();
  return [];
}

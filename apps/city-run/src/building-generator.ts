// Seeded generator for City Run's buildings. Pure code, no kit import:
// the parts it returns have the shape of the map file's block props.
import { createRng, shuffled, type Rng } from "./run/rng.js";

export type ShapeFamily = "l" | "u" | "tower-on-base" | "stepped-roof";

export const SHAPE_FAMILIES: readonly ShapeFamily[] = ["l", "u", "tower-on-base", "stepped-roof"];

/** One part of a building, shaped like a block prop of the map file. */
export interface BuildingPart {
  id: string;
  kind: "building" | "house" | "tower";
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDegrees: number;
  blockHeight: number;
  /** The roof colour and the wall colour, where the map gives its buildings their own. */
  color?: string;
  sideColor?: string;
}

export interface BuildingSite {
  id: string;
  /** Centre of the street block the building stands in. */
  cx: number;
  cy: number;
  /** Any angle. 0 and 90 are placed exactly; other angles are rounded to 0.1 unit. */
  rotationDegrees: number;
}

export interface GeneratedBuilding {
  id: string;
  /** Present for a composite building, absent for a simple one. */
  family?: ShapeFamily;
  parts: BuildingPart[];
}

export interface Point2 {
  x: number;
  y: number;
}

/** What the placement checks look at. Optional: without it nothing is checked. */
export interface PlacementContext {
  nodes: readonly { id: string; x: number; y: number }[];
  roads: readonly { fromNodeId: string; toNodeId: string; width: number }[];
  blockedAreas: readonly { polygon: readonly Point2[] }[];
}

/** Every building fits in a square of this side, centred on its site. */
export const ENVELOPE = 48;
const HALF = ENVELOPE / 2;
/** Share of simple buildings, drawn once per seed between these two. */
const SIMPLE_SHARE_LOW = 0.3;
const SIMPLE_SHARE_SPREAD = 0.05;
/** Space kept between a part and a road edge. */
const ROAD_MARGIN = 1;
const MIN_HEIGHT = 3;
const MAX_HEIGHT = 40;
/** Random numbers drawn for each site, whatever it turns out to be. */
const DRAWS_PER_SITE = 12;

interface LocalBox {
  x: number;
  y: number;
  w: number;
  h: number;
  height: number;
}

function between(rng: number, low: number, high: number): number {
  return low + rng * (high - low);
}

/** Whole units, so that touching edges meet exactly. */
function dim(rng: number, low: number, high: number): number {
  return Math.round(between(rng, low, high));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clampHeight(value: number): number {
  return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, round1(value)));
}

/** A wide low base along the south edge, one tall wing on the north-west corner. */
function shapeL(d: readonly number[]): LocalBox[] {
  const baseDepth = dim(d[0] as number, 20, 28);
  const baseHeight = between(d[1] as number, 6, 14);
  const wingWidth = dim(d[2] as number, 16, 24);
  const wingHeight = baseHeight + between(d[3] as number, 8, 22);
  const wingDepth = ENVELOPE - baseDepth;
  return [
    { x: 0, y: HALF - baseDepth / 2, w: ENVELOPE, h: baseDepth, height: baseHeight },
    { x: -HALF + wingWidth / 2, y: -HALF + wingDepth / 2, w: wingWidth, h: wingDepth, height: wingHeight },
  ];
}

/** A base with two tall arms at its ends and a notch between them. */
function shapeU(d: readonly number[]): LocalBox[] {
  const baseDepth = dim(d[0] as number, 16, 22);
  const baseHeight = between(d[1] as number, 6, 12);
  const armWidth = dim(d[2] as number, 14, 18);
  const armHeightA = baseHeight + between(d[3] as number, 8, 20);
  const armHeightB = baseHeight + between(d[4] as number, 8, 20);
  const armDepth = ENVELOPE - baseDepth;
  return [
    { x: 0, y: HALF - baseDepth / 2, w: ENVELOPE, h: baseDepth, height: baseHeight },
    { x: -HALF + armWidth / 2, y: -HALF + armDepth / 2, w: armWidth, h: armDepth, height: armHeightA },
    { x: HALF - armWidth / 2, y: -HALF + armDepth / 2, w: armWidth, h: armDepth, height: armHeightB },
  ];
}

/** A wide low base with a narrow, much taller tower behind it. */
function shapeTower(d: readonly number[]): LocalBox[] {
  const baseDepth = dim(d[0] as number, 20, 28);
  const baseHeight = between(d[1] as number, 6, 12);
  const towerWidth = dim(d[2] as number, 16, 24);
  const towerDepth = Math.min(dim(d[3] as number, 16, 24), ENVELOPE - baseDepth);
  const towerHeight = baseHeight + between(d[4] as number, 14, 28);
  const slack = HALF - towerWidth / 2;
  const towerX = Math.round(((d[5] as number) * 2 - 1) * slack * 0.6);
  return [
    { x: 0, y: HALF - baseDepth / 2, w: ENVELOPE, h: baseDepth, height: baseHeight },
    { x: towerX, y: HALF - baseDepth - towerDepth / 2, w: towerWidth, h: towerDepth, height: towerHeight },
  ];
}

/** Three or four steps side by side, each taller and shallower than the last. */
function shapeStepped(d: readonly number[]): LocalBox[] {
  const steps = (d[0] as number) < 0.5 ? 3 : 4;
  const stepWidth = ENVELOPE / steps;
  let height = between(d[1] as number, 5, 9);
  const boxes: LocalBox[] = [];
  for (let i = 0; i < steps; i += 1) {
    const depth = ENVELOPE - 2 - i * (steps === 3 ? 8 : 6);
    boxes.push({ x: -HALF + stepWidth * (i + 0.5), y: 0, w: stepWidth, h: depth, height });
    height += between(d[2 + i] as number, 5, 8);
  }
  return boxes;
}

const FAMILY_BUILDERS: Record<ShapeFamily, (d: readonly number[]) => LocalBox[]> = {
  l: shapeL,
  u: shapeU,
  "tower-on-base": shapeTower,
  "stepped-roof": shapeStepped,
};

/** A local offset turned by the site's angle. Quarter turns stay exact. */
function turn(lx: number, ly: number, degrees: number): Point2 {
  const quarter = ((degrees % 360) + 360) % 360;
  if (quarter === 0) return { x: lx, y: ly };
  if (quarter === 90) return { x: -ly, y: lx };
  if (quarter === 180) return { x: -lx, y: -ly };
  if (quarter === 270) return { x: ly, y: -lx };
  const rad = (degrees * Math.PI) / 180;
  return {
    x: round1(lx * Math.cos(rad) - ly * Math.sin(rad)),
    y: round1(lx * Math.sin(rad) + ly * Math.cos(rad)),
  };
}

/** Turns local boxes into parts at the site: mirrored or not, turned by the site's angle. */
function placeBoxes(
  boxes: readonly LocalBox[],
  site: BuildingSite,
  mirror: boolean,
  buildingId: string,
): BuildingPart[] {
  return boxes.map((box, index) => {
    const lx = mirror ? -box.x : box.x;
    const ly = box.y;
    const { x: wx, y: wy } = turn(lx, ly, site.rotationDegrees);
    const height = clampHeight(box.height);
    return {
      id: `${buildingId}-${index}`,
      kind: height >= 28 ? "tower" : "building",
      x: site.cx + wx,
      y: site.cy + wy,
      width: box.w,
      height: box.h,
      rotationDegrees: site.rotationDegrees,
      blockHeight: height,
    };
  });
}

function simplePart(site: BuildingSite, d: readonly number[]): BuildingPart {
  const house = (d[0] as number) < 0.4;
  const height = house ? between(d[1] as number, 6, 10) : between(d[1] as number, 12, 24);
  return {
    id: `${site.id}-0`,
    kind: house ? "house" : "building",
    x: site.cx,
    y: site.cy,
    width: house ? 24 : 40,
    height: house ? 20 : 34,
    rotationDegrees: site.rotationDegrees,
    blockHeight: clampHeight(height),
  };
}

// ---- placement checks ----
// A part may be turned by any angle. The checks move the road or the area
// into the part's own frame, where its footprint is an upright rectangle.

interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The part's footprint in the world, for a part turned by 0, 90, 180 or 270 degrees. */
export function partRect(part: BuildingPart): Rect {
  const turned = Math.abs(part.rotationDegrees) % 180 === 90;
  const halfW = (turned ? part.height : part.width) / 2;
  const halfH = (turned ? part.width : part.height) / 2;
  return { minX: part.x - halfW, minY: part.y - halfH, maxX: part.x + halfW, maxY: part.y + halfH };
}

function pointInRect(p: Point2, r: Rect): boolean {
  return p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY;
}

function pointInPolygon(p: Point2, polygon: readonly Point2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i] as Point2;
    const b = polygon[j] as Point2;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function cross(o: Point2, a: Point2, b: Point2): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function segmentsCross(a: Point2, b: Point2, c: Point2, d: Point2): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function rectCorners(r: Rect): Point2[] {
  return [
    { x: r.minX, y: r.minY },
    { x: r.maxX, y: r.minY },
    { x: r.maxX, y: r.maxY },
    { x: r.minX, y: r.maxY },
  ];
}

/** True when the rectangle and the polygon share any area or boundary. */
function rectHitsPolygon(r: Rect, polygon: readonly Point2[]): boolean {
  const corners = rectCorners(r);
  if (corners.some((c) => pointInPolygon(c, polygon))) return true;
  if (polygon.some((v) => pointInRect(v, r))) return true;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i] as Point2;
    const b = polygon[(i + 1) % polygon.length] as Point2;
    for (let k = 0; k < 4; k += 1) {
      if (segmentsCross(a, b, corners[k] as Point2, corners[(k + 1) % 4] as Point2)) return true;
    }
  }
  return false;
}

function pointSegmentDistance(p: Point2, a: Point2, b: Point2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function pointRectDistance(p: Point2, r: Rect): number {
  const dx = Math.max(r.minX - p.x, 0, p.x - r.maxX);
  const dy = Math.max(r.minY - p.y, 0, p.y - r.maxY);
  return Math.hypot(dx, dy);
}

/** Smallest distance between a segment and a rectangle (0 when they meet). */
export function segmentRectDistance(a: Point2, b: Point2, r: Rect): number {
  if (pointInRect(a, r) || pointInRect(b, r)) return 0;
  const corners = rectCorners(r);
  for (let k = 0; k < 4; k += 1) {
    if (segmentsCross(a, b, corners[k] as Point2, corners[(k + 1) % 4] as Point2)) return 0;
  }
  let best = Math.min(pointRectDistance(a, r), pointRectDistance(b, r));
  for (const c of corners) best = Math.min(best, pointSegmentDistance(c, a, b));
  return best;
}

/** A world point seen from the part: its centre is the origin, its sides are upright. */
function toPartFrame(part: BuildingPart, p: Point2): Point2 {
  const rad = (-part.rotationDegrees * Math.PI) / 180;
  const dx = p.x - part.x;
  const dy = p.y - part.y;
  return { x: dx * Math.cos(rad) - dy * Math.sin(rad), y: dx * Math.sin(rad) + dy * Math.cos(rad) };
}

function partFrameRect(part: BuildingPart): Rect {
  return { minX: -part.width / 2, minY: -part.height / 2, maxX: part.width / 2, maxY: part.height / 2 };
}

/** Smallest distance between a part's footprint and a segment (0 when they meet), at any angle. */
export function partSegmentDistance(part: BuildingPart, a: Point2, b: Point2): number {
  return segmentRectDistance(toPartFrame(part, a), toPartFrame(part, b), partFrameRect(part));
}

/** True when a part's footprint and a polygon share any area or boundary, at any angle. */
export function partHitsPolygon(part: BuildingPart, polygon: readonly Point2[]): boolean {
  return rectHitsPolygon(
    partFrameRect(part),
    polygon.map((p) => toPartFrame(part, p)),
  );
}

function partIsClear(part: BuildingPart, context: PlacementContext): boolean {
  for (const area of context.blockedAreas) {
    if (partHitsPolygon(part, area.polygon)) return false;
  }
  const byId = new Map(context.nodes.map((n) => [n.id, n]));
  for (const road of context.roads) {
    const from = byId.get(road.fromNodeId);
    const to = byId.get(road.toNodeId);
    if (from === undefined || to === undefined) continue;
    if (partSegmentDistance(part, from, to) < road.width / 2 + ROAD_MARGIN) return false;
  }
  return true;
}

function buildOne(
  site: BuildingSite,
  draws: readonly number[],
  simple: boolean,
  context: PlacementContext | undefined,
): GeneratedBuilding | undefined {
  const accept = (parts: BuildingPart[]): boolean =>
    context === undefined || parts.every((p) => partIsClear(p, context));
  if (!simple) {
    const family = SHAPE_FAMILIES[Math.floor((draws[0] as number) * SHAPE_FAMILIES.length)] as ShapeFamily;
    const boxes = FAMILY_BUILDERS[family](draws.slice(2));
    const parts = placeBoxes(boxes, site, (draws[1] as number) < 0.5, site.id);
    if (accept(parts)) return { id: site.id, family, parts };
  }
  const part = simplePart(site, draws.slice(2));
  if (accept([part])) return { id: site.id, parts: [part] };
  // A cell that fits nothing gets no building, as the old layout left such cells empty.
  return undefined;
}

/**
 * Builds every building of the town from the sites and a seed. The same
 * seed and sites always give the same buildings. The share of simple
 * (one-part) buildings is between 25 and 40 percent.
 */
export function buildBuildings(
  sites: readonly BuildingSite[],
  seed: number,
  context?: PlacementContext,
): GeneratedBuilding[] {
  const rng: Rng = createRng(seed);
  const share = SIMPLE_SHARE_LOW + rng() * SIMPLE_SHARE_SPREAD;
  const count = sites.length;
  const low = Math.ceil(count * 0.25);
  const high = Math.floor(count * 0.4);
  const simpleCount = Math.max(Math.min(low, high), Math.min(high, Math.round(count * share)));
  const order = shuffled(
    sites.map((_, i) => i),
    rng,
  );
  const simpleSites = new Set(order.slice(0, simpleCount));
  const result: GeneratedBuilding[] = [];
  sites.forEach((site, index) => {
    const draws: number[] = [];
    for (let k = 0; k < DRAWS_PER_SITE; k += 1) draws.push(rng());
    const building = buildOne(site, draws, simpleSites.has(index), context);
    if (building !== undefined) result.push(building);
  });
  return result;
}

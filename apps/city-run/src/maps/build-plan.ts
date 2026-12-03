// The build of a map plan: roads from the hand-drawn streets, places moved
// to the roadside, water and hills as blocked areas (a river is left open
// under every bridge), buildings along the streets and trees in the woods.
// Deterministic: the plan's seed drives every random choice.
import type { BlockedAreaData, PlaceData, PropData } from "@kit/index.js";

import type { CityLayout } from "../city-layout.js";
import { createRng } from "../run/rng.js";
import { distance, lengthOf, pointAlong, pointInPolygon, pointSegmentDistance, ribbon, round1, smooth, type Point2 } from "./curve.js";
import { buildFrontageLots, type Lot } from "./frontage.js";
import { SHORE_STEP, blobOutline, closedSmooth, mainland, toPoints, type Blob, type District, type MapPlan, type XY } from "./plan.js";
import { planGroundAreas } from "./plan-ground.js";
import { buildRoadNet, type RoadNet } from "./road-net.js";

export interface BuiltMap {
  plan: MapPlan;
  layout: CityLayout;
  net: RoadNet;
  /** The smoothed shore outlines, mainland first. */
  lands: Point2[][];
  parks: { blob: Blob; outline: Point2[] }[];
  woods: { blob: Blob; outline: Point2[] }[];
  rivers: { id: string; width: number; line: Point2[]; bridges: { x: number; y: number; angle: number; width: number }[] }[];
  lakes: Point2[][];
  hills: Point2[][];
  /** Every lot along the streets, built on or empty. */
  lots: Lot[];
  /** Where the street trees stand: at the kerb of the main streets. They are drawn as ground shapes. */
  streetTrees: Point2[];
}

/** The distance between two street trees along a kerb. */
const STREET_TREE_GAP = 64;

/** The marker colour of each place category; the category is also the name of its kit icon. */
export const PLACE_COLORS: Readonly<Record<string, string>> = {
  depot: "#2f3e46",
  food: "#d9703a",
  shop: "#3b78c4",
  park: "#3b9457",
  civic: "#7557b0",
};

function markerOf(place: PlaceData): { icon?: string; color?: string } {
  const color = PLACE_COLORS[place.category];
  return color === undefined ? {} : { icon: place.category, color };
}

/**
 * Moves a place to the side of the nearest street or trail. A road no
 * building may face (a highway, a pass road) takes no place either.
 */
function toRoadside(place: PlaceData, net: RoadNet): PlaceData {
  let best: { d: number; a: Point2; b: Point2; width: number } | undefined;
  for (const chain of net.chains) {
    if (!chain.frontage && chain.kind !== "footpath") continue;
    for (let i = 1; i < chain.points.length; i += 1) {
      const a = chain.points[i - 1] as Point2;
      const b = chain.points[i] as Point2;
      const d = pointSegmentDistance(place, a, b);
      if (best === undefined || d < best.d) best = { d, a, b, width: chain.width };
    }
  }
  if (best === undefined) return { ...place, ...markerOf(place) };
  const dx = best.b.x - best.a.x;
  const dy = best.b.y - best.a.y;
  const len = Math.hypot(dx, dy) || 1;
  const t = Math.min(0.85, Math.max(0.15, ((place.x - best.a.x) * dx + (place.y - best.a.y) * dy) / (len * len)));
  const foot = { x: best.a.x + dx * t, y: best.a.y + dy * t };
  const side = (place.x - foot.x) * -dy + (place.y - foot.y) * dx >= 0 ? 1 : -1;
  const out = best.width / 2 + 9;
  return { ...place, ...markerOf(place), x: round1(foot.x + ((-dy * side) / len) * out), y: round1(foot.y + ((dx * side) / len) * out) };
}

/** Where a river meets the roads, as distances along the river with the road's width and direction. */
function riverBridges(line: readonly Point2[], net: RoadNet): { s: number; x: number; y: number; angle: number; width: number }[] {
  const nodes = new Map(net.nodes.map((n) => [n.id, n]));
  const found: { s: number; x: number; y: number; angle: number; width: number }[] = [];
  let travelled = 0;
  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1] as Point2;
    const b = line[i] as Point2;
    for (const road of net.roads) {
      const c = nodes.get(road.fromNodeId);
      const d = nodes.get(road.toNodeId);
      if (c === undefined || d === undefined) continue;
      const rx = b.x - a.x;
      const ry = b.y - a.y;
      const sx = d.x - c.x;
      const sy = d.y - c.y;
      const denominator = rx * sy - ry * sx;
      if (Math.abs(denominator) < 1e-9) continue;
      const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
      const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
      if (t < 0 || t >= 1 || u < 0 || u > 1) continue;
      found.push({
        s: travelled + distance(a, b) * t,
        x: round1(a.x + rx * t),
        y: round1(a.y + ry * t),
        angle: round1((Math.atan2(sy, sx) * 180) / Math.PI),
        width: road.width,
      });
    }
    travelled += distance(a, b);
  }
  return found.sort((p, q) => p.s - q.s);
}

/** The stretches of a river between its bridges, each as a closed band of water. */
function riverBands(line: readonly Point2[], width: number, bridges: readonly { s: number; width: number }[]): Point2[][] {
  const total = lengthOf(line);
  const bands: Point2[][] = [];
  let from = 0;
  const stops = [...bridges.map((b) => ({ start: b.s - b.width / 2 - 7, end: b.s + b.width / 2 + 7 })), { start: total, end: total }];
  for (const stop of stops) {
    if (stop.start - from > 12) {
      const centre: Point2[] = [];
      const count = Math.max(2, Math.ceil((stop.start - from) / 16));
      for (let k = 0; k <= count; k += 1) centre.push(pointAlong(line, from + ((stop.start - from) * k) / count));
      bands.push(ribbon(centre, width));
    }
    from = Math.max(from, stop.end);
  }
  return bands;
}

/** Builds the layout of a plan. Deterministic: the plan's seed drives every random choice. */
export function buildPlan(plan: MapPlan): BuiltMap {
  const net = buildRoadNet(plan.streets);
  const lands: Point2[][] =
    plan.lands.length === 0 ? [mainland(plan)] : plan.lands.map((_, i) => (i === 0 ? mainland(plan) : closedSmooth(plan.lands[i] as XY[], SHORE_STEP)));
  const parks = plan.parks.map((blob) => ({ blob, outline: blobOutline(blob) }));
  const woods = plan.woods.map((blob) => ({ blob, outline: blobOutline(blob, 18) }));
  const lakes = plan.lakes.map((lake) => closedSmooth(lake.points, 16));
  const hills = plan.hills.map((hill) => closedSmooth(hill.points, 18));
  const rivers = plan.rivers.map((river) => {
    const line = smooth(toPoints(river.points), 10);
    return { id: river.id, width: river.width, line, bridges: riverBridges(line, net) };
  });

  const blockedAreas: BlockedAreaData[] = [];
  plan.lakes.forEach((lake, i) => blockedAreas.push({ id: lake.id, kind: "water", polygon: lakes[i] as Point2[] }));
  plan.hills.forEach((hill, i) => blockedAreas.push({ id: hill.id, kind: "mountain", polygon: hills[i] as Point2[] }));
  for (const river of rivers) {
    riverBands(river.line, river.width, river.bridges).forEach((band, k) => {
      blockedAreas.push({ id: `${river.id}-${k}`, kind: "water", polygon: band });
    });
  }

  const places = plan.places.map((place) => toRoadside(place, net));

  const districtAt = (x: number, y: number): District | undefined =>
    plan.districts.find((d) => Math.hypot(x - d.x, y - d.y) <= d.r);
  const landmarks = plan.landmarks ?? [];
  const { parts: buildings, lots } = buildFrontageLots({
    chains: net.chains,
    land: [lands[0] as Point2[]],
    shoreMargin: plan.lands.length === 0 ? 20 : plan.beach + 8,
    keepOut: [...blockedAreas.map((a) => a.polygon), ...parks.map((p) => p.outline), ...woods.map((w) => w.outline)],
    keepClear: [...places.map((p) => ({ x: p.x, y: p.y, r: 10 })), ...landmarks.map((l) => ({ x: l.x, y: l.y, r: l.r }))],
    profileAt: (x, y) => districtAt(x, y)?.profile,
    seed: plan.seed,
  });

  // Trees: scattered in the woods and parks, clear of every road.
  const rng = createRng(plan.seed + 7);
  const trees: PropData[] = [];
  const groves = [...woods, ...parks];
  const weights = groves.map((g) => g.blob.r * g.blob.r);
  const weightSum = weights.reduce((a, b) => a + b, 0);
  for (let attempt = 0; attempt < plan.trees * 6 && trees.length < plan.trees && weightSum > 0; attempt += 1) {
    let pick = rng() * weightSum;
    let grove = groves[0] as (typeof groves)[number];
    for (let i = 0; i < groves.length; i += 1) {
      pick -= weights[i] as number;
      if (pick <= 0) {
        grove = groves[i] as (typeof groves)[number];
        break;
      }
    }
    const angle = rng() * 2 * Math.PI;
    const reach = Math.sqrt(rng()) * grove.blob.r * 0.92;
    const size = Math.round(8 + rng() * 6);
    const p = { x: round1(grove.blob.x + reach * Math.cos(angle)), y: round1(grove.blob.y + reach * Math.sin(angle)) };
    if (!pointInPolygon(p, grove.outline) || !pointInPolygon(p, lands[0] as Point2[])) continue;
    if (blockedAreas.some((a) => pointInPolygon(p, a.polygon))) continue;
    let clear = true;
    for (const chain of net.chains) {
      for (let i = 1; i < chain.points.length && clear; i += 1) {
        if (pointSegmentDistance(p, chain.points[i - 1] as Point2, chain.points[i] as Point2) < chain.width / 2 + size / 2 + 3) clear = false;
      }
      if (!clear) break;
    }
    if (!clear) continue;
    trees.push({ id: `tree-${trees.length}`, kind: "tree", x: p.x, y: p.y, width: size, height: size, rotationDegrees: 0 });
  }

  // Street trees: a row along both sides of every main street, at the kerb, in built-up areas.
  // They are small ground shapes, not props: several hundred props would slow every frame.
  const streetTrees: Point2[] = [];
  for (const chain of net.chains) {
    if (chain.kind !== "main" || !chain.frontage || chain.points.length < 2) continue;
    const length = lengthOf(chain.points);
    for (let s = 24; s < length - 20; s += STREET_TREE_GAP) {
      const at = pointAlong(chain.points, s);
      if (districtAt(at.x, at.y) === undefined) continue;
      for (const side of [1, -1]) {
        const out = chain.width / 2 + 1.6;
        const p = { x: round1(at.x - Math.sin(at.angle) * side * out), y: round1(at.y + Math.cos(at.angle) * side * out) };
        if (!pointInPolygon(p, lands[0] as Point2[])) continue;
        if (landmarks.some((l) => Math.hypot(p.x - l.x, p.y - l.y) < l.r)) continue;
        // Not on another road: a crossing has no kerb.
        let clear = true;
        for (const other of net.chains) {
          if (other === chain) continue;
          for (let i = 1; i < other.points.length && clear; i += 1) {
            if (pointSegmentDistance(p, other.points[i - 1] as Point2, other.points[i] as Point2) < other.width / 2 + 3) clear = false;
          }
          if (!clear) break;
        }
        if (clear) streetTrees.push(p);
      }
    }
  }

  // Landmarks: their blocks and their rows of trees.
  const landmarkProps: PropData[] = [];
  for (const landmark of landmarks) {
    (landmark.blocks ?? []).forEach((block, k) => {
      landmarkProps.push({
        id: `${landmark.id}-${k}`,
        kind: "building",
        x: block.x,
        y: block.y,
        width: block.w,
        height: block.d,
        rotationDegrees: block.turn ?? 0,
        blockHeight: block.h,
        color: block.color,
        sideColor: block.sideColor,
      });
    });
    (landmark.trees ?? []).forEach((row, k) => {
      for (let i = 0; i < row.count; i += 1) {
        const t = row.count === 1 ? 0 : i / (row.count - 1);
        landmarkProps.push({
          id: `${landmark.id}-tree-${k}-${i}`,
          kind: "tree",
          x: round1(row.from[0] + (row.to[0] - row.from[0]) * t),
          y: round1(row.from[1] + (row.to[1] - row.from[1]) * t),
          width: row.size ?? 7,
          height: row.size ?? 7,
          rotationDegrees: 0,
        });
      }
    });
  }

  const layout: CityLayout = {
    nodes: net.nodes,
    roads: net.roads,
    places,
    blockedAreas,
    props: [...buildings.map((part) => ({ ...part })), ...landmarkProps, ...trees],
  };
  const built: BuiltMap = { plan, layout, net, lands, parks, woods, rivers, lakes, hills, lots, streetTrees };
  layout.groundAreas = planGroundAreas(built);
  return built;
}

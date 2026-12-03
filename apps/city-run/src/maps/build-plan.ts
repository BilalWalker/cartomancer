// The build of a map plan: roads from the hand-drawn streets, places moved
// to the roadside, water and hills as blocked areas (a river is left open
// under every bridge), buildings along the streets and trees in the woods.
// Deterministic: the plan's seed drives every random choice.
import { withStreetNames } from "./street-names.js";
import type { BlockedAreaData, PlaceData, PropData } from "@kit/index.js";

import type { CityLayout } from "../city-layout.js";
import { createRng } from "../run/rng.js";
import { distance, lengthOf, pointAlong, pointInPolygon, pointSegmentDistance, ribbon, round1, smooth, type Point2 } from "./curve.js";
import { buildFrontageLots, type Lot } from "./frontage.js";
import { buildBlockLots } from "./lots.js";
import { blobOutline, closedSmooth, landOutlines, toPoints, type Blob, type District, type MapPlan } from "./plan.js";
import { planGroundAreas } from "./plan-ground.js";
import { buildRoadNet, type RoadNet } from "./road-net.js";

/** A road at least this wide is a highway. */
export const HIGHWAY_ROAD_WIDTH = 14;

/**
 * The speed of a road of a map plan, as the kit's route finder counts it
 * (1 is a back street): highway 2, main street 1.4, footpath 0.5.
 */
export function roadSpeed(kind: string, width: number): number {
  if (kind === "footpath") return 0.5;
  if (kind !== "main") return 1;
  return width >= HIGHWAY_ROAD_WIDTH ? 2 : 1.4;
}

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
  /** The stretches of road over the sea: the road's width, the points it runs through shore to shore, and how high its deck runs. */
  seaBridges: { id: string; width: number; span: Point2[]; height: number }[];
  /** The outline of each farmyard, beside its field. */
  farmyards: Point2[][];
}

/** A farmyard: its size along the field's turn and across it, and the gap between it and its field. */
export const FARMYARD_SIZE: readonly [number, number] = [44, 30];
export const FARMYARD_GAP = 6;

/** A building at least this high, with a shorter side of at least `TOWER_MIN_SIDE`, may become a shaped tower. */
export const TOWER_MIN_HEIGHT = 26;
export const TOWER_MIN_SIDE = 14;

/**
 * Gives some tall buildings a shape, chosen by a hash of the id so the map is
 * the same every build: about a third step back twice as they rise, a sixth
 * end in a spire, a fifth are a slim tower on a wide low podium; the rest
 * stay one block. The total height stays near the building's own.
 */
export function shapeTowers(buildings: PropData[]): void {
  for (const b of buildings) {
    const h = b.blockHeight ?? 0;
    const side = Math.min(b.width, b.height);
    if (h < TOWER_MIN_HEIGHT || side < TOWER_MIN_SIDE) continue;
    let hash = 2166136261;
    for (let k = 0; k < b.id.length; k++) hash = Math.imul(hash ^ b.id.charCodeAt(k), 16777619) >>> 0;
    const pick = (hash % 100) / 100;
    const r = (v: number): number => Math.round(v * 10) / 10;
    if (pick < 0.35) {
      b.blockHeight = r(h * 0.5);
      b.shape = { tiers: [{ inset: r(side * 0.12), height: r(h * 0.3) }, { inset: r(side * 0.1), height: r(h * 0.25) }] };
    } else if (pick < 0.5) {
      b.blockHeight = r(h * 0.72);
      b.shape = { tiers: [{ inset: r(side * 0.24), height: r(h * 0.22) }], roof: "spire", spireHeight: r(h * 0.7) };
    } else if (pick < 0.7) {
      b.blockHeight = r(Math.max(6, h * 0.22));
      b.shape = { tiers: [{ inset: r(side * 0.24), height: r(h * 0.9) }] };
    }
  }
}

/** A bridge's piers and towers stand this far outside the road's edge; a bridge this long gets two pairs of tall towers. */
const BRIDGE_PIER_OUT = 4;
const BRIDGE_TOWER_OUT = 7.5;
const LONG_BRIDGE = 200;
/** How high the deck of a long and of a short bridge runs, the length of its ramp, and the gap between piers. */
const LONG_DECK_HEIGHT = 14;
const SHORT_DECK_HEIGHT = 9;
const DECK_RAMP = 80;
const BRIDGE_PIER_GAP = 60;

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
  // Every street has a name: its own from the plan, or the next of the list.
  const net = buildRoadNet(withStreetNames(plan.streets, plan.seed));
  // How fast each road is, for the route finder: a way along the highway or a main street is
  // taken even when it is somewhat longer than the back streets, and a footpath only when needed.
  for (const road of net.roads) {
    const speed = roadSpeed(road.kind, road.width);
    if (speed !== 1) road.speed = speed;
  }
  const lands: Point2[][] = landOutlines(plan);
  /** The lands that carry buildings and trees. */
  const builtLands = lands.slice(0, plan.builtLands ?? 1);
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
  const site = {
    land: builtLands,
    shoreMargin: plan.lands.length === 0 ? 20 : plan.beach + 8,
    keepOut: [...blockedAreas.map((a) => a.polygon), ...parks.map((p) => p.outline), ...woods.map((w) => w.outline)],
    keepClear: [...places.map((p) => ({ x: p.x, y: p.y, r: 10 })), ...landmarks.map((l) => ({ x: l.x, y: l.y, r: l.r }))],
    profileAt: (x: number, y: number) => districtAt(x, y)?.profile,
    seed: plan.seed,
  };
  // A plan fills either the sides of its streets with a row of buildings, or every block the
  // streets enclose with lots from edge to edge.
  const { parts: buildings, lots } =
    plan.fill === "blocks"
      ? { parts: buildBlockLots({ ...site, nodes: net.nodes, roads: net.roads }).parts, lots: [] as Lot[] }
      : buildFrontageLots({ ...site, chains: net.chains });
  if (plan.towers === true) shapeTowers(buildings);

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
    if (!pointInPolygon(p, grove.outline) || !builtLands.some((land) => pointInPolygon(p, land))) continue;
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
        if (!builtLands.some((land) => pointInPolygon(p, land))) continue;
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

  // Farmyards beside the fields, for a plan that asks: a yard on the side of the field nearest
  // a road, with a barn, a shed and a tall store, all turned with the field.
  const farmyards: Point2[][] = [];
  const farmProps: PropData[] = [];
  const farm = plan.farmyards;
  if (farm !== undefined && farm.every >= 1) {
    const roadDistance = (p: Point2): number => {
      let best = Infinity;
      for (const chain of net.chains) {
        for (let i = 1; i < chain.points.length; i += 1) {
          best = Math.min(best, pointSegmentDistance(p, chain.points[i - 1] as Point2, chain.points[i] as Point2) - chain.width / 2);
        }
      }
      return best;
    };
    plan.fields.forEach((field, f) => {
      if (f % farm.every !== 0) return;
      const r = (field.turn * Math.PI) / 180;
      const ux = Math.cos(r);
      const uy = Math.sin(r);
      // A point in the field's own frame: along its w side and across its h side.
      const local = (along: number, across: number): Point2 => ({ x: field.x + along * ux - across * uy, y: field.y + along * uy + across * ux });
      // The four sides as their outward direction in the field's frame and the distance to them.
      const sides = [
        { a: 0, b: -1, reach: field.h / 2 },
        { a: 1, b: 0, reach: field.w / 2 },
        { a: 0, b: 1, reach: field.h / 2 },
        { a: -1, b: 0, reach: field.w / 2 },
      ];
      const yardAlong = FARMYARD_SIZE[0];
      const yardAcross = FARMYARD_SIZE[1];
      const centreOf = (s: (typeof sides)[number]): { along: number; across: number } => {
        const depth = s.a === 0 ? yardAcross : yardAlong;
        const out = s.reach + FARMYARD_GAP + depth / 2;
        return { along: s.a * out, across: s.b * out };
      };
      const ordered = [...sides].sort((p, q) => {
        const cp = centreOf(p);
        const cq = centreOf(q);
        return roadDistance(local(cp.along, cp.across)) - roadDistance(local(cq.along, cq.across));
      });
      for (const side of ordered) {
        const c = centreOf(side);
        const corners = [
          local(c.along - yardAlong / 2, c.across - yardAcross / 2),
          local(c.along + yardAlong / 2, c.across - yardAcross / 2),
          local(c.along + yardAlong / 2, c.across + yardAcross / 2),
          local(c.along - yardAlong / 2, c.across + yardAcross / 2),
        ];
        const middle = local(c.along, c.across);
        const probes = [...corners, middle];
        if (probes.some((p) => !builtLands.some((land) => pointInPolygon(p, land)))) continue;
        if (probes.some((p) => blockedAreas.some((a) => pointInPolygon(p, a.polygon)))) continue;
        if (probes.some((p) => groves.some((g) => pointInPolygon(p, g.outline)))) continue;
        if (probes.some((p) => roadDistance(p) < 3)) continue;
        if (landmarks.some((l) => Math.hypot(middle.x - l.x, middle.y - l.y) < l.r + yardAlong / 2)) continue;
        const reach = Math.hypot(yardAlong, yardAcross) / 2;
        if (buildings.some((b) => Math.hypot(middle.x - b.x, middle.y - b.y) < reach + Math.max(b.width, b.height) / 2)) continue;
        farmyards.push(corners.map((p) => ({ x: round1(p.x), y: round1(p.y) })));
        const put = (id: string, kind: string, along: number, across: number, w: number, d: number, h: number, look: { roof: string; walls: string }): void => {
          const at = local(c.along + along, c.across + across);
          farmProps.push({ id, kind, x: round1(at.x), y: round1(at.y), width: w, height: d, rotationDegrees: field.turn, blockHeight: h, color: look.roof, sideColor: look.walls });
        };
        // Barn on one half, shed and store on the other, all inside the yard.
        put(`farm-${f}-barn`, "house", -yardAlong * 0.2, 0, 20, 11, 6, farm.barn);
        put(`farm-${f}-shed`, "building", yardAlong * 0.28, -yardAcross * 0.22, 9, 7, 3.5, farm.shed);
        // Narrow enough that no pane fits on a side, so it reads as a silo.
        put(`farm-${f}-store`, "building", yardAlong * 0.3, yardAcross * 0.24, 4.4, 4.4, 12, farm.store);
        break;
      }
    });
  }

  // Trees in the open country, for a plan that asks: along the edges of the fields, as a
  // hedgerow has them, and some on their own in the meadows. Each keeps clear of the roads,
  // the water, the buildings, the landmarks and the other trees.
  const open = plan.openTrees;
  if (open !== undefined) {
    const openRng = createRng(plan.seed + 11);
    const standing: Point2[] = trees.map((t) => ({ x: t.x, y: t.y }));
    const clear = (p: Point2, size: number): boolean => {
      if (!builtLands.some((land) => pointInPolygon(p, land))) return false;
      if (blockedAreas.some((a) => pointInPolygon(p, a.polygon))) return false;
      if (landmarks.some((l) => Math.hypot(p.x - l.x, p.y - l.y) < l.r)) return false;
      for (const b of [...buildings, ...farmProps]) {
        if (Math.hypot(p.x - b.x, p.y - b.y) < Math.max(b.width, b.height) / 2 + size / 2 + 2) return false;
      }
      if (farmyards.some((yard) => pointInPolygon(p, yard))) return false;
      for (const t of standing) {
        if (Math.hypot(p.x - t.x, p.y - t.y) < size * 0.8) return false;
      }
      for (const chain of net.chains) {
        for (let i = 1; i < chain.points.length; i += 1) {
          if (pointSegmentDistance(p, chain.points[i - 1] as Point2, chain.points[i] as Point2) < chain.width / 2 + size / 2 + 2) return false;
        }
      }
      return true;
    };
    const plant = (id: string, p: Point2, size: number): void => {
      const at = { x: round1(p.x), y: round1(p.y) };
      if (!clear(at, size)) return;
      standing.push(at);
      trees.push({ id, kind: "tree", x: at.x, y: at.y, width: size, height: size, rotationDegrees: 0 });
    };
    const fieldOutlines: Point2[][] = [];
    plan.fields.forEach((field, f) => {
      const r = (field.turn * Math.PI) / 180;
      const cos = Math.cos(r);
      const sin = Math.sin(r);
      const corner = (lx: number, ly: number): Point2 => ({ x: field.x + lx * cos - ly * sin, y: field.y + lx * sin + ly * cos });
      const corners = [corner(-field.w / 2, -field.h / 2), corner(field.w / 2, -field.h / 2), corner(field.w / 2, field.h / 2), corner(-field.w / 2, field.h / 2)];
      fieldOutlines.push(corners);
      let n = 0;
      for (let e = 0; e < 4; e += 1) {
        const a = corners[e] as Point2;
        const b = corners[(e + 1) % 4] as Point2;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        // Just outside the field: the side's direction turned outwards.
        const ox = ((b.y - a.y) / length) * -1;
        const oy = (b.x - a.x) / length;
        for (let s = open.spacing / 2; s < length; s += open.spacing) {
          if (openRng() < open.gaps) continue;
          const along = s + (openRng() - 0.5) * open.spacing * 0.5;
          const out = 3 + openRng() * 3;
          const t = Math.min(1, Math.max(0, along / length));
          const size = Math.round(6 + openRng() * 5);
          plant(`hedge-${f}-${n}`, { x: a.x + (b.x - a.x) * t + ox * out, y: a.y + (b.y - a.y) * t + oy * out }, size);
          n += 1;
        }
      }
    });
    // Lone trees: anywhere on the land that is not a wood or a field.
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const land of builtLands) {
      for (const p of land) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
    let lone = 0;
    for (let attempt = 0; attempt < open.lone * 30 && lone < open.lone && Number.isFinite(minX); attempt += 1) {
      const p = { x: minX + openRng() * (maxX - minX), y: minY + openRng() * (maxY - minY) };
      if (groves.some((g) => pointInPolygon(p, g.outline))) continue;
      if (fieldOutlines.some((outline) => pointInPolygon(p, outline))) continue;
      const before = trees.length;
      plant(`lone-${lone}`, p, Math.round(8 + openRng() * 6));
      if (trees.length > before) lone += 1;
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

  // Bridges over the sea: each stretch of road off every land rises on a ramp to a level deck
  // (node elevations the kit's tilted views draw), on piers, with towers beside it.
  const seaBridges: BuiltMap["seaBridges"] = [];
  const bridgeProps: PropData[] = [];
  if (plan.lands.length > 0) {
    const dry = (p: Point2): boolean => lands.some((land) => pointInPolygon(p, land));
    for (const chain of net.chains) {
      let span: Point2[] = [];
      const close = (): void => {
        if (span.length >= 2) seaBridges.push({ id: `${chain.id}-${seaBridges.length}`, width: chain.width, span, height: 0 });
        span = [];
      };
      for (let k = 1; k < chain.points.length; k += 1) {
        const a = chain.points[k - 1] as Point2;
        const b = chain.points[k] as Point2;
        if (dry(a) && dry(b)) {
          close();
          continue;
        }
        if (span.length === 0) span.push(a);
        span.push(b);
      }
      close();
    }
    const nodeAt = new Map(net.nodes.map((n) => [`${n.x},${n.y}`, n]));
    for (const bridge of seaBridges) {
      const colours = { color: plan.palette.ground.bridgeRail ?? "#f4f1ea", sideColor: plan.palette.ground.bridgeRailSide ?? "#b9b4a8" };
      const length = lengthOf(bridge.span);
      const long = length >= LONG_BRIDGE;
      const top = long ? LONG_DECK_HEIGHT : SHORT_DECK_HEIGHT;
      const ramp = Math.min(DECK_RAMP, length / 2);
      // The deck climbs from each shore in a smooth ramp and runs level between.
      const heightAt = (s: number): number => {
        const t = Math.min(1, Math.max(0, Math.min(s, length - s) / ramp));
        return round1(top * t * t * (3 - 2 * t));
      };
      bridge.height = top;
      let travelled = 0;
      for (let k = 0; k < bridge.span.length; k += 1) {
        const p = bridge.span[k] as Point2;
        if (k > 0) travelled += distance(bridge.span[k - 1] as Point2, p);
        const node = nodeAt.get(`${p.x},${p.y}`);
        const height = heightAt(travelled);
        if (node !== undefined && height > 0) node.elevation = height;
      }
      // Piers beside the deck, as tall as the deck is there.
      for (let s = BRIDGE_PIER_GAP / 2; s < length; s += BRIDGE_PIER_GAP) {
        const height = heightAt(s);
        if (height < 3) continue;
        const at = pointAlong(bridge.span, s);
        for (const side of [1, -1]) {
          const out = bridge.width / 2 + BRIDGE_PIER_OUT;
          bridgeProps.push({
            id: `bridge-pier-${bridge.id}-${Math.round(s)}-${side === 1 ? "a" : "b"}`,
            kind: "building",
            x: round1(at.x - Math.sin(at.angle) * side * out),
            y: round1(at.y + Math.cos(at.angle) * side * out),
            width: 3,
            height: 3,
            rotationDegrees: round1((at.angle * 180) / Math.PI),
            blockHeight: height,
            ...colours,
          });
        }
      }
      // Towers rise above the deck: two pairs on a long bridge, one on a short one.
      for (const share of long ? [0.28, 0.72] : [0.5]) {
        const at = pointAlong(bridge.span, length * share);
        for (const side of [1, -1]) {
          const out = bridge.width / 2 + BRIDGE_TOWER_OUT;
          bridgeProps.push({
            id: `bridge-tower-${bridge.id}-${Math.round(share * 100)}-${side === 1 ? "a" : "b"}`,
            kind: "building",
            x: round1(at.x - Math.sin(at.angle) * side * out),
            y: round1(at.y + Math.cos(at.angle) * side * out),
            width: 5,
            height: 5,
            rotationDegrees: round1((at.angle * 180) / Math.PI),
            blockHeight: Math.min(40, heightAt(length * share) + (long ? 26 : 12)),
            ...colours,
          });
        }
      }
    }
  }

  const layout: CityLayout = {
    nodes: net.nodes,
    roads: net.roads,
    places,
    blockedAreas,
    props: [...buildings.map((part) => ({ ...part })), ...landmarkProps, ...bridgeProps, ...farmProps, ...trees],
  };
  const built: BuiltMap = { plan, layout, net, lands, parks, woods, rivers, lakes, hills, lots, streetTrees, seaBridges, farmyards };
  layout.groundAreas = planGroundAreas(built);
  return built;
}

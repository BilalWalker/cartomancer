// The ground of a built map plan as ground areas: filled shapes the kit
// draws exactly in every view. Water that grows lighter towards the shore,
// a dark shore line, sand, land, paved centres, fields, woods, hills in
// height bands, rivers and lakes with banks, parks, pavements, a casing
// under a highway, bridge decks and jetties with boats. Later shapes lie on
// earlier ones. Pure and deterministic; the colours come from the plan's
// palette.
import type { GroundAreaData } from "@kit/index.js";

import type { BuiltMap } from "./build-plan.js";
import { distance, pointInPolygon, ribbon, round1, smooth, type Point2 } from "./curve.js";
import { blobOutline, type Blob } from "./plan.js";

/** How far a piece of pavement, verge or casing reaches past each end of its stretch of road. */
const PIECE_OVERLAP = 2.5;

/** A road at least this wide gets a casing where the palette has a casing colour. */
const HIGHWAY_WIDTH = 14;

function signedArea(points: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i] as Point2;
    const b = points[(i + 1) % points.length] as Point2;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/** A closed outline moved outward by `by` units (inward when negative), point by point. */
export function grown(points: readonly Point2[], by: number): Point2[] {
  const n = points.length;
  const turn = signedArea(points) >= 0 ? 1 : -1;
  return points.map((p, i) => {
    const before = points[(i + n - 1) % n] as Point2;
    const after = points[(i + 1) % n] as Point2;
    const length = distance(before, after) || 1;
    // The normal to the right of the direction of travel points out of an outline with a positive area.
    const nx = ((after.y - before.y) / length) * turn;
    const ny = (-(after.x - before.x) / length) * turn;
    return { x: round1(p.x + nx * by), y: round1(p.y + ny * by) };
  });
}

function nearestOnOutline(p: Point2, outline: readonly Point2[]): Point2 {
  let best = outline[0] as Point2;
  let bestDistance = Infinity;
  for (let i = 0; i < outline.length; i += 1) {
    const a = outline[i] as Point2;
    const b = outline[(i + 1) % outline.length] as Point2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = distance(p, q);
    if (d < bestDistance) {
      bestDistance = d;
      best = q;
    }
  }
  return { x: round1(best.x), y: round1(best.y) };
}

/** A shape kept on the land: every point of it that lies off the land moves to the nearest shore point. */
function onLand(shape: readonly Point2[], land: readonly Point2[]): Point2[] {
  return shape.map((p) => (pointInPolygon(p, land) ? { x: round1(p.x), y: round1(p.y) } : nearestOnOutline(p, land)));
}

/** A blob's outline with many points, so it stays round when drawn large. */
function fineBlob(blob: Blob): Point2[] {
  const line = smooth(blobOutline(blob), 8, true);
  line.pop();
  return line.map((p) => ({ x: round1(p.x), y: round1(p.y) }));
}

function shrunk(points: readonly Point2[], about: Point2, factor: number): Point2[] {
  return points.map((p) => ({ x: round1(about.x + (p.x - about.x) * factor), y: round1(about.y + (p.y - about.y) * factor) }));
}

function centroid(points: readonly Point2[]): Point2 {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/** A rectangle of the given length and width from a point along a direction (degrees). */
function slab(from: Point2, degrees: number, start: number, end: number, width: number): Point2[] {
  const rad = (degrees * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const at = (along: number, across: number): Point2 => ({
    x: round1(from.x + ux * along - uy * across),
    y: round1(from.y + uy * along + ux * across),
  });
  return [at(start, -width / 2), at(end, -width / 2), at(end, width / 2), at(start, width / 2)];
}

/** Crop rows in a field: this wide, this far apart, and this far in from the field's edges. */
export const CROP_ROW = 2.4;
export const CROP_GAP = 4.2;
export const CROP_EDGE = 4;

/** The ground areas of a built map, in drawing order. */
export function planGroundAreas(built: BuiltMap): GroundAreaData[] {
  const { plan } = built;
  const c = plan.palette.ground;
  const areas: GroundAreaData[] = [];
  const add = (id: string, color: string | undefined, polygon: Point2[]): void => {
    if (color === undefined || polygon.length < 3) return;
    areas.push({ id, color, polygon });
  };
  const hasSea = plan.lands.length > 0;
  const mainland = built.lands[0] as Point2[];

  if (hasSea) {
    built.lands.forEach((land, i) => add(`shelf-${i}`, c.shelf, grown(land, 55)));
    built.lands.forEach((land, i) => add(`shallows-${i}`, c.shallows, grown(land, 23)));
    built.lands.forEach((land, i) => add(`shore-line-${i}`, c.shoreLine, grown(land, 2.5)));
    built.lands.forEach((land, i) => add(`sand-${i}`, c.sand, land.map((p) => ({ ...p }))));
    built.lands.forEach((land, i) => add(`land-${i}`, c.grass, plan.beach > 0 ? grown(land, -plan.beach) : land.map((p) => ({ ...p }))));
  }
  // A shape stays on the land its middle lies on.
  const kept = (shape: readonly Point2[]): Point2[] => {
    if (!hasSea) return shape.map((p) => ({ x: round1(p.x), y: round1(p.y) }));
    const middle = centroid(shape);
    return onLand(shape, built.lands.find((land) => pointInPolygon(middle, land)) ?? mainland);
  };

  // Shoals: light patches in the open sea.
  for (const shoal of plan.shoals ?? []) {
    add(`shoal-${shoal.id}`, c.shelf ?? c.shallows, fineBlob({ ...shoal, r: shoal.r * 1.5 }));
    add(`shoal-${shoal.id}-top`, c.shallows, fineBlob(shoal));
  }
  // Paved centres.
  for (const [i, district] of plan.districts.entries()) {
    if (district.paved !== true) continue;
    add(`paved-${i}`, c.paved, kept(fineBlob({ id: "", x: district.x, y: district.y, r: district.r * 0.8 })));
  }
  // Fields in two tones.
  plan.fields.forEach((field, i) => {
    const crop = plan.crops === undefined || plan.crops.length === 0 ? undefined : plan.crops[i % plan.crops.length];
    const centre = { x: field.x, y: field.y };
    add(`field-${i}`, crop === undefined ? (i % 2 === 0 ? c.fieldA : c.fieldB) : c[crop.color], slab(centre, field.turn, -field.w / 2, field.w / 2, field.h));
    if (crop?.rows === undefined) return;
    const rowColor = c[crop.rows];
    // Rows along the longer side, kept a little in from the edges.
    const long = field.w >= field.h;
    const turn = long ? field.turn : field.turn + 90;
    const length = long ? field.w : field.h;
    const across = long ? field.h : field.w;
    const usable = across - 2 * CROP_EDGE;
    const count = Math.floor((usable + CROP_GAP) / (CROP_ROW + CROP_GAP));
    const first = -usable / 2 + (usable - (count * CROP_ROW + (count - 1) * CROP_GAP)) / 2 + CROP_ROW / 2;
    const rad = (turn * Math.PI) / 180;
    for (let k = 0; k < count; k++) {
      const offset = first + k * (CROP_ROW + CROP_GAP);
      const at = { x: centre.x - Math.sin(rad) * offset, y: centre.y + Math.cos(rad) * offset };
      add(`field-${i}-row-${k}`, rowColor, slab(at, turn, -length / 2 + CROP_EDGE, length / 2 - CROP_EDGE, CROP_ROW));
    }
  });
  // Farmyards beside their fields.
  built.farmyards.forEach((yard, i) => add(`farmyard-${i}`, c.farmyard, yard));
  // Wide beaches.
  for (const beach of plan.beaches ?? []) add(`beach-${beach.id}`, c.sand, kept(fineBlob(beach)));
  // Woods: a dark edge and a lighter heart.
  built.woods.forEach((wood, i) => {
    const land = built.lands.find((outline) => pointInPolygon(wood.blob, outline)) ?? mainland;
    const outline = hasSea ? onLand(fineBlob(wood.blob), grown(land, -plan.beach)) : fineBlob(wood.blob);
    add(`wood-${i}`, c.wood, outline);
    add(`wood-heart-${i}`, c.woodLight, shrunk(outline, { x: wood.blob.x - wood.blob.r * 0.08, y: wood.blob.y - wood.blob.r * 0.1 }, 0.68));
  });
  // Hills: height bands that grow lighter towards the top, a little off centre for the light.
  built.hills.forEach((hill, i) => {
    const mid = centroid(hill);
    const top = { x: mid.x - 12, y: mid.y - 16 };
    add(`hill-${i}-foot`, c.rockFoot, grown(hill, 8));
    add(`hill-${i}-a`, c.rock, shrunk(hill, top, 0.8));
    add(`hill-${i}-b`, c.rockLight, shrunk(hill, top, 0.58));
    add(`hill-${i}-c`, c.rockPale ?? c.rockLight, shrunk(hill, top, 0.38));
    add(`hill-${i}-top`, c.snow, shrunk(hill, top, 0.2));
  });
  // Rivers and lakes, with a bank.
  built.rivers.forEach((river, i) => {
    add(`river-${i}-bank`, c.bank, ribbon(river.line, river.width + 9));
    add(`river-${i}`, c.water, ribbon(river.line, river.width));
  });
  built.lakes.forEach((lake, i) => {
    add(`lake-${i}-bank`, c.bank, grown(lake, 5));
    add(`lake-${i}`, c.water, lake.map((p) => ({ ...p })));
  });
  // Parks: a lawn and a lighter bed in its middle.
  built.parks.forEach((park, i) => {
    add(`park-${i}`, c.park, kept(fineBlob(park.blob)));
    add(`park-${i}-bed`, c.parkPath, fineBlob({ ...park.blob, r: park.blob.r * 0.42 }));
  });
  // The lots along the streets: a garden under every house, a pad under every other
  // building, and on an empty lot a car park or a small green.
  built.lots.forEach((lot, i) => {
    const centre = { x: lot.x, y: lot.y };
    const patch = (grow: number): Point2[] => {
      const half = lot.depth / 2 + grow;
      const local = slab({ x: 0, y: 0 }, lot.rotationDegrees, -lot.width / 2 - grow, lot.width / 2 + grow, half * 2);
      return local.map((p) => ({ x: round1(centre.x + p.x), y: round1(centre.y + p.y) }));
    };
    if (lot.houses) add(`yard-${i}`, i % 2 === 0 ? c.yard : c.yardAlt ?? c.yard, patch(3.5));
    else if (lot.built) add(`pad-${i}`, c.pad, patch(2));
    else if (i % 2 === 0) {
      add(`carpark-${i}`, c.lot, patch(0));
      // Painted bays: thin light strips across the car park.
      const bays = Math.max(2, Math.floor(lot.width / 6));
      for (let k = 1; k < bays; k += 1) {
        const along = -lot.width / 2 + (lot.width * k) / bays;
        const strip = slab({ x: 0, y: 0 }, lot.rotationDegrees, along - 0.35, along + 0.35, lot.depth * 0.7);
        add(`carpark-${i}-bay-${k}`, c.lotLine, strip.map((p) => ({ x: round1(centre.x + p.x), y: round1(centre.y + p.y) })));
      }
    } else add(`green-${i}`, c.park, patch(0));
  });
  // Landmarks' flat shapes.
  for (const landmark of plan.landmarks ?? []) {
    (landmark.areas ?? []).forEach((area, k) => {
      add(`${landmark.id}-area-${k}`, c[area.color], area.points.map(([x, y]) => ({ x, y })));
    });
  }
  // Bridges over the sea: the deck is drawn raised by the kit, so the ground gets only its
  // shadow on the water, further off the higher the deck runs.
  built.seaBridges.forEach((bridge) => {
    const far = bridge.height;
    add(`sea-bridge-${bridge.id}-shadow`, c.bridgeShadow, ribbon(bridge.span.map((p) => ({ x: p.x + far * 0.6, y: p.y + far })), bridge.width + 4));
  });
  // Pavements in built-up areas, a verge under every other road; then the highway casing.
  // Each stretch of road gets its own four-cornered piece, a little longer than the stretch so
  // that neighbours overlap at a bend. Many small simple shapes are much cheaper to draw every
  // frame than one long winding strip, and the kit skips those out of view.
  const inTown = (p: Point2): boolean => plan.districts.some((d) => Math.hypot(p.x - d.x, p.y - d.y) <= d.r);
  const pieceUnder = (a: Point2, b: Point2, width: number): Point2[] => {
    const length = distance(a, b);
    const degrees = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    return slab(a, degrees, -PIECE_OVERLAP, length + PIECE_OVERLAP, width);
  };
  // All verges first, then all pavements, so each colour is one run of shapes.
  for (const paved of [false, true]) {
    built.net.chains.forEach((chain, i) => {
      const extra = chain.kind === "footpath" ? 2 : 7;
      for (let k = 1; k < chain.points.length; k += 1) {
        const a = chain.points[k - 1] as Point2;
        const b = chain.points[k] as Point2;
        if ((chain.frontage && inTown({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })) !== paved) continue;
        add(`verge-${i}-${k}`, paved ? c.sidewalk : c.verge, pieceUnder(a, b, chain.width + extra));
      }
    });
  }
  built.net.chains.forEach((chain, i) => {
    if (chain.width < HIGHWAY_WIDTH) return;
    for (let k = 1; k < chain.points.length; k += 1) {
      add(`casing-${i}-${k}`, c.casing, pieceUnder(chain.points[k - 1] as Point2, chain.points[k] as Point2, chain.width + 7));
    }
  });
  // Street trees: a small round crown at the kerb.
  built.streetTrees.forEach((tree, i) => {
    const crown: Point2[] = [];
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * 2 * Math.PI;
      crown.push({ x: round1(tree.x + 2.3 * Math.cos(a)), y: round1(tree.y + 2.3 * Math.sin(a)) });
    }
    add(`street-tree-${i}`, c.treeDot ?? c.wood, crown);
  });
  // Bridges: a deck across the river under each road that crosses it.
  built.rivers.forEach((river, i) => {
    river.bridges.forEach((bridge, k) => {
      const reach = river.width / 2 + 9;
      add(`bridge-${i}-${k}-edge`, c.pierEdge, slab(bridge, bridge.angle, -reach, reach, bridge.width + 7));
      add(`bridge-${i}-${k}`, c.pier, slab(bridge, bridge.angle, -reach, reach, bridge.width + 4));
    });
  });
  // Jetties with boats moored along both sides.
  plan.jetties.forEach((jetty, i) => {
    const from = { x: jetty.from[0], y: jetty.from[1] };
    const length = Math.hypot(jetty.to[0] - from.x, jetty.to[1] - from.y);
    const degrees = (Math.atan2(jetty.to[1] - from.y, jetty.to[0] - from.x) * 180) / Math.PI;
    add(`jetty-${i}-edge`, c.pierEdge, slab(from, degrees, 0, length, jetty.width + 2));
    add(`jetty-${i}`, c.pier, slab(from, degrees, 0.5, length - 0.5, jetty.width));
    for (let k = 0; k < jetty.boats; k += 1) {
      const along = length * 0.28 + ((length * 0.66) / Math.max(1, jetty.boats)) * k;
      const side = k % 2 === 0 ? 1 : -1;
      const rad = (degrees * Math.PI) / 180;
      const out = side * (jetty.width / 2 + 7.5);
      const berth = { x: from.x + Math.cos(rad) * (along + 2.75) - Math.sin(rad) * out, y: from.y + Math.sin(rad) * (along + 2.75) + Math.cos(rad) * out };
      add(`boat-${i}-${k}`, k % 3 === 0 ? c.boatAlt : c.boat, slab(berth, degrees + 90, -6, 6, 5.5));
    }
  });
  return areas;
}

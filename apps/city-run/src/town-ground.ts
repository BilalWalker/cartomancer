// The ground of the first town as ground areas: filled shapes the kit draws
// exactly in every view. It shows what the ground picture showed (the land
// with its beach, lawns, paved centre, parks, small car parks and
// pavements), but a picture is drawn in strips in a tilted view, which
// turned every slanted edge into steps; a shape has no such steps. Later
// shapes lie on earlier ones. Pure and deterministic: the script writes the
// map file, a test compares with it.
import type { GroundAreaData } from "@kit/index.js";

import type { CityLayout } from "./city-layout.js";
import { GRID_COLUMNS, GRID_ROWS, MARGIN_Y, SPACING, bend } from "./city-plan.js";
import { ISLANDS, crossing, grassEdge, landEdge, pier, r1, type Point2 } from "./land.js";
import { grown } from "./maps/plan-ground.js";
import { smooth } from "./maps/curve.js";
import type { Palette } from "./palette.js";

/** A point of a smooth outline about every this many world units. */
const OUTLINE_STEP = 14;

/** How far a piece of pavement reaches past each end of its piece of street, so that the pieces join. */
const PAVEMENT_OVERLAP = 3;

/** A smooth closed outline through the points, without the repeated first point. */
function outline(points: readonly Point2[], step = OUTLINE_STEP): Point2[] {
  const line = smooth(points, step, true);
  return line.slice(0, -1).map((p) => ({ x: r1(p.x), y: r1(p.y) }));
}

function circle(cx: number, cy: number, radius: number, points = 24): Point2[] {
  return Array.from({ length: points }, (_, k) => {
    const angle = (k / points) * 2 * Math.PI;
    return { x: r1(cx + radius * Math.cos(angle)), y: r1(cy + radius * Math.sin(angle)) };
  });
}

/** The wobbly round outline of a small island, as the ground picture drew it. */
function blob(cx: number, cy: number, radius: number, wobble: number): Point2[] {
  const points: Point2[] = [];
  for (let k = 0; k < 10; k += 1) {
    const angle = (k / 10) * 2 * Math.PI;
    const r = radius * (1 + wobble * Math.sin(3 * angle + cx) + wobble * 0.6 * Math.sin(5 * angle + cy));
    points.push({ x: r1(cx + r * Math.cos(angle)), y: r1(cy + r * Math.sin(angle)) });
  }
  return outline(points, 6);
}

/** A band of `width` from `a` to `b`, reaching `past` beyond both ends. */
function band(a: Point2, b: Point2, width: number, past = 0): Point2[] {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const nx = (-uy * width) / 2;
  const ny = (ux * width) / 2;
  const from = { x: a.x - ux * past, y: a.y - uy * past };
  const to = { x: b.x + ux * past, y: b.y + uy * past };
  return [
    { x: r1(from.x + nx), y: r1(from.y + ny) },
    { x: r1(to.x + nx), y: r1(to.y + ny) },
    { x: r1(to.x - nx), y: r1(to.y - ny) },
    { x: r1(from.x - nx), y: r1(from.y - ny) },
  ];
}

/** A rectangle of `w` by `h` round (cx, cy), turned by `degrees`, moved by (dx, dy) along its own axes first. */
function turnedBox(cx: number, cy: number, w: number, h: number, degrees: number, dx = 0, dy = 0): Point2[] {
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([x, y]) => {
    const px = (x as number) + dx;
    const py = (y as number) + dy;
    return { x: r1(cx + px * cos - py * sin), y: r1(cy + px * sin + py * cos) };
  });
}

/** Blocks of the town centre, paved instead of grassed. */
function isCentreBlock(col: number, row: number): boolean {
  return col >= 3 && col <= 8 && row >= 2 && row <= 5;
}

/** Blocks that get a small car park in one corner. */
function hasCarPark(col: number, row: number): boolean {
  return (col * 7 + row * 3) % 5 === 0;
}

function streetAngleAt(x: number, y: number): number {
  const a = bend(x - 10, y);
  const b = bend(x + 10, y);
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/** The ground areas of the town for a layout and a palette, in drawing order. */
export function townGroundAreas(layout: CityLayout, palette: Palette): GroundAreaData[] {
  const c = palette.ground as Record<string, string>;
  const areas: GroundAreaData[] = [];
  const add = (color: string | undefined, polygon: Point2[]): void => {
    if (color === undefined || polygon.length < 3) return;
    areas.push({ id: `g-${areas.length + 1}`, color, polygon });
  };

  const land = outline(landEdge());
  const islands = ISLANDS.map((i) => ({ sand: blob(i.x, i.y, i.r, 0.12), grass: blob(i.x, i.y, i.r * 0.62, 0.1) }));
  // Lighter shallows around every shore.
  add(c.shallows, grown(land, 17));
  for (const island of islands) add(c.shallows, grown(island.sand, 11));
  // The pier, under the beach at its land end.
  const deck = pier();
  add(c.pierEdge, band(deck.from, deck.to, deck.width + 2));
  add(c.pier, band(deck.from, deck.to, deck.width));
  // Beach, then grass.
  add(c.sand, land);
  add(c.grass, outline(grassEdge()));
  for (const island of islands) {
    add(c.sand, island.sand);
    add(c.grass, island.grass);
  }
  // Street blocks: paved in the centre, two tones of grass elsewhere.
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      const fill = isCentreBlock(col, row) ? c.paved : (col + row) % 2 === 0 ? c.grass : c.grassAlt;
      add(fill, [crossing(col, row), crossing(col + 1, row), crossing(col + 1, row + 1), crossing(col, row + 1)]);
    }
  }
  // Parks: a lawn with a ring path at every park place.
  for (const place of layout.places) {
    if (place.category !== "park") continue;
    add(c.park, circle(place.x, place.y, 34));
    add(c.parkPath, circle(place.x, place.y, 22.75));
    add(c.park, circle(place.x, place.y, 19.25));
  }
  // Car parks: dark ground with painted bays, turned with the street.
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      if (!hasCarPark(col, row)) continue;
      const px = col * SPACING + SPACING / 2 - 27;
      const py = MARGIN_Y + row * SPACING + SPACING / 2 + 33;
      const at = bend(px, py);
      const angle = streetAngleAt(px, py);
      add(c.lot, turnedBox(at.x, at.y, 30, 14, angle));
      for (let k = -3; k <= 3; k += 1) add(c.lotLine, turnedBox(at.x, at.y, 0.6, 11, angle, k * 4, 0));
    }
  }
  // The sandy shore of every water area inside the land.
  for (const area of layout.blockedAreas) {
    if (area.kind !== "water") continue;
    add(c.sand, grown(area.polygon, 6));
  }
  // Pavements: a pale band under every street piece, wider than the street.
  const nodes = new Map(layout.nodes.map((n) => [n.id, n]));
  for (const road of layout.roads) {
    const a = nodes.get(road.fromNodeId);
    const b = nodes.get(road.toNodeId);
    if (a === undefined || b === undefined) continue;
    const extra = road.kind === "footpath" ? 2 : 7;
    add(c.sidewalk, band(a, b, road.width + extra, PAVEMENT_OVERLAP));
  }
  return areas;
}

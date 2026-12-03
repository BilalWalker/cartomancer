// The ground of the town as one picture: the land with its beach, lawns,
// pavements, parks and small car parks, drawn as SVG text. The map's own
// ground colour is the sea, so the land is this picture and everything
// beyond it is water. Pure and deterministic: the script writes the file,
// a test compares with it. No kit import; the shapes come from the layout.
import type { CityLayout } from "./city-layout.js";
import { GROUND_PICTURE } from "./city-layout.js";
import { GRID_COLUMNS, GRID_ROWS, MARGIN_Y, SPACING, WORLD_HEIGHT, WORLD_WIDTH, bend } from "./city-plan.js";
import { ISLANDS, crossing, grassEdge, landEdge, pier, r1, type Point2 } from "./land.js";

export { ISLANDS, grassEdge, landEdge, pier, type Point2 } from "./land.js";
import type { Palette } from "./palette.js";

/** The town's ground picture for the picture loader: its reference and its size in pixels. */
export const CITY_PICTURE = {
  ref: GROUND_PICTURE.ref,
  widthPx: WORLD_WIDTH / GROUND_PICTURE.scale,
  heightPx: WORLD_HEIGHT / GROUND_PICTURE.scale,
} as const;

/** The reference the map file's background picture carries. */
export const GROUND_REF: string = GROUND_PICTURE.ref;
/** World units per picture pixel: the picture has twice the world's size in pixels. */
export const GROUND_SCALE: number = GROUND_PICTURE.scale;

/** A closed smooth curve through the points (Catmull-Rom, as cubic Bezier path data). */
export function smoothClosedPath(points: readonly Point2[]): string {
  const n = points.length;
  const at = (i: number): Point2 => points[((i % n) + n) % n] as Point2;
  let d = `M${at(0).x} ${at(0).y}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1 = { x: r1(p1.x + (p2.x - p0.x) / 6), y: r1(p1.y + (p2.y - p0.y) / 6) };
    const c2 = { x: r1(p2.x - (p3.x - p1.x) / 6), y: r1(p2.y - (p3.y - p1.y) / 6) };
    d += `C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p2.x} ${p2.y}`;
  }
  return `${d}Z`;
}

function polygonPath(points: readonly Point2[]): string {
  return `M${points.map((p) => `${p.x} ${p.y}`).join("L")}Z`;
}

/** The four bent corners of the street block right and below crossing (col, row). */
function blockCorners(col: number, row: number): Point2[] {
  return [crossing(col, row), crossing(col + 1, row), crossing(col + 1, row + 1), crossing(col, row + 1)];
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
  return r1((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
}

function blob(cx: number, cy: number, radius: number, wobble: number): string {
  const points: Point2[] = [];
  for (let k = 0; k < 10; k += 1) {
    const angle = (k / 10) * 2 * Math.PI;
    const r = radius * (1 + wobble * Math.sin(3 * angle + cx) + wobble * 0.6 * Math.sin(5 * angle + cy));
    points.push({ x: r1(cx + r * Math.cos(angle)), y: r1(cy + r * Math.sin(angle)) });
  }
  return smoothClosedPath(points);
}

/**
 * The SVG text of the ground picture for a layout and a palette. Its view
 * box is the world (one unit is one world unit); its pixel size is the world
 * size divided by GROUND_SCALE.
 */
export function groundArtSvg(layout: CityLayout, palette: Palette): string {
  const c = palette.ground;
  const nodes = new Map(layout.nodes.map((n) => [n.id, n]));
  const out: string[] = [];
  const widthPx = WORLD_WIDTH / GROUND_SCALE;
  const heightPx = WORLD_HEIGHT / GROUND_SCALE;
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPx}" height="${heightPx}" viewBox="0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}">`,
  );
  // Sea, with lighter shallows around every shore.
  out.push(`<rect width="${WORLD_WIDTH}" height="${WORLD_HEIGHT}" fill="${c.sea}"/>`);
  const land = smoothClosedPath(landEdge());
  const grass = smoothClosedPath(grassEdge());
  const islands = ISLANDS.map((i) => ({ sand: blob(i.x, i.y, i.r, 0.12), grass: blob(i.x, i.y, i.r * 0.62, 0.1) }));
  out.push(`<g fill="none" stroke="${c.shallows}" stroke-linejoin="round">`);
  out.push(`<path d="${land}" stroke-width="34"/>`);
  for (const island of islands) out.push(`<path d="${island.sand}" stroke-width="22"/>`);
  out.push(`</g>`);
  // Pier, under the beach at its land end.
  const deck = pier();
  out.push(
    `<line x1="${deck.from.x}" y1="${deck.from.y}" x2="${deck.to.x}" y2="${deck.to.y}" stroke="${c.pierEdge}" stroke-width="${deck.width + 2}"/>`,
    `<line x1="${deck.from.x}" y1="${deck.from.y}" x2="${deck.to.x}" y2="${deck.to.y}" stroke="${c.pier}" stroke-width="${deck.width}" stroke-dasharray="3 0.8"/>`,
  );
  // Beach, then grass.
  out.push(`<path d="${land}" fill="${c.sand}"/>`);
  out.push(`<path d="${grass}" fill="${c.grass}" stroke="${c.grassEdge}" stroke-width="1.5"/>`);
  for (const island of islands) {
    out.push(`<path d="${island.sand}" fill="${c.sand}"/>`, `<path d="${island.grass}" fill="${c.grass}"/>`);
  }
  // Street blocks: paved in the centre, two tones of grass elsewhere.
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      const fill = isCentreBlock(col, row) ? c.paved : (col + row) % 2 === 0 ? c.grass : c.grassAlt;
      out.push(`<path d="${polygonPath(blockCorners(col, row))}" fill="${fill}"/>`);
    }
  }
  // Parks: a lawn with a ring path at every park place.
  for (const place of layout.places) {
    if (place.category !== "park") continue;
    out.push(
      `<circle cx="${place.x}" cy="${place.y}" r="34" fill="${c.park}"/>`,
      `<circle cx="${place.x}" cy="${place.y}" r="21" fill="none" stroke="${c.parkPath}" stroke-width="3.5"/>`,
    );
  }
  // Car parks: dark ground with painted bays, turned with the street.
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      if (!hasCarPark(col, row)) continue;
      const px = col * SPACING + SPACING / 2 - 27;
      const py = MARGIN_Y + row * SPACING + SPACING / 2 + 33;
      const at = bend(px, py);
      const angle = streetAngleAt(px, py);
      const bays: string[] = [];
      for (let k = -3; k <= 3; k += 1) bays.push(`M${k * 4} -5.5V5.5`);
      out.push(
        `<g transform="translate(${at.x} ${at.y}) rotate(${angle})">`,
        `<rect x="-15" y="-7" width="30" height="14" rx="1.5" fill="${c.lot}"/>`,
        `<path d="${bays.join("")}" stroke="${c.lotLine}" stroke-width="0.6" fill="none"/>`,
        `</g>`,
      );
    }
  }
  // Shore of every water area inside the land.
  for (const area of layout.blockedAreas) {
    if (area.kind !== "water") continue;
    out.push(
      `<path d="${polygonPath(area.polygon)}" fill="${c.sand}" stroke="${c.sand}" stroke-width="12" stroke-linejoin="round"/>`,
    );
  }
  // Pavements: a pale band under every street piece, wider than the street.
  out.push(`<g fill="none" stroke="${c.sidewalk}" stroke-linecap="round">`);
  for (const road of layout.roads) {
    const a = nodes.get(road.fromNodeId);
    const b = nodes.get(road.toNodeId);
    if (a === undefined || b === undefined) continue;
    const extra = road.kind === "footpath" ? 2 : 7;
    out.push(`<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke-width="${road.width + extra}"/>`);
  }
  out.push(`</g>`, `</svg>`);
  return out.join("\n") + "\n";
}

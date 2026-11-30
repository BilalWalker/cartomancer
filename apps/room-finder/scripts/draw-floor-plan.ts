// Draws the clinic floor plan picture as SVG text from the Layout_Data.
//
// Pure function: the same layout and palette always give the same text. No
// clock, no file access, no script, no link to anything outside the text.
//
// Scale: the kit draws a background picture with its top left corner at the
// world origin and a size of (picture pixels x scale) world units (see
// `checkBackgroundPicture` in kit/engine/src/views/layers-areas.ts). The
// layout uses scale 1, so this picture is WORLD_WIDTH by WORLD_HEIGHT pixels,
// one picture pixel per world unit.
import type { PlaceData } from "@kit/index.js";
import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type ClinicLayout,
} from "../src/map/clinic-layout.js";
import type { Palette } from "../src/palette.js";

export interface RoomBox {
  id: string;
  name: string;
  /** Left, top, width and height, in world units. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Centre of the room: the place position. */
  cx: number;
  cy: number;
  /** The side that has the door gap, and the gap centre along that side. */
  doorSide: "top" | "bottom" | "left" | "right";
  doorAt: number;
  doorWidth: number;
}

const DEFAULT_SIZE = { width: 90, height: 50 };

/** Sizes that differ from the default, so rooms fit between corridors. */
const SIZES: Record<string, { width: number; height: number }> = {
  entrance: { width: 80, height: 28 },
  reception: { width: 50, height: 28 },
  "office-director": { width: 80, height: 50 },
  "office-nurses": { width: 50, height: 50 },
  "restroom-north": { width: 50, height: 50 },
  "supply-room": { width: 50, height: 50 },
  "restroom-south": { width: 50, height: 50 },
  "exam-7": { width: 50, height: 50 },
  "waiting-west": { width: 50, height: 50 },
};

const DOOR_WIDTH = 20;
const DOOR_MARGIN = 4;
const FONT_PX = 9;
const GLYPH_WIDTH_FACTOR = 0.55;
const TEXT_PADDING = 6;
/**
 * Distance from the top wall to the middle of the room name. The kit draws
 * its place dot and place label on the room centre, so the name in the
 * picture sits near the top wall, where they do not cover it.
 */
export const NAME_INSET = 7;

function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

interface Vec {
  x: number;
  y: number;
}

/** The point of a layout corridor nearest to `p`, and the direction away from the room. */
function nearestCorridorDirection(layout: ClinicLayout, p: Vec): { point: Vec; away: Vec } {
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));
  let best: { point: Vec; dist: number; other: Vec } | undefined;
  for (const road of layout.roads) {
    const a = byId.get(road.fromNodeId);
    const b = byId.get(road.toNodeId);
    if (a === undefined || b === undefined) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const point = { x: a.x + t * dx, y: a.y + t * dy };
    const dist = Math.hypot(point.x - p.x, point.y - p.y);
    if (best === undefined || dist < best.dist) {
      const farEnd = Math.hypot(a.x - p.x, a.y - p.y) > Math.hypot(b.x - p.x, b.y - p.y) ? a : b;
      best = { point, dist, other: { x: farEnd.x, y: farEnd.y } };
    }
  }
  if (best === undefined) return { point: p, away: { x: 0, y: 1 } };
  if (best.dist < 1e-6) {
    // The room sits on a corridor end: the door faces along the corridor.
    return { point: best.point, away: { x: best.other.x - p.x, y: best.other.y - p.y } };
  }
  return { point: best.point, away: { x: best.point.x - p.x, y: best.point.y - p.y } };
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/** The box of one room, centred on its place, with a door gap towards the nearest corridor. */
export function roomBox(layout: ClinicLayout, place: PlaceData): RoomBox {
  const size = SIZES[place.id] ?? DEFAULT_SIZE;
  const x = place.x - size.width / 2;
  const y = place.y - size.height / 2;
  const { point, away } = nearestCorridorDirection(layout, place);
  const horizontal = Math.abs(away.x) > Math.abs(away.y);
  const doorSide: RoomBox["doorSide"] = horizontal
    ? away.x > 0
      ? "right"
      : "left"
    : away.y > 0
      ? "bottom"
      : "top";
  const sideLength = horizontal ? size.height : size.width;
  const doorWidth = Math.min(DOOR_WIDTH, sideLength - 2 * DOOR_MARGIN);
  const sideStart = horizontal ? y : x;
  const wanted = horizontal ? point.y : point.x;
  const doorAt = clamp(
    wanted,
    sideStart + doorWidth / 2 + DOOR_MARGIN,
    sideStart + sideLength - doorWidth / 2 - DOOR_MARGIN,
  );
  return {
    id: place.id,
    name: place.name,
    x,
    y,
    width: size.width,
    height: size.height,
    cx: place.x,
    cy: place.y,
    doorSide,
    doorAt,
    doorWidth,
  };
}

export function roomBoxes(layout: ClinicLayout): RoomBox[] {
  return layout.places.map((place) => roomBox(layout, place));
}

/** One room outline as an open path: the four walls with the door side split by a gap. */
function outlinePath(box: RoomBox): string {
  const left = box.x;
  const top = box.y;
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const g0 = box.doorAt - box.doorWidth / 2;
  const g1 = box.doorAt + box.doorWidth / 2;
  const m = (px: number, py: number): string => `M${fmt(px)} ${fmt(py)}`;
  const l = (px: number, py: number): string => `L${fmt(px)} ${fmt(py)}`;
  // Walk clockwise from the top left corner, starting each side's first run
  // after the gap when the gap is on that side.
  switch (box.doorSide) {
    case "top":
      return [m(g1, top), l(right, top), l(right, bottom), l(left, bottom), l(left, top), l(g0, top)].join("");
    case "right":
      return [m(right, g1), l(right, bottom), l(left, bottom), l(left, top), l(right, top), l(right, g0)].join("");
    case "bottom":
      return [m(g0, bottom), l(left, bottom), l(left, top), l(right, top), l(right, bottom), l(g1, bottom)].join("");
    case "left":
      return [m(left, g0), l(left, top), l(right, top), l(right, bottom), l(left, bottom), l(left, g1)].join("");
  }
}

function roomName(box: RoomBox, textColor: string): string {
  const natural = box.name.length * FONT_PX * GLYPH_WIDTH_FACTOR;
  const available = box.width - TEXT_PADDING;
  const fit =
    natural > available
      ? ` textLength="${fmt(available)}" lengthAdjust="spacingAndGlyphs"`
      : "";
  return (
    `<text x="${fmt(box.cx)}" y="${fmt(box.y + NAME_INSET)}" text-anchor="middle" ` +
    `dominant-baseline="central" font-family="sans-serif" font-size="${FONT_PX}" ` +
    `fill="${textColor}"${fit}>${escapeXml(box.name)}</text>`
  );
}

/**
 * The floor plan as SVG text: a ground rectangle, one outlined room per place
 * with a door gap towards the nearest corridor, and the room name above the
 * room centre, near the top wall. Size is WORLD_WIDTH by WORLD_HEIGHT pixels.
 */
export function drawFloorPlan(layout: ClinicLayout, palette: Palette): string {
  const ground = palette.colors.ground ?? "#ffffff";
  const roomFill = palette.colors.placeLabelBackground ?? "#ffffff";
  const wall = palette.colors.rim ?? "#000000";
  const textColor = palette.colors.placeLabelText ?? "#000000";
  const wallWidth = palette.lineStyles.rim?.width ?? 2;
  const boxes = roomBoxes(layout);
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WORLD_WIDTH}" height="${WORLD_HEIGHT}" ` +
      `viewBox="0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}">`,
  );
  parts.push(`<rect x="0" y="0" width="${WORLD_WIDTH}" height="${WORLD_HEIGHT}" fill="${ground}"/>`);
  for (const box of boxes) {
    parts.push(
      `<rect x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.width)}" height="${fmt(box.height)}" fill="${roomFill}"/>`,
    );
  }
  for (const box of boxes) {
    parts.push(
      `<path d="${outlinePath(box)}" fill="none" stroke="${wall}" stroke-width="${fmt(wallWidth)}" stroke-linejoin="round"/>`,
    );
  }
  for (const box of boxes) parts.push(roomName(box, textColor));
  parts.push("</svg>");
  return parts.join("\n") + "\n";
}

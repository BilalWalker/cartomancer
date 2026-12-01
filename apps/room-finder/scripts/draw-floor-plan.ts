// Draws the clinic floor plan picture as SVG text from the Layout_Data.
//
// Pure function: the same layout and palette always give the same text. No
// clock, no file access, no script, no link to anything outside the text.
//
// Scale: the kit draws a background picture with its top left corner at the
// world origin and a size of (picture pixels x scale) world units (see
// `checkBackgroundPicture` in kit/engine/src/views/layers-areas.ts). The
// layout is in metres and the picture has PICTURE_PIXELS_PER_METRE pixels per
// metre, so the picture is PICTURE_WIDTH_PX by PICTURE_HEIGHT_PX pixels and
// the map's scale is PICTURE_SCALE metres per pixel. The drawing below is in
// metres, inside one group that scales it up to pixels.
import type { PlaceData } from "@kit/index.js";
import {
  PICTURE_HEIGHT_PX,
  PICTURE_PIXELS_PER_METRE,
  PICTURE_WIDTH_PX,
  type ClinicLayout,
  type RoomData,
} from "../src/map/clinic-layout.js";
import type { Palette } from "../src/palette.js";

export interface RoomBox {
  id: string;
  name: string;
  /** Left, top, width and height, in metres. */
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

const DOOR_WIDTH = 1.2;
const DOOR_MARGIN = 0.4;
const FONT_SIZE = 0.8;
const GLYPH_WIDTH_FACTOR = 0.55;
const TEXT_PADDING = 0.3;
/**
 * Distance from the top wall to the middle of the room name, in metres. The
 * kit draws its place dot and place label on the room centre, so the name in
 * the picture sits near the top wall, where they do not cover it.
 */
export const NAME_INSET = 0.8;

function fmt(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const EDGE = 1e-9;

/** The box of one room from its outline and door point; the door lies on one side. */
export function roomBox(place: PlaceData, room: RoomData): RoomBox {
  const { x, y, width, height, door } = room;
  let doorSide: RoomBox["doorSide"];
  if (Math.abs(door.y - y) <= EDGE) doorSide = "top";
  else if (Math.abs(door.y - (y + height)) <= EDGE) doorSide = "bottom";
  else if (Math.abs(door.x - x) <= EDGE) doorSide = "left";
  else doorSide = "right";
  const horizontal = doorSide === "left" || doorSide === "right";
  const sideLength = horizontal ? height : width;
  const doorWidth = Math.min(DOOR_WIDTH, sideLength - 2 * DOOR_MARGIN);
  return {
    id: place.id,
    name: place.name,
    x,
    y,
    width,
    height,
    cx: place.x,
    cy: place.y,
    doorSide,
    doorAt: horizontal ? door.y : door.x,
    doorWidth,
  };
}

export function roomBoxes(layout: ClinicLayout): RoomBox[] {
  const byId = new Map(layout.rooms.map((room) => [room.id, room]));
  return layout.places.map((place) => {
    const room = byId.get(place.id);
    if (room === undefined) throw new Error(`The layout has no outline for the room "${place.id}".`);
    return roomBox(place, room);
  });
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
  const natural = box.name.length * FONT_SIZE * GLYPH_WIDTH_FACTOR;
  const available = box.width - TEXT_PADDING;
  const fit =
    natural > available
      ? ` textLength="${fmt(available)}" lengthAdjust="spacingAndGlyphs"`
      : "";
  return (
    `<text x="${fmt(box.cx)}" y="${fmt(box.y + NAME_INSET)}" text-anchor="middle" ` +
    `dominant-baseline="central" font-family="sans-serif" font-size="${FONT_SIZE}" ` +
    `fill="${textColor}"${fit}>${escapeXml(box.name)}</text>`
  );
}

/**
 * The floor plan as SVG text: a ground rectangle, one outlined room per place
 * with a door gap on the side that faces the corridor, and the room name above
 * the room centre, near the top wall. Size is PICTURE_WIDTH_PX by
 * PICTURE_HEIGHT_PX pixels.
 */
export function drawFloorPlan(layout: ClinicLayout, palette: Palette): string {
  const ground = palette.colors.ground ?? "#ffffff";
  const roomFill = palette.colors.placeLabelBackground ?? "#ffffff";
  const wall = palette.colors.rim ?? "#000000";
  const textColor = palette.colors.placeLabelText ?? "#000000";
  // The palette gives the wall width in picture pixels; the group is in metres.
  const wallWidth = (palette.lineStyles.rim?.width ?? 2) / PICTURE_PIXELS_PER_METRE;
  const boxes = roomBoxes(layout);
  const width = PICTURE_WIDTH_PX / PICTURE_PIXELS_PER_METRE;
  const height = PICTURE_HEIGHT_PX / PICTURE_PIXELS_PER_METRE;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PICTURE_WIDTH_PX}" height="${PICTURE_HEIGHT_PX}" ` +
      `viewBox="0 0 ${PICTURE_WIDTH_PX} ${PICTURE_HEIGHT_PX}">`,
  );
  parts.push(`<g transform="scale(${PICTURE_PIXELS_PER_METRE})">`);
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${ground}"/>`);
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
  parts.push("</g>");
  parts.push("</svg>");
  return parts.join("\n") + "\n";
}

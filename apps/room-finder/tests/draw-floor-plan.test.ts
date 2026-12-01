import { describe, expect, it } from "vitest";
import { drawFloorPlan, roomBoxes } from "../scripts/draw-floor-plan.js";
import {
  PICTURE_HEIGHT_PX,
  PICTURE_SCALE,
  PICTURE_WIDTH_PX,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clinicLayout,
} from "../src/map/clinic-layout.js";
import { ROOM_KINDS, kindFills, palette, type RoomKind } from "../src/palette.js";

const svg = drawFloorPlan(clinicLayout, palette);

function count(text: string, part: string): number {
  return text.split(part).length - 1;
}

describe("drawFloorPlan", () => {
  it("gives the same text on every call", () => {
    expect(drawFloorPlan(clinicLayout, palette)).toBe(svg);
  });

  it("carries no Room name and no text, because the kit's place labels draw each name once", () => {
    expect(svg).not.toContain("<text");
    for (const place of clinicLayout.places) {
      expect(count(svg, place.name), place.name).toBe(0);
    }
  });

  it("fills each Room outline with the fill of its kind", () => {
    expect(new Set(Object.values(kindFills)).size).toBe(ROOM_KINDS.length);
    for (const box of roomBoxes(clinicLayout)) {
      const fill = kindFills[box.category as RoomKind];
      expect(fill, box.id).toBeDefined();
      const rect = `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="${fill}"/>`;
      expect(count(svg, rect), box.id).toBe(1);
    }
    for (const kind of ROOM_KINDS) {
      expect(clinicLayout.places.some((p) => p.category === kind), kind).toBe(true);
      expect(svg).toContain(kindFills[kind]);
    }
  });

  it("refuses a room whose kind has no fill", () => {
    expect(() => drawFloorPlan(clinicLayout, palette, {})).toThrow(/no fill/);
  });

  it("has no script and no reference to anything outside the text", () => {
    const withoutNamespace = svg.replace('xmlns="http://www.w3.org/2000/svg"', "");
    for (const banned of ["<script", "href", "http", "url(", "<image", "<use", "<foreignObject", "@import", " on"]) {
      expect(withoutNamespace.includes(banned), banned).toBe(false);
    }
  });

  it("is as large as the map: 20 picture pixels per metre, a scale of 0.05 metres per pixel", () => {
    expect(clinicLayout.backgroundPicture?.scale).toBe(PICTURE_SCALE);
    expect(PICTURE_SCALE).toBe(0.05);
    expect(svg).toContain(`width="${PICTURE_WIDTH_PX}" height="${PICTURE_HEIGHT_PX}"`);
    expect(svg).toContain(`viewBox="0 0 ${PICTURE_WIDTH_PX} ${PICTURE_HEIGHT_PX}"`);
    expect(PICTURE_WIDTH_PX * PICTURE_SCALE).toBeCloseTo(WORLD_WIDTH, 6);
    expect(PICTURE_HEIGHT_PX * PICTURE_SCALE).toBeCloseTo(WORLD_HEIGHT, 6);
    for (const box of roomBoxes(clinicLayout)) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(WORLD_WIDTH);
      expect(box.y + box.height).toBeLessThanOrEqual(WORLD_HEIGHT);
    }
  });

  it("uses colours from the palette", () => {
    expect(svg).toContain(palette.colors.ground);
    expect(svg).toContain(palette.colors.rim);
  });

  it("puts rooms around the Rooms without overlap and clear of the corridors", () => {
    const boxes = roomBoxes(clinicLayout);
    for (const box of boxes) {
      expect(box.x).toBeLessThan(box.cx);
      expect(box.x + box.width).toBeGreaterThan(box.cx);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const apart =
          a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart, `${a.id} and ${b.id}`).toBe(true);
      }
    }
    const nodes = new Map(clinicLayout.nodes.map((n) => [n.id, n]));
    for (const box of boxes) {
      const onCorridorEnd = clinicLayout.nodes.some((n) => n.x === box.cx && n.y === box.cy);
      if (onCorridorEnd) continue;
      for (const road of clinicLayout.roads) {
        const a = nodes.get(road.fromNodeId)!;
        const b = nodes.get(road.toNodeId)!;
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
        for (let s = 0; s <= steps; s++) {
          const x = a.x + ((b.x - a.x) * s) / steps;
          const y = a.y + ((b.y - a.y) * s) / steps;
          const inside = x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height;
          expect(inside, `${box.id} on ${road.id}`).toBe(false);
        }
      }
    }
  });

  it("opens each door gap towards the nearest corridor, within the wall it is on", () => {
    for (const box of roomBoxes(clinicLayout)) {
      const horizontal = box.doorSide === "left" || box.doorSide === "right";
      const start = horizontal ? box.y : box.x;
      const length = horizontal ? box.height : box.width;
      expect(box.doorAt - box.doorWidth / 2, box.id).toBeGreaterThanOrEqual(start);
      expect(box.doorAt + box.doorWidth / 2, box.id).toBeLessThanOrEqual(start + length);
      expect(box.doorWidth, box.id).toBeGreaterThan(0);
    }
    const byId = new Map(roomBoxes(clinicLayout).map((b) => [b.id, b]));
    expect(byId.get("exam-1")?.doorSide).toBe("bottom");
    expect(byId.get("exam-5")?.doorSide).toBe("top");
    expect(byId.get("exam-7")?.doorSide).toBe("bottom");
    expect(byId.get("office-nurses")?.doorSide).toBe("right");
    expect(byId.get("entrance")?.doorSide).toBe("top");
  });
});

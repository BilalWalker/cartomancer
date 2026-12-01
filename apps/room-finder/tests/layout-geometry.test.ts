// The geometry of the clinic layout, in metres. Every failure message names the
// Room and the rule that failed, so a broken layout says what to move.
import { describe, expect, it } from "vitest";
import {
  CORRIDOR_WIDTH,
  MAIN_CORRIDORS,
  PICTURE_HEIGHT_PX,
  PICTURE_SCALE,
  PICTURE_WIDTH_PX,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clinicLayout,
} from "../src/map/clinic-layout.js";
import type { RoomData } from "../src/map/clinic-layout.js";
import { buildMap } from "../src/map/map-builder.js";
import { palette } from "../src/palette.js";

interface Pt {
  x: number;
  y: number;
}
interface Seg {
  id: string;
  a: Pt;
  b: Pt;
}

const HALF = CORRIDOR_WIDTH / 2;
/** How far a door may be from the corridor line beyond the half width, in metres. */
const DOOR_SLACK = 0.5;
const EPS = 1e-9;

const nodes = new Map(clinicLayout.nodes.map((n) => [n.id, n]));
const corridors: Seg[] = clinicLayout.roads.map((road) => ({
  id: road.id,
  a: nodes.get(road.fromNodeId)!,
  b: nodes.get(road.toNodeId)!,
}));
const roomsById = new Map(clinicLayout.rooms.map((r) => [r.id, r]));

function pointToSegment(p: Pt, s: Seg): number {
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / len2));
  return Math.hypot(p.x - (s.a.x + t * dx), p.y - (s.a.y + t * dy));
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function segmentsCross(p1: Pt, p2: Pt, q1: Pt, q2: Pt): boolean {
  const d1 = cross(q1, q2, p1);
  const d2 = cross(q1, q2, p2);
  const d3 = cross(p1, p2, q1);
  const d4 = cross(p1, p2, q2);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function corners(r: RoomData): Pt[] {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y },
    { x: r.x + r.width, y: r.y + r.height },
    { x: r.x, y: r.y + r.height },
  ];
}

function insideOrOn(r: RoomData, p: Pt): boolean {
  return p.x >= r.x - EPS && p.x <= r.x + r.width + EPS && p.y >= r.y - EPS && p.y <= r.y + r.height + EPS;
}

/** The shortest distance from the outline (its four walls and inside) to a corridor line. */
function outlineToCorridor(r: RoomData, s: Seg): number {
  const c = corners(r);
  if (insideOrOn(r, s.a) || insideOrOn(r, s.b)) return 0;
  let best = Infinity;
  for (let i = 0; i < 4; i += 1) {
    const p = c[i]!;
    const q = c[(i + 1) % 4]!;
    if (segmentsCross(p, q, s.a, s.b)) return 0;
    best = Math.min(best, pointToSegment(p, s), pointToSegment(s.a, { id: "", a: p, b: q }), pointToSegment(s.b, { id: "", a: p, b: q }));
  }
  return best;
}

function overlap(a: RoomData, b: RoomData): boolean {
  return a.x < b.x + b.width - EPS && b.x < a.x + a.width - EPS && a.y < b.y + b.height - EPS && b.y < a.y + a.height - EPS;
}

function nearestCorridor(p: Pt): { seg: Seg; dist: number } {
  let best = { seg: corridors[0]!, dist: Infinity };
  for (const seg of corridors) {
    const dist = pointToSegment(p, seg);
    if (dist < best.dist) best = { seg, dist };
  }
  return best;
}

function onOutline(r: RoomData, p: Pt): boolean {
  const onX = Math.abs(p.x - r.x) <= EPS || Math.abs(p.x - (r.x + r.width)) <= EPS;
  const onY = Math.abs(p.y - r.y) <= EPS || Math.abs(p.y - (r.y + r.height)) <= EPS;
  return (onX && p.y >= r.y - EPS && p.y <= r.y + r.height + EPS) || (onY && p.x >= r.x - EPS && p.x <= r.x + r.width + EPS);
}

describe("clinic layout geometry (metres)", () => {
  it("has one outline per place, with the same ids in the same order", () => {
    expect(clinicLayout.rooms.map((r) => r.id)).toEqual(clinicLayout.places.map((p) => p.id));
  });

  it("puts every Room beside a corridor, with its door on the outline and on that corridor", () => {
    for (const room of clinicLayout.rooms) {
      expect(onOutline(room, room.door), `${room.id}: the door is not on the room outline`).toBe(true);
      const { seg, dist } = nearestCorridor(room.door);
      expect(
        dist,
        `${room.id}: the door is ${dist.toFixed(2)} m from the nearest corridor (${seg.id}), more than half the width plus ${DOOR_SLACK} m`,
      ).toBeLessThanOrEqual(HALF + DOOR_SLACK + EPS);
      const gap = outlineToCorridor(room, seg) - HALF;
      expect(gap, `${room.id}: the room is not beside corridor ${seg.id} (gap ${gap.toFixed(2)} m)`).toBeLessThanOrEqual(DOOR_SLACK + EPS);
    }
  });

  it("puts no Room outline on or across a corridor", () => {
    for (const room of clinicLayout.rooms) {
      for (const seg of corridors) {
        const edgeDistance = outlineToCorridor(room, seg) - HALF;
        expect(edgeDistance, `${room.id}: the outline overlaps corridor ${seg.id} by ${(-edgeDistance).toFixed(2)} m`).toBeGreaterThanOrEqual(-EPS);
      }
    }
  });

  it("puts no two Room outlines on top of each other", () => {
    const rooms = clinicLayout.rooms;
    for (let i = 0; i < rooms.length; i += 1) {
      for (let j = i + 1; j < rooms.length; j += 1) {
        expect(overlap(rooms[i]!, rooms[j]!), `${rooms[i]!.id} and ${rooms[j]!.id}: the outlines overlap`).toBe(false);
      }
    }
  });

  it("gives each Room a side of 3 to 6 m and keeps it on the floor", () => {
    for (const room of clinicLayout.rooms) {
      for (const [side, value] of [["width", room.width], ["height", room.height]] as const) {
        expect(value, `${room.id}: the ${side} ${value} m is under 3 m`).toBeGreaterThanOrEqual(3);
        expect(value, `${room.id}: the ${side} ${value} m is over 6 m`).toBeLessThanOrEqual(6);
      }
      expect(room.x, `${room.id}: the outline leaves the floor on the left`).toBeGreaterThanOrEqual(0);
      expect(room.y, `${room.id}: the outline leaves the floor at the top`).toBeGreaterThanOrEqual(0);
      expect(room.x + room.width, `${room.id}: the outline leaves the floor on the right`).toBeLessThanOrEqual(WORLD_WIDTH);
      expect(room.y + room.height, `${room.id}: the outline leaves the floor at the bottom`).toBeLessThanOrEqual(WORLD_HEIGHT);
    }
  });

  it("puts each place inside its outline, and its nearest corridor is the one at the door", () => {
    for (const place of clinicLayout.places) {
      const room = roomsById.get(place.id)!;
      expect(insideOrOn(room, place), `${place.id}: the place is outside its outline`).toBe(true);
      expect(nearestCorridor(place).seg.id, `${place.id}: the place snaps to another corridor than its door`).toBe(nearestCorridor(room.door).seg.id);
    }
  });

  it("keeps the five named Rooms off the corridor lines", () => {
    for (const id of ["office-nurses", "restroom-north", "supply-room", "restroom-south", "reception"]) {
      const room = roomsById.get(id)!;
      for (const seg of corridors) {
        expect(outlineToCorridor(room, seg), `${id}: sits on corridor ${seg.id}`).toBeGreaterThanOrEqual(HALF - EPS);
      }
    }
  });

  it("keeps the Entrance at the end of a corridor", () => {
    const door = roomsById.get("entrance")!.door;
    const ends = clinicLayout.nodes.filter((n) => clinicLayout.roads.filter((r) => r.fromNodeId === n.id || r.toNodeId === n.id).length === 1);
    expect(ends.some((n) => Math.hypot(n.x - door.x, n.y - door.y) <= HALF + EPS), "entrance: the door is not at a corridor end").toBe(true);
  });

  it("has all five Room kinds", () => {
    const kinds = new Set(clinicLayout.places.map((p) => p.category));
    expect([...kinds].sort()).toEqual(["exam", "facilities", "office", "service", "waiting"]);
  });

  it("makes the main corridors 40 to 60 m long and the width 2 m", () => {
    expect(CORRIDOR_WIDTH).toBe(2);
    for (const chain of MAIN_CORRIDORS) {
      let length = 0;
      for (let i = 0; i + 1 < chain.length; i += 1) {
        const a = nodes.get(chain[i]!)!;
        const b = nodes.get(chain[i + 1]!)!;
        length += Math.hypot(b.x - a.x, b.y - a.y);
      }
      expect(length, `main corridor ${chain.join("-")} is ${length} m`).toBeGreaterThanOrEqual(40);
      expect(length, `main corridor ${chain.join("-")} is ${length} m`).toBeLessThanOrEqual(60);
    }
  });

  it("closes the corridor loop and puts one wall area across one corridor of it", () => {
    const loop = ["nw-n", "n-ne", "ne-e", "e-se", "se-s", "s-sw", "sw-w", "w-nw"];
    for (const link of loop) {
      expect(clinicLayout.roads.some((r) => r.id === `c-${link}`), `the loop has no corridor ${link}`).toBe(true);
    }
    expect(clinicLayout.blockedAreas).toHaveLength(1);
    const wall = clinicLayout.blockedAreas[0]!;
    expect(wall.kind).toBe("wall");
    const crossed = corridors.filter((seg) =>
      wall.polygon.some((p, i) => segmentsCross(seg.a, seg.b, p, wall.polygon[(i + 1) % wall.polygon.length]!)),
    );
    expect(crossed.map((s) => s.id)).toEqual(["c-e-se"]);
  });
});

describe("picture scale covers the floor (Property 12)", () => {
  it("writes a scale in metres per pixel that makes the picture as large as the floor", () => {
    const map = buildMap(clinicLayout, palette);
    const scale = map.backgroundPicture?.scale ?? 0;
    expect(scale).toBe(PICTURE_SCALE);
    expect(Math.abs(PICTURE_WIDTH_PX * scale - WORLD_WIDTH)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(PICTURE_HEIGHT_PX * scale - WORLD_HEIGHT)).toBeLessThanOrEqual(0.01);
  });
});

// The ground of the first town as ground areas.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { Engine } from "@kit/index.js";
import { layout } from "../src/city-layout.js";
import { cityMapText } from "../src/city-map-text.js";
import { WORLD_HEIGHT, WORLD_WIDTH } from "../src/city-plan.js";
import { landEdge } from "../src/land.js";
import { palette } from "../src/palette.js";
import { townGroundAreas } from "../src/town-ground.js";

const areas = townGroundAreas(layout, palette);
const ground = palette.ground as Record<string, string>;

function inside(p: { x: number; y: number }, polygon: readonly { x: number; y: number }[]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

describe("the town's ground areas", () => {
  it("are shapes with three or more finite corners, an id of their own and a colour of the palette", () => {
    expect(areas.length).toBeGreaterThan(layout.roads.length);
    expect(new Set(areas.map((a) => a.id)).size).toBe(areas.length);
    const colours = new Set(Object.values(ground));
    for (const area of areas) {
      expect(area.polygon.length, area.id).toBeGreaterThanOrEqual(3);
      expect(colours.has(area.color), area.id).toBe(true);
      for (const p of area.polygon) expect(Number.isFinite(p.x) && Number.isFinite(p.y), area.id).toBe(true);
    }
  });

  it("are the same every time", () => {
    expect(townGroundAreas(layout, palette)).toEqual(areas);
  });

  it("start with the shallows round the land, then the beach, in that order", () => {
    expect(areas[0]!.color).toBe(ground.shallows);
    const beach = areas.findIndex((a) => a.color === ground.sand);
    expect(beach).toBeGreaterThan(0);
    // The shallows reach further out than the beach on every side.
    const reach = (polygon: readonly { x: number; y: number }[]) => ({
      left: Math.min(...polygon.map((p) => p.x)),
      right: Math.max(...polygon.map((p) => p.x)),
      top: Math.min(...polygon.map((p) => p.y)),
      bottom: Math.max(...polygon.map((p) => p.y)),
    });
    const outer = reach(areas[0]!.polygon);
    const inner = reach(areas[beach]!.polygon);
    expect(outer.left).toBeLessThan(inner.left);
    expect(outer.right).toBeGreaterThan(inner.right);
    expect(outer.top).toBeLessThan(inner.top);
    expect(outer.bottom).toBeGreaterThan(inner.bottom);
  });

  it("give every street piece a pavement that covers both its ends, and they come last", () => {
    const pavements = areas.filter((a) => a.color === ground.sidewalk);
    expect(pavements).toHaveLength(layout.roads.length);
    expect(areas.slice(-pavements.length).every((a) => a.color === ground.sidewalk)).toBe(true);
    const nodes = new Map(layout.nodes.map((n) => [n.id, n]));
    layout.roads.forEach((road, i) => {
      const band = pavements[i]!.polygon;
      for (const id of [road.fromNodeId, road.toNodeId]) expect(inside(nodes.get(id)!, band), road.id).toBe(true);
    });
  });

  it("put every park lawn and car park on the land, inside the map", () => {
    const land = landEdge();
    for (const area of areas) {
      if (area.color !== ground.park && area.color !== ground.lot) continue;
      const middle = {
        x: area.polygon.reduce((sum, p) => sum + p.x, 0) / area.polygon.length,
        y: area.polygon.reduce((sum, p) => sum + p.y, 0) / area.polygon.length,
      };
      expect(inside(middle, land), area.id).toBe(true);
      expect(middle.x > 0 && middle.x < WORLD_WIDTH && middle.y > 0 && middle.y < WORLD_HEIGHT, area.id).toBe(true);
    }
  });
});

describe("the town's map file", () => {
  const file = readFileSync(fileURLToPath(new URL("../maps/city.map.json", import.meta.url)), "utf8");

  it("carries the ground as shapes and no background picture, and the kit reads it", () => {
    expect(file).toBe(cityMapText());
    const map = JSON.parse(file) as { groundAreas?: unknown[]; backgroundPicture?: unknown };
    expect(map.groundAreas).toHaveLength(areas.length);
    expect(map).not.toHaveProperty("backgroundPicture");
    expect("errors" in new Engine().loadMap(file)).toBe(false);
  });
});

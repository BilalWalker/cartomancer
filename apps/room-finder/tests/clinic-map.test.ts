import { describe, expect, it } from "vitest";
import { Engine, isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { EngineMap } from "@kit/index.js";
import {
  CORRIDOR_WIDTH,
  ENTRANCE_ID,
  FLOOR_PLAN_REF,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clinicLayout,
} from "../src/map/clinic-layout.js";
import { buildMap } from "../src/map/map-builder.js";
import { palette } from "../src/palette.js";

const KIT_COLOR_KEYS = Object.keys(palette.colors);

function load(): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(JSON.stringify(buildMap(clinicLayout, palette)));
  expect("errors" in result).toBe(false);
  const map = engine.getMap();
  if (map === undefined) throw new Error("map did not load");
  return map;
}

describe("clinic layout", () => {
  it("has one floor of about 800 by 600 world units", () => {
    expect(WORLD_WIDTH).toBe(800);
    expect(WORLD_HEIGHT).toBe(600);
    for (const node of clinicLayout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.x).toBeLessThanOrEqual(WORLD_WIDTH);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeLessThanOrEqual(WORLD_HEIGHT);
    }
  });

  it("has at least 16 Rooms in at least 4 categories and an entrance", () => {
    expect(clinicLayout.places.length).toBeGreaterThanOrEqual(16);
    expect(new Set(clinicLayout.places.map((p) => p.category)).size).toBeGreaterThanOrEqual(4);
    expect(clinicLayout.places.some((p) => p.id === ENTRANCE_ID)).toBe(true);
  });

  it("uses unique ids within each list", () => {
    for (const list of [
      clinicLayout.nodes,
      clinicLayout.roads,
      clinicLayout.places,
      clinicLayout.blockedAreas,
    ]) {
      const ids = list.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    const names = clinicLayout.places.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("has corridors only, all of width 6, joining existing nodes", () => {
    const nodeIds = new Set(clinicLayout.nodes.map((n) => n.id));
    expect(CORRIDOR_WIDTH).toBe(6);
    for (const road of clinicLayout.roads) {
      expect(road.kind).toBe("corridor");
      expect(road.width).toBe(6);
      expect(nodeIds.has(road.fromNodeId)).toBe(true);
      expect(nodeIds.has(road.toNodeId)).toBe(true);
    }
  });

  it("has at least one loop of corridors", () => {
    // A connected graph with more corridors than nodes minus one has a loop.
    expect(clinicLayout.roads.length).toBeGreaterThan(clinicLayout.nodes.length - 1);
  });

  it("puts every Room close to a corridor", () => {
    const map = load();
    for (const place of clinicLayout.places) {
      const snapped = snapToRoad(map, place);
      expect(isNoUsableRoad(snapped)).toBe(false);
      if (!isNoUsableRoad(snapped)) {
        expect(Math.hypot(snapped.x - place.x, snapped.y - place.y)).toBeLessThanOrEqual(45);
      }
    }
  });

  it("has one wall crossing exactly one corridor, and the other corridors stay joined", () => {
    expect(clinicLayout.blockedAreas.map((a) => a.kind)).toEqual(["wall"]);
    const map = load();
    expect(map.blockedRoads).toEqual([{ roadId: "c-e-se", blockedAreaId: "wall-east" }]);
    const adjacency = new Map<string, string[]>();
    for (const road of map.roads) {
      if (!map.usableRoadIds.has(road.id)) continue;
      adjacency.set(road.fromNodeId, [...(adjacency.get(road.fromNodeId) ?? []), road.toNodeId]);
      adjacency.set(road.toNodeId, [...(adjacency.get(road.toNodeId) ?? []), road.fromNodeId]);
    }
    const seen = new Set<string>(["door"]);
    const queue = ["door"];
    while (queue.length > 0) {
      for (const next of adjacency.get(queue.shift()!) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBe(map.nodes.length);
  });

  it("refers to a floor plan picture", () => {
    expect(clinicLayout.backgroundPicture?.ref).toBe(FLOOR_PLAN_REF);
  });
});

describe("buildMap", () => {
  it("writes only kit style keys from the palette and no page colours", () => {
    const map = buildMap(clinicLayout, palette);
    expect(Object.keys(map.style.colors).sort()).toEqual([...KIT_COLOR_KEYS].sort());
    expect(Object.keys(map.style.lineStyles).sort()).toEqual(Object.keys(palette.lineStyles).sort());
    expect(map.style.colors["road.corridor"]).toBe(palette.colors["road.corridor"]);
    expect(map.style.lineStyles["blockedRoad"]?.dash).toEqual(palette.lineStyles["blockedRoad"]?.dash);
    expect(JSON.stringify(map)).not.toContain(palette.page.button!);
  });

  it("gives the same map for the same inputs and shares nothing with them", () => {
    const first = buildMap(clinicLayout, palette);
    expect(buildMap(clinicLayout, palette)).toEqual(first);
    first.places[0]!.name = "changed";
    expect(clinicLayout.places[0]!.name).not.toBe("changed");
  });

  it("is accepted by loadMap with no notices beyond the wall", () => {
    const engine = new Engine();
    const result = engine.loadMap(JSON.stringify(buildMap(clinicLayout, palette)));
    expect("map" in result).toBe(true);
    if ("map" in result) {
      expect(result.map.nodes.length).toBe(clinicLayout.nodes.length);
      expect(result.map.roads.length).toBe(clinicLayout.roads.length);
      expect(result.map.places.length).toBe(clinicLayout.places.length);
      expect(result.notices.length).toBe(1);
    }
  });
});

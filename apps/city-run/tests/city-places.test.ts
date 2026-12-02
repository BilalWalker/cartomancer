import { describe, expect, it } from "vitest";
import { Engine, isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { MapFile } from "@kit/index.js";
import { partSegmentDistance, type BuildingPart } from "../src/building-generator.js";
import { DEPOT_ID, WORLD_HEIGHT, WORLD_WIDTH, layout } from "../src/city-layout.js";

function loadLayout(): Engine {
  const file: MapFile = {
    formatVersion: 1,
    nodes: layout.nodes,
    roads: layout.roads,
    places: layout.places,
    blockedAreas: layout.blockedAreas,
    props: layout.props,
    style: { colors: {}, lineStyles: {} },
  };
  const engine = new Engine();
  const result = engine.loadMap(JSON.stringify(file));
  expect("errors" in result).toBe(false);
  return engine;
}

describe("city places", () => {
  it("has at least 14 places with unique ids and four or more categories", () => {
    expect(layout.places.length).toBeGreaterThanOrEqual(14);
    expect(new Set(layout.places.map((p) => p.id)).size).toBe(layout.places.length);
    expect(new Set(layout.places.map((p) => p.category)).size).toBeGreaterThanOrEqual(4);
  });

  it("uses only the known categories and has a depot", () => {
    const allowed = new Set(["shop", "civic", "park", "food", "depot"]);
    for (const p of layout.places) expect(allowed.has(p.category)).toBe(true);
    const depot = layout.places.find((p) => p.id === DEPOT_ID);
    expect(depot?.category).toBe("depot");
  });

  it("keeps every place within 15 units of a usable road", () => {
    const map = loadLayout().getMap()!;
    for (const p of layout.places) {
      const snapped = snapToRoad(map, p);
      expect(isNoUsableRoad(snapped)).toBe(false);
      if (!isNoUsableRoad(snapped)) {
        expect(Math.hypot(snapped.x - p.x, snapped.y - p.y)).toBeLessThanOrEqual(15);
      }
    }
  });
});

describe("city areas and props", () => {
  it("has a water lake and a mountain ridge", () => {
    const kinds = layout.blockedAreas.map((a) => a.kind);
    expect(kinds).toContain("water");
    expect(kinds).toContain("mountain");
  });

  it("lets the lake cut at least one street while most roads stay usable", () => {
    const map = loadLayout().getMap()!;
    expect(map.usableRoadIds.size).toBeLessThan(layout.roads.length);
    expect(map.usableRoadIds.size).toBeGreaterThan(layout.roads.length * 0.8);
  });

  it("has a moderate number of props with block heights on buildings and houses", () => {
    expect(layout.props.length).toBeGreaterThanOrEqual(60);
    // Composite buildings are 2 to 4 parts each, so the count is higher than with one prop per block.
    expect(layout.props.length).toBeLessThanOrEqual(260);
    expect(new Set(layout.props.map((p) => p.id)).size).toBe(layout.props.length);
    const kinds = new Set(layout.props.map((p) => p.kind));
    for (const kind of kinds) expect(["building", "house", "tower", "tree"]).toContain(kind);
    expect(kinds.has("building")).toBe(true);
    expect(kinds.has("tree")).toBe(true);
    for (const p of layout.props) {
      expect(p.width).toBeGreaterThan(0);
      expect(p.height).toBeGreaterThan(0);
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(WORLD_WIDTH);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(WORLD_HEIGHT);
      if (p.kind === "building" || p.kind === "house" || p.kind === "tower") {
        expect(p.blockHeight).toBeGreaterThan(0);
      }
    }
  });

  it("keeps props off the roads", () => {
    const map = loadLayout().getMap()!;
    const nodes = new Map(map.nodes.map((n) => [n.id, n]));
    for (const p of layout.props) {
      if (p.kind === "tree") {
        // A tree is small and round: its centre stays clear of the nearest road centre.
        const snapped = snapToRoad(map, p);
        if (!isNoUsableRoad(snapped)) {
          const gap = Math.hypot(snapped.x - p.x, snapped.y - p.y);
          expect(gap).toBeGreaterThan(Math.max(p.width, p.height) / 2 + 5);
        }
        continue;
      }
      // A building part is a turned rectangle: its footprint, measured at its
      // own angle, stays at least 1 unit clear of every road's edge.
      const part = { ...p, blockHeight: p.blockHeight ?? 0 } as BuildingPart;
      // The smallest clearance over all roads, asserted once per part.
      let clearance = Infinity;
      for (const road of map.roads) {
        const gap = partSegmentDistance(part, nodes.get(road.fromNodeId)!, nodes.get(road.toNodeId)!);
        clearance = Math.min(clearance, gap - road.width / 2);
      }
      expect(clearance).toBeGreaterThanOrEqual(1);
    }
  });
});

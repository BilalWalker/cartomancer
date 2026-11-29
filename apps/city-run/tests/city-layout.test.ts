import { describe, expect, it } from "vitest";
import {
  FOOTPATH_WIDTH,
  GRID_COLUMNS,
  GRID_ROWS,
  MAIN_WIDTH,
  SIDE_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  layout,
} from "../src/city-layout.js";

describe("city layout", () => {
  it("has unique node ids and unique road ids", () => {
    expect(new Set(layout.nodes.map((n) => n.id)).size).toBe(layout.nodes.length);
    expect(new Set(layout.roads.map((r) => r.id)).size).toBe(layout.roads.length);
  });

  it("joins existing, different nodes with every road", () => {
    const ids = new Set(layout.nodes.map((n) => n.id));
    for (const road of layout.roads) {
      expect(ids.has(road.fromNodeId)).toBe(true);
      expect(ids.has(road.toNodeId)).toBe(true);
      expect(road.fromNodeId).not.toBe(road.toNodeId);
    }
  });

  it("has the designed node count and size", () => {
    expect(layout.nodes.length).toBe(GRID_COLUMNS * GRID_ROWS);
    expect(WORLD_WIDTH).toBe(1200);
    expect(WORLD_HEIGHT).toBe(900);
    for (const n of layout.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(WORLD_WIDTH);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(WORLD_HEIGHT);
    }
  });

  it("has at least 60 roads of kinds main, side and footpath", () => {
    expect(layout.roads.length).toBeGreaterThanOrEqual(60);
    const kinds = new Set(layout.roads.map((r) => r.kind));
    expect(kinds).toEqual(new Set(["main", "side", "footpath"]));
    expect(layout.roads.filter((r) => r.kind === "footpath").length).toBeGreaterThanOrEqual(2);
  });

  it("makes the whole ring road main", () => {
    const ring = layout.roads.filter((r) => {
      const a = layout.nodes.find((n) => n.id === r.fromNodeId)!;
      const b = layout.nodes.find((n) => n.id === r.toNodeId)!;
      const onEdgeX = (a.x === 0 && b.x === 0) || (a.x === WORLD_WIDTH && b.x === WORLD_WIDTH);
      const onEdgeY = (a.y === 50 && b.y === 50) || (a.y === 850 && b.y === 850);
      return onEdgeX || onEdgeY;
    });
    expect(ring.length).toBe(2 * (GRID_COLUMNS - 1) + 2 * (GRID_ROWS - 1));
    expect(ring.every((r) => r.kind === "main")).toBe(true);
  });

  it("uses the designed widths", () => {
    const widths = { main: MAIN_WIDTH, side: SIDE_WIDTH, footpath: FOOTPATH_WIDTH } as Record<string, number>;
    expect(MAIN_WIDTH).toBe(10);
    expect(SIDE_WIDTH).toBe(7);
    for (const r of layout.roads) expect(r.width).toBe(widths[r.kind]);
  });

  it("has one-way roads, going east on one street and west on another", () => {
    const oneWay = layout.roads.filter((r) => r.oneWay === true);
    expect(oneWay.length).toBeGreaterThanOrEqual(2);
    const x = (id: string) => layout.nodes.find((n) => n.id === id)!.x;
    const eastbound = oneWay.filter((r) => x(r.toNodeId) > x(r.fromNodeId));
    const westbound = oneWay.filter((r) => x(r.toNodeId) < x(r.fromNodeId));
    expect(eastbound.length).toBeGreaterThan(0);
    expect(westbound.length).toBeGreaterThan(0);
  });

  it("starts with no places, areas or props", () => {
    expect(layout.places).toEqual([]);
    expect(layout.blockedAreas).toEqual([]);
    expect(layout.props).toEqual([]);
  });
});

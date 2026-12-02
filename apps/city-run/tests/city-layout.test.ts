import { describe, expect, it } from "vitest";
import {
  bend,
  FOOTPATH_WIDTH,
  GRID_COLUMNS,
  GRID_ROWS,
  MAIN_WIDTH,
  PIECES_PER_STREET,
  SHIFT_X,
  SHIFT_Y,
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

  const STREETS = GRID_ROWS * (GRID_COLUMNS - 1) + (GRID_ROWS - 1) * GRID_COLUMNS;
  const isCrossing = (id: string) => /^n-\d+-\d+$/.test(id);

  it("has the designed node count and size", () => {
    // One node per crossing, plus the inner points of every street.
    expect(layout.nodes.filter((n) => isCrossing(n.id)).length).toBe(GRID_COLUMNS * GRID_ROWS);
    expect(layout.nodes.length).toBe(GRID_COLUMNS * GRID_ROWS + STREETS * (PIECES_PER_STREET - 1));
    expect(layout.roads.length).toBe(STREETS * PIECES_PER_STREET);
    // The grid plan (1200 by 900) with room for the beach and the sea on every side.
    expect(WORLD_WIDTH).toBe(1600);
    expect(WORLD_HEIGHT).toBe(1200);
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
    // The ring is every street piece whose two ends lie on the same outer row
    // or column of crossings. A piece's ends are crossings or inner points
    // named "from~to~k" after the street's two crossings.
    const crossingsOf = (id: string): string[] => (isCrossing(id) ? [id] : id.split("~").slice(0, 2));
    const outer = (crossing: string): { col: number; row: number } => {
      const [, col, row] = /^n-(\d+)-(\d+)$/.exec(crossing)!;
      return { col: Number(col), row: Number(row) };
    };
    const ring = layout.roads.filter((r) => {
      const ends = [...crossingsOf(r.fromNodeId), ...crossingsOf(r.toNodeId)].map(outer);
      const sameCol = ends.every((e) => e.col === 0) || ends.every((e) => e.col === GRID_COLUMNS - 1);
      const sameRow = ends.every((e) => e.row === 0) || ends.every((e) => e.row === GRID_ROWS - 1);
      return sameCol || sameRow;
    });
    expect(ring.length).toBe((2 * (GRID_COLUMNS - 1) + 2 * (GRID_ROWS - 1)) * PIECES_PER_STREET);
    expect(ring.every((r) => r.kind === "main")).toBe(true);
  });

  it("bends the streets gently: no two pieces in a row differ by 20 degrees or more", () => {
    // Guidance reads a change under 30 degrees as straight on; the bend must stay well below it.
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const heading = (from: string, to: string) => {
      const a = byId.get(from)!;
      const b = byId.get(to)!;
      return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    };
    let checked = 0;
    let bent = 0;
    for (const n of layout.nodes) {
      if (isCrossing(n.id)) continue;
      const touching = layout.roads.filter((r) => r.fromNodeId === n.id || r.toNodeId === n.id);
      expect(touching.length).toBe(2);
      const [p, q] = touching as [typeof touching[number], typeof touching[number]];
      const before = p.toNodeId === n.id ? p.fromNodeId : p.toNodeId;
      const after = q.toNodeId === n.id ? q.fromNodeId : q.toNodeId;
      let change = Math.abs(heading(before, n.id) - heading(n.id, after));
      if (change > 180) change = 360 - change;
      expect(change).toBeLessThan(20);
      if (change > 0.5) bent += 1;
      checked += 1;
    }
    expect(checked).toBe(STREETS * (PIECES_PER_STREET - 1));
    // The streets really curve: most inner points turn a little.
    expect(bent).toBeGreaterThan(checked / 2);
  });

  it("moves every crossing from its grid place by the bend, by less than 45 units", () => {
    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLUMNS; col += 1) {
        const n = layout.nodes.find((m) => m.id === `n-${col}-${row}`)!;
        const plan = { x: col * 100, y: 50 + row * 100 };
        expect({ x: n.x, y: n.y }).toEqual(bend(plan.x, plan.y));
        expect(Math.hypot(n.x - SHIFT_X - plan.x, n.y - SHIFT_Y - plan.y)).toBeLessThan(45);
      }
    }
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
});

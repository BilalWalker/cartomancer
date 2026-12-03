import { describe, expect, it } from "vitest";

import { curvedSnaps } from "../src/model/curve-road.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { ToolState } from "../src/model/tool-machine.js";
import type { Document, Pt, SnapResult } from "../src/model/types.js";
import { emptyDocument } from "./generators.js";

const free = (x: number, y: number): SnapResult => ({ kind: "free", point: { x, y } });

function turnAt(a: Pt, b: Pt, c: Pt): number {
  let d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return (Math.abs(d) * 180) / Math.PI;
}

describe("curvedSnaps", () => {
  it("leaves one or two points as they are: a straight road", () => {
    const two = [free(0, 0), free(100, 0)];
    expect(curvedSnaps(two)).toEqual(two);
    expect(curvedSnaps([free(5, 5)])).toEqual([free(5, 5)]);
  });

  it("keeps every clicked point, in order, with what it snapped to", () => {
    const clicked: SnapResult[] = [
      { kind: "node", point: { x: 100, y: 300 }, nodeId: "n1" },
      free(220, 180),
      { kind: "road", point: { x: 380, y: 200 }, roadId: "r9" },
      free(500, 320),
    ];
    const curved = curvedSnaps(clicked);
    const kept = clicked.map((c) => curved.indexOf(c));
    expect(kept.every((i) => i >= 0)).toBe(true);
    expect(kept).toEqual([...kept].sort((a, b) => a - b));
    expect(curved[0]).toBe(clicked[0]);
    expect(curved[curved.length - 1]).toBe(clicked[3]);
    expect(curved.filter((s) => !clicked.includes(s)).every((s) => s.kind === "free")).toBe(true);
  });

  it("puts short pieces between the clicked points, none turning sharply", () => {
    const curved = curvedSnaps([free(100, 300), free(220, 160), free(400, 190), free(520, 340)]);
    expect(curved.length).toBeGreaterThan(12);
    const points = curved.map((s) => s.point);
    for (let i = 1; i < points.length; i += 1) {
      const length = Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
      expect(length).toBeGreaterThanOrEqual(3.9);
      expect(length).toBeLessThanOrEqual(32);
    }
    for (let i = 2; i < points.length; i += 1) expect(turnAt(points[i - 2]!, points[i - 1]!, points[i]!)).toBeLessThan(30);
  });

  it("is the same for the same points", () => {
    const clicked = [free(0, 0), free(90, 60), free(200, 20)];
    expect(curvedSnaps(clicked)).toEqual(curvedSnaps(clicked));
  });
});

describe("the Road tool with the curved choice", () => {
  function drawRoad(curved: boolean): { state: ToolState; doc: Document } {
    let state = createToolState({ ...emptyDocument(), size: { width: 800, height: 600 } });
    state = step(state, { type: "choose", choice: { tool: "road" } }).state;
    state = step(state, { type: "choose", choice: { roadCurved: curved } }).state;
    for (const point of [{ x: 100, y: 300 }, { x: 250, y: 150 }, { x: 450, y: 200 }]) {
      state = step(state, { type: "pointerDown", point }).state;
      state = step(state, { type: "pointerUp", point }).state;
    }
    const done = step(state, { type: "doubleClick", point: { x: 600, y: 350 } });
    const commit = done.commands.find((c) => c.type === "commit");
    if (commit === undefined || commit.type !== "commit") throw new Error("no road was made");
    return { state: done.state, doc: commit.doc };
  }

  it("is off at the start, and a road is then straight between its points", () => {
    expect(createToolState(emptyDocument()).roadCurved).toBe(false);
    const { doc } = drawRoad(false);
    expect(doc.roads.length).toBeLessThanOrEqual(4);
  });

  it("when on, makes one History step with a road of many short pieces through the points", () => {
    const straight = drawRoad(false).doc;
    const { doc, state } = drawRoad(true);
    expect(doc.roads.length).toBeGreaterThan(straight.roads.length * 3);
    expect(state.roadCurved).toBe(true);
    expect(state.drawing).toEqual([]);
    // The clicked points are nodes of the road.
    for (const clicked of [{ x: 100, y: 300 }, { x: 250, y: 150 }, { x: 450, y: 200 }]) {
      expect(doc.nodes.some((n) => Math.hypot(n.x - clicked.x, n.y - clicked.y) < 1e-6)).toBe(true);
    }
    // Every piece joins the next: the road is one line.
    const degree = new Map<string, number>();
    for (const road of doc.roads) for (const id of [road.fromNodeId, road.toNodeId]) degree.set(id, (degree.get(id) ?? 0) + 1);
    expect([...degree.values()].filter((d) => d === 1)).toHaveLength(2);
    expect([...degree.values()].every((d) => d <= 2)).toBe(true);
  });
});

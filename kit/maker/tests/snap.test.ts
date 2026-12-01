import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { distance, EPS, onSegment, projectToSegment } from "../src/model/geometry";
import { snapPoint } from "../src/model/snap";
import type { Document, SnapOptions } from "../src/model/types";
import { emptyDocument, gridSteps, pointerFor, SIZE, smallDocument } from "./generators";

function line(): Document {
  const doc = emptyDocument();
  doc.nodes = [
    { id: "n1", x: 100, y: 100 },
    { id: "n2", x: 300, y: 100 },
  ];
  doc.roads = [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" }];
  return doc;
}

const opt = (radiusWorld: number, gridStep: number | null = null, size = SIZE): SnapOptions => ({
  radiusWorld,
  gridStep,
  size,
});

describe("snapPoint", () => {
  it("a node beats a road", () => {
    const r = snapPoint(line(), { x: 102, y: 101 }, opt(12, 10));
    expect(r).toEqual({ kind: "node", point: { x: 100, y: 100 }, nodeId: "n1" });
  });

  it("a road beats the grid", () => {
    const r = snapPoint(line(), { x: 203, y: 105 }, opt(12, 10));
    expect(r.kind).toBe("road");
    expect(r.roadId).toBe("r1");
    expect(r.point).toEqual({ x: 203, y: 100 });
  });

  it("the grid beats a free point", () => {
    expect(snapPoint(line(), { x: 213, y: 190 }, opt(12, 50)).point).toEqual({ x: 200, y: 200 });
    expect(snapPoint(line(), { x: 213, y: 190 }, opt(12, null))).toEqual({ kind: "free", point: { x: 213, y: 190 } });
  });

  it("breaks a tie between nodes by the lowest id", () => {
    const doc = emptyDocument();
    doc.nodes = [
      { id: "n2", x: 110, y: 100 },
      { id: "n1", x: 90, y: 100 },
    ];
    expect(snapPoint(doc, { x: 100, y: 100 }, opt(20)).nodeId).toBe("n1");
  });

  it("breaks a tie between roads by the lowest id", () => {
    const doc = line();
    doc.roads = [
      { id: "r2", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" },
      { id: "r1", fromNodeId: "n2", toNodeId: "n1", width: 8, kind: "side" },
    ];
    const r = snapPoint(doc, { x: 200, y: 105 }, opt(12));
    expect(r.kind).toBe("road");
    expect(r.roadId).toBe("r1");
  });

  it("clamps pointers outside the work area", () => {
    expect(snapPoint(emptyDocument(), { x: -50, y: 700 }, opt(12)).point).toEqual({ x: 0, y: 600 });
    const size = { width: 807, height: 600 };
    expect(snapPoint(emptyDocument(size), { x: 807, y: 10 }, opt(12, 10, size)).point).toEqual({ x: 800, y: 10 });
  });

  it("a road point within EPS of a road end gives the Node", () => {
    // Projection is (100.005, 100): 0.005 from n1. The node is 5.0000012 away, just outside radius 5.
    const r = snapPoint(line(), { x: 100.005, y: 105 }, opt(5));
    expect(r).toEqual({ kind: "node", point: { x: 100, y: 100 }, nodeId: "n1" });
  });
});

describe("Property 4: Snap priority and range", () => {
  /** **Validates: Requirements 4.1, 4.2, 4.3, 2.6** */
  it("follows node, road, grid, free order and stays inside the area", () => {
    fc.assert(
      fc.property(
        smallDocument.chain((doc) =>
          fc.tuple(fc.constant(doc), pointerFor(doc), fc.integer({ min: 1, max: 40 }), gridSteps),
        ),
        ([doc, pointer, radius, step]) => {
          const res = snapPoint(doc, pointer, opt(radius, step));
          const p = {
            x: Math.min(SIZE.width, Math.max(0, pointer.x)),
            y: Math.min(SIZE.height, Math.max(0, pointer.y)),
          };
          const byId = new Map(doc.nodes.map((n) => [n.id, n]));
          const near = doc.nodes.filter((n) => distance(p, n) <= radius);
          const nearRoads = doc.roads.filter((r) => {
            const a = byId.get(r.fromNodeId)!;
            const b = byId.get(r.toNodeId)!;
            return projectToSegment(p, a, b).distance <= radius;
          });

          expect(res.point.x).toBeGreaterThanOrEqual(0);
          expect(res.point.x).toBeLessThanOrEqual(SIZE.width);
          expect(res.point.y).toBeGreaterThanOrEqual(0);
          expect(res.point.y).toBeLessThanOrEqual(SIZE.height);

          if (res.kind === "node") {
            const node = byId.get(res.nodeId!)!;
            expect(res.point).toEqual({ x: node.x, y: node.y });
            if (near.length > 0) {
              const dmin = Math.min(...near.map((n) => distance(p, n)));
              const lowest = near
                .filter((n) => distance(p, n) === dmin)
                .map((n) => n.id)
                .sort()[0];
              expect(res.nodeId).toBe(lowest);
            } else {
              // Only the road rule can give a Node here: an end within EPS of the road point.
              expect(distance(p, node)).toBeLessThanOrEqual(radius + EPS);
              expect(nearRoads.length).toBeGreaterThan(0);
            }
          } else {
            expect(near).toHaveLength(0);
          }

          if (res.kind === "road") {
            const road = doc.roads.find((r) => r.id === res.roadId)!;
            expect(onSegment(res.point, byId.get(road.fromNodeId)!, byId.get(road.toNodeId)!)).toBe(true);
            expect(distance(p, res.point)).toBeLessThanOrEqual(radius);
          }
          if (res.kind === "grid" || res.kind === "free") {
            expect(nearRoads).toHaveLength(0);
          }
          if (res.kind === "grid") {
            expect(step).not.toBeNull();
            expect(Math.abs(res.point.x / step! - Math.round(res.point.x / step!))).toBeLessThan(1e-9);
            expect(Math.abs(res.point.y / step! - Math.round(res.point.y / step!))).toBeLessThan(1e-9);
          }
          if (res.kind === "free") {
            expect(step).toBeNull();
            expect(res.point).toEqual(p);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

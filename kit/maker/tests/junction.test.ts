import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { defaultRoadWidth, DEFAULT_ROAD_WIDTH } from "../src/model/edit";
import { distance, EPS, onSegment, segmentCrossing } from "../src/model/geometry";
import { addRoadPath, joinCrossings, splitRoadAt } from "../src/model/junction";
import type { Document, EditNote, Pt, SnapResult } from "../src/model/types";
import { emptyDocument, smallDocument } from "./generators";

const free = (x: number, y: number): SnapResult => ({ kind: "free", point: { x, y } });

function draw(doc: Document, pts: [number, number][], kind: "main" | "side" | "footpath" | "corridor" = "side") {
  const r = addRoadPath(
    doc,
    pts.map(([x, y]) => free(x, y)),
    { kind },
  );
  if ("error" in r) throw new Error(r.error);
  return r;
}

describe("road widths", () => {
  it("defaults by kind", () => {
    expect(DEFAULT_ROAD_WIDTH).toEqual({ main: 12, side: 8, footpath: 3, corridor: 6 });
    expect(defaultRoadWidth("corridor")).toBe(6);
  });

  it("a new road gets the default width of its kind, or the given width", () => {
    expect(draw(emptyDocument(), [[0, 0], [100, 0]], "main").doc.roads[0]!.width).toBe(12);
    const r = addRoadPath(emptyDocument(), [free(0, 0), free(100, 0)], { kind: "main", width: 20 });
    expect("error" in r ? 0 : r.doc.roads[0]!.width).toBe(20);
  });

  it("a width of 0 or less is an error", () => {
    expect(addRoadPath(emptyDocument(), [free(0, 0), free(100, 0)], { kind: "side", width: 0 })).toEqual({
      error: "bad-number",
    });
  });
});

describe("addRoadPath", () => {
  it("a road ending on a road gives a T junction", () => {
    const a = draw(emptyDocument(), [[0, 100], [200, 100]]).doc;
    const roadSnap: SnapResult = { kind: "road", point: { x: 100, y: 100 }, roadId: "r1" };
    const r = addRoadPath(a, [free(100, 0), roadSnap], { kind: "side" });
    if ("error" in r) throw new Error(r.error);
    expect(r.doc.nodes).toHaveLength(4);
    expect(r.doc.roads).toHaveLength(3);
    const mid = r.doc.nodes.find((n) => n.x === 100 && n.y === 100)!;
    const touching = r.doc.roads.filter((x) => x.fromNodeId === mid.id || x.toNodeId === mid.id);
    expect(touching).toHaveLength(3);
  });

  it("two crossing roads give four roads and one new node", () => {
    const a = draw(emptyDocument(), [[0, 100], [200, 100]]).doc;
    const b = draw(a, [[100, 0], [100, 200]]).doc;
    expect(b.roads).toHaveLength(4);
    expect(b.nodes).toHaveLength(5);
    expect(b.nodes.filter((n) => n.x === 100 && n.y === 100)).toHaveLength(1);
  });

  it("an overlap gives a note and no second road", () => {
    const a = draw(emptyDocument(), [[0, 0], [100, 0]]).doc;
    const r = draw(a, [[0, 0], [100, 0]]);
    expect(r.doc.roads).toHaveLength(1);
    expect(r.notes.map((n) => n.code)).toEqual(["overlap"]);
  });

  it("a partly overlapping road adds only the new part", () => {
    const a = draw(emptyDocument(), [[0, 0], [100, 0]]).doc;
    const r = draw(a, [[50, 0], [200, 0]]);
    expect(r.notes.map((n) => n.code)).toContain("overlap");
    expect(r.doc.roads).toHaveLength(3);
  });

  it("a doubled point is ignored with a note", () => {
    const r = draw(emptyDocument(), [[0, 0], [0, 0], [100, 0]]);
    expect(r.doc.roads).toHaveLength(1);
    expect(r.doc.nodes).toHaveLength(2);
    expect(r.notes.map((n: EditNote) => n.code)).toEqual(["doubled-point"]);
  });

  it("a path of one point changes nothing", () => {
    const doc = emptyDocument();
    expect(draw(doc, [[5, 5]]).doc).toBe(doc);
  });
});

describe("splitRoadAt", () => {
  it("a one-way road keeps its direction in both halves", () => {
    const doc = draw(emptyDocument(), [[0, 0], [200, 0]], "main").doc;
    const oneWay: Document = { ...doc, roads: doc.roads.map((r) => ({ ...r, oneWay: true })) };
    const { doc: out, nodeId } = splitRoadAt(oneWay, "r1", { x: 80, y: 0 });
    expect(out.roads).toHaveLength(2);
    const [first, second] = out.roads;
    expect(first).toMatchObject({ id: "r1", fromNodeId: "n1", toNodeId: nodeId, oneWay: true, kind: "main", width: 12 });
    expect(second).toMatchObject({ fromNodeId: nodeId, toNodeId: "n2", oneWay: true, kind: "main", width: 12 });
  });

  it("a point at a road end gives that node and no split", () => {
    const doc = draw(emptyDocument(), [[0, 0], [200, 0]]).doc;
    const r = splitRoadAt(doc, "r1", { x: 0.003, y: 0 });
    expect(r.nodeId).toBe("n1");
    expect(r.doc).toBe(doc);
  });
});

describe("joinCrossings", () => {
  it("joins a crossing that exists in the document", () => {
    const doc = emptyDocument();
    doc.nodes = [
      { id: "n1", x: 0, y: 0 },
      { id: "n2", x: 100, y: 100 },
      { id: "n3", x: 0, y: 100 },
      { id: "n4", x: 100, y: 0 },
    ];
    doc.roads = [
      { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" },
      { id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 8, kind: "side" },
    ];
    doc.counters = { ...doc.counters, node: 5, road: 3 };
    const out = joinCrossings(doc);
    expect(out.roads).toHaveLength(4);
    expect(out.nodes).toHaveLength(5);
  });
});

// --- properties -----------------------------------------------------------

const KINDS = ["main", "side", "footpath", "corridor"] as const;

/** Paths on a coarse grid so crossings, touches and overlaps are common. */
const pathArb = fc.record({
  kind: fc.constantFrom(...KINDS),
  points: fc.array(
    fc.record({ x: fc.integer({ min: 0, max: 6 }).map((v) => v * 50), y: fc.integer({ min: 0, max: 6 }).map((v) => v * 50) }),
    { minLength: 2, maxLength: 4 },
  ),
});

function roadPoints(doc: Document, roadId: string): [Pt, Pt] {
  const r = doc.roads.find((x) => x.id === roadId)!;
  const a = doc.nodes.find((n) => n.id === r.fromNodeId)!;
  const b = doc.nodes.find((n) => n.id === r.toNodeId)!;
  return [a, b];
}

/** Returns a description of the first break of the junction invariant, or null. */
function junctionBreak(doc: Document, checkPairs: boolean): string | null {
  const ids = new Set(doc.nodes.map((n) => n.id));
  const seen = new Set<string>();
  for (const r of doc.roads) {
    if (!ids.has(r.fromNodeId) || !ids.has(r.toNodeId)) return `road ${r.id} has a missing node`;
    if (r.fromNodeId === r.toNodeId) return `road ${r.id} starts and ends at one node`;
    if (checkPairs) {
      const key = [r.fromNodeId, r.toNodeId].sort().join("|");
      if (seen.has(key)) return `two roads join ${key}`;
      seen.add(key);
    }
  }
  for (let i = 0; i < doc.roads.length; i++) {
    const [a, b] = roadPoints(doc, doc.roads[i]!.id);
    for (const n of doc.nodes) {
      const r = doc.roads[i]!;
      if (n.id === r.fromNodeId || n.id === r.toNodeId) continue;
      if (onSegment(n, a, b)) return `node ${n.id} lies inside road ${r.id}`;
    }
    for (let j = i + 1; j < doc.roads.length; j++) {
      const [c, d] = roadPoints(doc, doc.roads[j]!.id);
      // A real crossing point lies on both segments (nearly parallel pairs give far-off points).
      const p = segmentCrossing(a, b, c, d);
      if (p && onSegment(p, a, b) && onSegment(p, c, d)) {
        return `roads ${doc.roads[i]!.id} and ${doc.roads[j]!.id} cross`;
      }
    }
  }
  return null;
}

describe("Property 5: Junction invariant after drawing", () => {
  /** **Validates: Requirements 3.2, 3.4, 4.4, 4.5, 4.6** */
  it("after any sequence of drawn roads, no crossings, no node inside a road, no doubled pair", () => {
    fc.assert(
      fc.property(fc.array(pathArb, { minLength: 1, maxLength: 4 }), (paths) => {
        let doc = emptyDocument();
        for (const p of paths) {
          const r = addRoadPath(
            doc,
            p.points.map((pt) => ({ kind: "free" as const, point: pt })),
            { kind: p.kind },
          );
          if ("error" in r) return false;
          doc = r.doc;
        }
        return junctionBreak(doc, true) === null;
      }),
      { numRuns: 200 },
    );
  });

  it("joinCrossings leaves no two roads crossing", () => {
    fc.assert(
      fc.property(smallDocument, (doc) => {
        const found = junctionBreak(joinCrossings(doc), false);
        return found === null || !/cross/.test(found);
      }),
      { numRuns: 100 },
    );
  });
});

describe("Property 6: Splitting keeps geometry and attributes", () => {
  /** **Validates: Requirements 3.5, 3.7** */
  it("the two halves cover the old road with the same attributes", () => {
    const arb = fc.tuple(smallDocument, fc.nat(), fc.double({ min: 0.05, max: 0.95, noNaN: true }), fc.boolean());
    fc.assert(
      fc.property(arb, ([doc0, pick, t, oneWay]) => {
        fc.pre(doc0.roads.length > 0);
        const index = pick % doc0.roads.length;
        const doc: Document = {
          ...doc0,
          roads: doc0.roads.map((r, i) => (i === index ? { ...r, kind: "main", width: 11, ...(oneWay ? { oneWay: true } : {}) } : r)),
        };
        const old = doc.roads[index]!;
        const [a, b] = roadPoints(doc, old.id);
        fc.pre(distance(a, b) > 4 * EPS);
        const point = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
        fc.pre(distance(point, a) > 2 * EPS && distance(point, b) > 2 * EPS);

        const { doc: out, nodeId } = splitRoadAt(doc, old.id, point);
        const first = out.roads.find((r) => r.id === old.id)!;
        const added = out.roads.filter((r) => !doc.roads.some((o) => o.id === r.id));
        if (added.length !== 1) return false;
        const second = added[0]!;
        const node = out.nodes.find((n) => n.id === nodeId)!;
        const same = (r: typeof old) => r.kind === old.kind && r.width === old.width && r.oneWay === old.oneWay;
        return (
          out.roads.length === doc.roads.length + 1 &&
          out.nodes.length === doc.nodes.length + 1 &&
          first.fromNodeId === old.fromNodeId &&
          first.toNodeId === nodeId &&
          second.fromNodeId === nodeId &&
          second.toNodeId === old.toNodeId &&
          same(first) &&
          same(second) &&
          onSegment(node, a, b) &&
          new Set(out.roads.map((r) => r.id)).size === out.roads.length &&
          out.roads.filter((r) => r.id !== old.id && r.id !== second.id).every((r) => doc.roads.includes(r))
        );
      }),
      { numRuns: 200 },
    );
  });
});

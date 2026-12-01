import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addNode, addRoad, deleteItem, moveNode, reverseRoad, setRoad } from "../src/model/edit";
import { addRoadPath } from "../src/model/junction";
import type { Document, SnapResult } from "../src/model/types";
import { emptyDocument, oddIdDocument, smallDocument } from "./generators";

function twoRoads(): Document {
  let doc = emptyDocument();
  const a = addNode(doc, { x: 0, y: 0 });
  const b = addNode(a.doc, { x: 100, y: 0 });
  const c = addNode(b.doc, { x: 100, y: 100 });
  const r1 = addRoad(c.doc, a.node.id, b.node.id, "side");
  const r2 = addRoad(r1.doc, b.node.id, c.node.id, "main", 12, true);
  doc = r2.doc;
  return doc;
}

function ok(r: { doc: Document } | { doc: Document; error: string }): Document {
  if ("error" in r) throw new Error(r.error);
  return r.doc;
}

describe("moveNode", () => {
  it("keeps ids and attachments and changes only the coordinates", () => {
    const doc = twoRoads();
    const moved = ok(moveNode(doc, "n2", { x: 50, y: 60 }));
    expect(moved.nodes.map((n) => n.id)).toEqual(["n1", "n2", "n3"]);
    expect(moved.nodes[1]).toEqual({ id: "n2", x: 50, y: 60 });
    expect(moved.roads).toEqual(doc.roads);
    expect(doc.nodes[1]).toEqual({ id: "n2", x: 100, y: 0 });
  });

  it("a number that is not finite gives an error and the same Document", () => {
    const doc = twoRoads();
    const r = moveNode(doc, "n1", { x: Number.NaN, y: 1 });
    expect(r).toEqual({ doc, error: "bad-number" });
    expect(r.doc).toBe(doc);
  });
});

describe("deleteItem", () => {
  it("deleting a Road keeps its Nodes", () => {
    const doc = twoRoads();
    const r = deleteItem(doc, { type: "road", id: "r1" }).doc;
    expect(r.roads.map((x) => x.id)).toEqual(["r2"]);
    expect(r.nodes).toHaveLength(3);
  });

  it("deleting a Node deletes its Roads, and a Node left alone is a loose end", () => {
    const doc = twoRoads();
    const r = deleteItem(doc, { type: "node", id: "n2" }).doc;
    expect(r.roads).toHaveLength(0);
    expect(r.nodes.map((n) => n.id)).toEqual(["n1", "n3"]);
    const used = new Set(r.roads.flatMap((x) => [x.fromNodeId, x.toNodeId]));
    expect(r.nodes.filter((n) => !used.has(n.id))).toHaveLength(2);
  });

  it("deletes a Place, and an unknown id changes nothing", () => {
    const doc = { ...twoRoads(), places: [{ id: "p1", name: "A", category: "c", x: 1, y: 1 }] };
    expect(deleteItem(doc, { type: "place", id: "p1" }).doc.places).toHaveLength(0);
    expect(deleteItem(doc, { type: "road", id: "zz" }).doc.roads).toEqual(doc.roads);
  });
});

describe("setRoad and reverseRoad", () => {
  it("sets kind, width and one-way", () => {
    const doc = twoRoads();
    const r = ok(setRoad(doc, "r1", { kind: "footpath", width: 3, oneWay: true }));
    expect(r.roads[0]).toMatchObject({ id: "r1", kind: "footpath", width: 3, oneWay: true });
    const back = ok(setRoad(r, "r1", { oneWay: false }));
    expect("oneWay" in back.roads[0]!).toBe(false);
  });

  it("a width of 0, a negative width or NaN gives an error and the same Document", () => {
    const doc = twoRoads();
    for (const width of [0, -4, Number.NaN, Infinity]) {
      const r = setRoad(doc, "r1", { width });
      expect(r).toEqual({ doc, error: "bad-number" });
      expect(r.doc).toBe(doc);
    }
  });

  it("reverse swaps the ends and keeps everything else", () => {
    const doc = twoRoads();
    const r = reverseRoad(doc, "r2").doc.roads[1]!;
    expect(r).toMatchObject({ id: "r2", fromNodeId: "n3", toNodeId: "n2", oneWay: true, width: 12 });
  });
});

function uniqueIds(doc: Document): boolean {
  return [doc.nodes, doc.roads, doc.places, doc.blockedAreas, doc.props].every(
    (list) => new Set(list.map((x) => x.id)).size === list.length,
  );
}

describe("Property 7: Deleting leaves nothing dangling", () => {
  /** **Validates: Requirements 5.4, 5.5** */
  it("no Road refers to a missing Node, ids stay unique, a Node takes exactly its Roads", () => {
    fc.assert(
      fc.property(smallDocument, fc.nat(), fc.constantFrom<"node" | "road">("node", "road"), (doc, pick, type) => {
        const list = type === "node" ? doc.nodes : doc.roads;
        if (list.length === 0) return true;
        const id = list[pick % list.length]!.id;
        const out = deleteItem(doc, { type, id }).doc;
        const nodeIds = new Set(out.nodes.map((n) => n.id));
        const noDangling = out.roads.every((r) => nodeIds.has(r.fromNodeId) && nodeIds.has(r.toNodeId));
        const expectedRoads =
          type === "node"
            ? doc.roads.filter((r) => r.fromNodeId !== id && r.toNodeId !== id)
            : doc.roads.filter((r) => r.id !== id);
        return noDangling && uniqueIds(out) && JSON.stringify(out.roads) === JSON.stringify(expectedRoads);
      }),
      { numRuns: 150 },
    );
  });
});

describe("Property 8: Moving keeps the structure", () => {
  /** **Validates: Requirements 5.3** */
  it("only the coordinates of the moved Node change", () => {
    fc.assert(
      fc.property(
        smallDocument,
        fc.nat(),
        fc.record({ x: fc.integer({ min: 0, max: 800 }), y: fc.integer({ min: 0, max: 600 }) }),
        (doc, pick, to) => {
          if (doc.nodes.length === 0) return true;
          const id = doc.nodes[pick % doc.nodes.length]!.id;
          const out = moveNode(doc, id, to);
          if ("error" in out) return false;
          const d = out.doc;
          return (
            d.roads === doc.roads &&
            d.nodes.length === doc.nodes.length &&
            d.nodes.every((n, i) => {
              const old = doc.nodes[i]!;
              return n.id === old.id && (n.id === id ? n.x === to.x && n.y === to.y : n === old);
            })
          );
        },
      ),
      { numRuns: 150 },
    );
  });
});

describe("Property 10: Ids stay unique (commands)", () => {
  /** **Validates: Requirements 4.8** */
  const step = fc.record({
    op: fc.constantFrom("addNode", "addRoad", "path", "move", "delNode", "delRoad", "setRoad", "reverse"),
    a: fc.nat(),
    b: fc.nat(),
    x: fc.integer({ min: 0, max: 800 }),
    y: fc.integer({ min: 0, max: 600 }),
  });

  it("any command sequence on any imported Document keeps ids unique in each list", () => {
    fc.assert(
      fc.property(fc.oneof(smallDocument, oddIdDocument), fc.array(step, { maxLength: 12 }), (start, steps) => {
        let doc = start;
        for (const s of steps) {
          const node = doc.nodes.length ? doc.nodes[s.a % doc.nodes.length]! : undefined;
          const other = doc.nodes.length ? doc.nodes[s.b % doc.nodes.length]! : undefined;
          const road = doc.roads.length ? doc.roads[s.a % doc.roads.length]! : undefined;
          switch (s.op) {
            case "addNode":
              doc = addNode(doc, { x: s.x, y: s.y }).doc;
              break;
            case "addRoad":
              if (node && other) doc = addRoad(doc, node.id, other.id, "side").doc;
              break;
            case "path": {
              const snaps: SnapResult[] = [
                { kind: "free", point: { x: s.x, y: s.y } },
                { kind: "free", point: { x: (s.x + 97) % 800, y: (s.y + 53) % 600 } },
              ];
              const r = addRoadPath(doc, snaps, { kind: "side" });
              if (!("error" in r)) doc = r.doc;
              break;
            }
            case "move":
              if (node) doc = moveNode(doc, node.id, { x: s.x, y: s.y }).doc;
              break;
            case "delNode":
              if (node) doc = deleteItem(doc, { type: "node", id: node.id }).doc;
              break;
            case "delRoad":
              if (road) doc = deleteItem(doc, { type: "road", id: road.id }).doc;
              break;
            case "setRoad":
              if (road) doc = setRoad(doc, road.id, { width: 1 + (s.x % 20), oneWay: s.y % 2 === 0 }).doc;
              break;
            case "reverse":
              if (road) doc = reverseRoad(doc, road.id).doc;
              break;
          }
          if (!uniqueIds(doc)) return false;
        }
        return true;
      }),
      { numRuns: 150 },
    );
  });
});

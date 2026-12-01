import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addNode, addRoad, deleteItem, moveNode, reverseRoad, setRoad } from "../src/model/edit";
import { HISTORY_LIMIT, History } from "../src/model/history";
import { addRoadPath } from "../src/model/junction";
import type { Document, SnapResult } from "../src/model/types";
import { smallDocument } from "./generators";

describe("History", () => {
  it("an empty stack has nothing to undo or redo and returns undefined", () => {
    const h = new History({ n: 0 });
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(false);
    expect(h.undo()).toBeUndefined();
    expect(h.redo()).toBeUndefined();
    expect(h.present).toEqual({ n: 0 });
  });

  it("undo and redo walk back and forth", () => {
    const a = { n: 0 };
    const b = { n: 1 };
    const c = { n: 2 };
    const h = new History(a);
    h.push(b);
    h.push(c);
    expect(h.undo()).toBe(b);
    expect(h.undo()).toBe(a);
    expect(h.canUndo()).toBe(false);
    expect(h.redo()).toBe(b);
    expect(h.redo()).toBe(c);
    expect(h.canRedo()).toBe(false);
  });

  it("a new step after an undo clears redo", () => {
    const h = new History({ n: 0 });
    h.push({ n: 1 });
    h.undo();
    expect(h.canRedo()).toBe(true);
    h.push({ n: 2 });
    expect(h.canRedo()).toBe(false);
    expect(h.redo()).toBeUndefined();
  });

  it("the same reference as the present is ignored", () => {
    const a = { n: 0 };
    const h = new History(a);
    expect(h.push(a)).toBe(false);
    expect(h.canUndo()).toBe(false);
    const b = { n: 1 };
    h.push(b);
    h.undo();
    expect(h.push(a)).toBe(false);
    expect(h.canRedo()).toBe(true);
  });

  it("keeps at least 200 steps, drops the oldest beyond the limit", () => {
    expect(HISTORY_LIMIT).toBeGreaterThanOrEqual(200);
    expect(HISTORY_LIMIT).toBe(300);
    const h = new History(0);
    for (let i = 1; i <= HISTORY_LIMIT + 50; i++) h.push(i);
    expect(h.undoDepth).toBe(HISTORY_LIMIT);
    let last: number | undefined;
    let count = 0;
    while (h.canUndo()) {
      last = h.undo();
      count++;
    }
    expect(count).toBe(HISTORY_LIMIT);
    expect(last).toBe(50);
  });
});

describe("Property 9: Undo and redo", () => {
  /** **Validates: Requirements 7.1, 7.2, 7.3** */
  const step = fc.record({
    op: fc.constantFrom("addNode", "addRoad", "path", "move", "delNode", "delRoad", "setRoad", "reverse"),
    a: fc.nat(),
    b: fc.nat(),
    x: fc.integer({ min: 0, max: 800 }),
    y: fc.integer({ min: 0, max: 600 }),
  });
  type Step = { op: string; a: number; b: number; x: number; y: number };

  function apply(doc: Document, s: Step): Document {
    const node = doc.nodes.length ? doc.nodes[s.a % doc.nodes.length]! : undefined;
    const other = doc.nodes.length ? doc.nodes[s.b % doc.nodes.length]! : undefined;
    const road = doc.roads.length ? doc.roads[s.a % doc.roads.length]! : undefined;
    switch (s.op) {
      case "addNode":
        return addNode(doc, { x: s.x, y: s.y }).doc;
      case "addRoad":
        return node && other ? addRoad(doc, node.id, other.id, "side").doc : doc;
      case "path": {
        const snaps: SnapResult[] = [
          { kind: "free", point: { x: s.x, y: s.y } },
          { kind: "free", point: { x: (s.x + 97) % 800, y: (s.y + 53) % 600 } },
        ];
        const r = addRoadPath(doc, snaps, { kind: "side" });
        return "error" in r ? doc : r.doc;
      }
      case "move":
        return node ? moveNode(doc, node.id, { x: s.x, y: s.y }).doc : doc;
      case "delNode":
        return node ? deleteItem(doc, { type: "node", id: node.id }).doc : doc;
      case "delRoad":
        return road ? deleteItem(doc, { type: "road", id: road.id }).doc : doc;
      case "setRoad":
        return road ? setRoad(doc, road.id, { width: 1 + (s.x % 20), oneWay: s.y % 2 === 0 }).doc : doc;
      case "reverse":
        return road ? reverseRoad(doc, road.id).doc : doc;
      default:
        return doc;
    }
  }

  it("k undos give the first Document, k redos the last, a new step clears redo", () => {
    fc.assert(
      fc.property(smallDocument, fc.array(step, { maxLength: 12 }), step, (start, steps, extra) => {
        const h = new History(start);
        const states: Document[] = [start];
        for (const s of steps) {
          const next = apply(h.present, s);
          if (h.push(next)) states.push(next);
        }
        const k = states.length - 1;
        if (h.undoDepth !== k) return false;
        // k undos walk back through every state, in order
        for (let i = k - 1; i >= 0; i--) if (h.undo() !== states[i]) return false;
        if (h.present !== start || h.canUndo()) return false;
        // k redos reach the last
        for (let i = 1; i <= k; i++) if (h.redo() !== states[i]) return false;
        if (h.present !== states[k] || h.canRedo()) return false;
        // undo once (if possible), then a new step leaves nothing to redo
        if (k === 0) return true;
        h.undo();
        const fresh = apply(h.present, extra);
        const made = h.push(fresh);
        return made ? !h.canRedo() : h.canRedo();
      }),
      { numRuns: 150 },
    );
  });
});

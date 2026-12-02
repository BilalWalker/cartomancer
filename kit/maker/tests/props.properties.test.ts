import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import {
  addBlock,
  BLOCK_KINDS,
  deleteBlock,
  isBlockProp,
  moveBlock,
  setBlockDepth,
  setBlockHeight,
  setBlockKind,
  setBlockRotation,
  setBlockWidth,
} from "../src/model/props.js";
import { documentToText } from "../src/model/serialize.js";
import type { Document, PropData } from "../src/model/types.js";
import { emptyDocument } from "./generators.js";

function loadErrors(doc: Document): string[] {
  const result = new Engine().loadMap(documentToText(doc));
  return "errors" in result ? result.errors.map((e) => e.message) : [];
}

// Props an imported file holds: other kinds and Building parts.
const OTHERS: PropData[] = [
  { id: "t1", kind: "tree", x: 10, y: 10, width: 3, height: 3, rotationDegrees: 15 },
  { id: "t2", kind: "lake", x: 300, y: 200, width: 40, height: 30, rotationDegrees: 0 },
  { id: "bld-1-1", kind: "building", x: 90, y: 90, width: 8, height: 8, rotationDegrees: 0, blockHeight: 5 },
];

type Command =
  | { type: "add"; kind: (typeof BLOCK_KINDS)[number]; x: number; y: number }
  | { type: "kind"; pick: number; kind: (typeof BLOCK_KINDS)[number] }
  | { type: "size"; pick: number; which: "width" | "depth" | "height" | "rotation"; value: number }
  | { type: "move"; pick: number; x: number; y: number }
  | { type: "delete"; pick: number };

// Numbers reach outside the work area and include values the commands refuse.
const num = fc.oneof(fc.integer({ min: -200, max: 1200 }), fc.constantFrom(NaN, Infinity, -Infinity, 0, -0.5));
const kind = fc.constantFrom(...BLOCK_KINDS);
// The picks include the ids of the Props of other kinds, which must stay as they are.
const pick = fc.nat(5);

const command: fc.Arbitrary<Command> = fc.oneof(
  fc.record({ type: fc.constant("add" as const), kind, x: num, y: num }),
  fc.record({ type: fc.constant("kind" as const), pick, kind }),
  fc.record({
    type: fc.constant("size" as const),
    pick,
    which: fc.constantFrom("width" as const, "depth" as const, "height" as const, "rotation" as const),
    value: num,
  }),
  fc.record({ type: fc.constant("move" as const), pick, x: num, y: num }),
  fc.record({ type: fc.constant("delete" as const), pick }),
);

function apply(doc: Document, c: Command): Document {
  const id = doc.props[c.type === "add" ? 0 : c.pick % Math.max(1, doc.props.length)]?.id ?? "none";
  switch (c.type) {
    case "add":
      return addBlock(doc, c.kind, { x: c.x, y: c.y }).doc;
    case "kind":
      return setBlockKind(doc, id, c.kind).doc;
    case "size":
      switch (c.which) {
        case "width":
          return setBlockWidth(doc, id, c.value).doc;
        case "depth":
          return setBlockDepth(doc, id, c.value).doc;
        case "height":
          return setBlockHeight(doc, id, c.value).doc;
        case "rotation":
          return setBlockRotation(doc, id, c.value).doc;
      }
      return doc;
    case "move":
      return moveBlock(doc, id, { x: c.x, y: c.y }).doc;
    case "delete":
      return deleteBlock(doc, id).doc;
  }
}

describe("Prop commands leave a loadable Document", () => {
  /** **Validates: Requirements 13.2, 13.3, 13.4, 13.5** */
  it("loads after every command and never touches Props of other kinds", () => {
    fc.assert(
      fc.property(fc.array(command, { maxLength: 10 }), (commands) => {
        const start: Document = { ...emptyDocument(), props: OTHERS };
        expect(loadErrors(start)).toEqual([]);
        let doc = start;
        for (const c of commands) {
          const before = doc;
          const frozen = JSON.stringify(before);
          doc = apply(doc, c);
          expect(JSON.stringify(before)).toBe(frozen);
          expect(loadErrors(doc)).toEqual([]);
        }
        // Props of other kinds are the very same objects, in the same order.
        expect(doc.props.filter((p) => !isBlockProp(p))).toEqual(OTHERS);
        OTHERS.forEach((p, i) => expect(doc.props[i]).toBe(p));
        const ids = doc.props.map((p) => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const p of doc.props.filter(isBlockProp)) {
          expect(p.width).toBeGreaterThan(0);
          expect(p.height).toBeGreaterThan(0);
          expect(p.blockHeight ?? 0).toBeGreaterThanOrEqual(0);
          expect(Number.isFinite(p.rotationDegrees)).toBe(true);
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(doc.size.width);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(doc.size.height);
        }
        expect(doc.roads).toBe(start.roads);
        expect(doc.nodes).toBe(start.nodes);
        expect(doc.places).toBe(start.places);
        expect(doc.blockedAreas).toBe(start.blockedAreas);
      }),
      { numRuns: 150 },
    );
  });
});

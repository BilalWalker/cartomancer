import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { addArea, AREA_KINDS, deleteArea, moveArea, moveAreaVertex, setAreaKind } from "../src/model/areas.js";
import { documentToText } from "../src/model/serialize.js";
import type { Document } from "../src/model/types.js";
import { checkDocument } from "./generators.js";

function loadErrors(doc: Document): string[] {
  const result = new Engine().loadMap(documentToText(doc));
  return "errors" in result ? result.errors.map((e) => e.message) : [];
}

type Command =
  | { type: "add"; kind: (typeof AREA_KINDS)[number]; points: Array<{ x: number; y: number }> }
  | { type: "kind"; pick: number; kind: (typeof AREA_KINDS)[number] }
  | { type: "vertex"; pick: number; vertex: number; to: { x: number; y: number } }
  | { type: "move"; pick: number; dx: number; dy: number }
  | { type: "delete"; pick: number };

// Points reach outside the work area and include values the commands refuse.
const num = fc.oneof(fc.integer({ min: -200, max: 1200 }), fc.constantFrom(NaN, Infinity, -Infinity));
const point = fc.record({ x: num, y: num });
const kind = fc.constantFrom(...AREA_KINDS);

const command: fc.Arbitrary<Command> = fc.oneof(
  fc.record({ type: fc.constant("add" as const), kind, points: fc.array(point, { maxLength: 6 }) }),
  fc.record({ type: fc.constant("kind" as const), pick: fc.nat(3), kind }),
  fc.record({ type: fc.constant("vertex" as const), pick: fc.nat(3), vertex: fc.integer({ min: -1, max: 7 }), to: point }),
  fc.record({ type: fc.constant("move" as const), pick: fc.nat(3), dx: num, dy: num }),
  fc.record({ type: fc.constant("delete" as const), pick: fc.nat(3) }),
);

function apply(doc: Document, c: Command): Document {
  const id = (pick: number): string => doc.blockedAreas[pick % Math.max(1, doc.blockedAreas.length)]?.id ?? "none";
  switch (c.type) {
    case "add":
      return addArea(doc, c.kind, c.points).doc;
    case "kind":
      return setAreaKind(doc, id(c.pick), c.kind).doc;
    case "vertex":
      return moveAreaVertex(doc, id(c.pick), c.vertex, c.to).doc;
    case "move":
      return moveArea(doc, id(c.pick), c.dx, c.dy).doc;
    case "delete":
      return deleteArea(doc, id(c.pick)).doc;
  }
}

describe("Area commands leave a loadable Document", () => {
  /** **Validates: Requirements 12.2, 12.3, 12.5, 12.6** */
  it("loads without errors after every command, keeps 3 corners and unique ids inside the Work_Area_Size", () => {
    fc.assert(
      fc.property(checkDocument, fc.array(command, { maxLength: 8 }), (start, commands) => {
        expect(loadErrors(start)).toEqual([]);
        let doc = start;
        for (const c of commands) {
          const before = doc;
          const frozen = JSON.stringify(before);
          doc = apply(doc, c);
          // The argument is never changed.
          expect(JSON.stringify(before)).toBe(frozen);
          expect(loadErrors(doc)).toEqual([]);
        }
        const ids = doc.blockedAreas.map((a) => a.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const area of doc.blockedAreas) {
          expect(area.polygon.length).toBeGreaterThanOrEqual(3);
        }
        // Areas the commands made stay inside the work area; roads, places and nodes are untouched.
        for (const area of doc.blockedAreas.filter((a) => !start.blockedAreas.some((s) => s.id === a.id))) {
          for (const p of area.polygon) {
            expect(p.x).toBeGreaterThanOrEqual(0);
            expect(p.x).toBeLessThanOrEqual(doc.size.width);
            expect(p.y).toBeGreaterThanOrEqual(0);
            expect(p.y).toBeLessThanOrEqual(doc.size.height);
          }
        }
        expect(doc.roads).toBe(start.roads);
        expect(doc.nodes).toBe(start.nodes);
        expect(doc.places).toBe(start.places);
      }),
      { numRuns: 150 },
    );
  });
});

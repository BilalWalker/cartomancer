import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { fillBuildings } from "../src/model/fill-buildings.js";
import { countersFromDocument, nextBuildingNumber, nextId } from "../src/model/ids.js";
import { addRoadPath } from "../src/model/junction.js";
import { documentToText, textToDocument } from "../src/model/serialize.js";
import type { Document, ListKind, SnapResult } from "../src/model/types.js";
import { emptyDocument, withItem } from "./generators.js";

// A map file may use any id. An id of the maker's own form with a number too
// large to count from ("n99999999999999999999999", or one above 2^53) once
// made the counter a number that adding 1 does not change: the search for a
// free id then never ended and the page hung, and Fill gave every building
// the same number.

const HUGE = ["99999999999999999999999", "9007199254740993", "9007199254740991", "1" + "0".repeat(400)];
const PREFIX: Record<ListKind, string> = { node: "n", road: "r", place: "p", area: "a", prop: "x" };
const KINDS: ListKind[] = ["node", "road", "place", "area", "prop"];

function idsOf(doc: Document, kind: ListKind): string[] {
  return { node: doc.nodes, road: doc.roads, place: doc.places, area: doc.blockedAreas, prop: doc.props }[kind].map((i) => i.id);
}

/** A map of one side street across the middle. */
function oneStreet(): Document {
  const snap = (x: number, y: number): SnapResult => ({ kind: "free", point: { x, y } });
  const result = addRoadPath(emptyDocument({ width: 800, height: 600 }), [snap(100, 300), snap(700, 300)], { kind: "side" });
  if ("error" in result) throw new Error(result.error);
  return result.doc;
}

describe("ids with numbers too large to count from", () => {
  for (const digits of HUGE) {
    for (const kind of KINDS) {
      it(`gives new ${kind} ids, each different, beside the id ${PREFIX[kind]}${digits.slice(0, 24)}`, () => {
        let doc = withItem(emptyDocument(), kind, PREFIX[kind] + digits);
        doc = withItem(doc, kind, PREFIX[kind] + "7");
        doc = { ...doc, counters: countersFromDocument(doc) };
        expect(Number.isSafeInteger(doc.counters[kind])).toBe(true);
        const made: string[] = [];
        for (let i = 0; i < 5; i++) {
          const next = nextId(doc, kind);
          expect(idsOf(doc, kind)).not.toContain(next.id);
          expect(next.id).toMatch(new RegExp(`^${PREFIX[kind]}\\d{1,15}$`));
          made.push(next.id);
          doc = withItem(doc, kind, next.id, next.counters);
        }
        expect(new Set(made).size).toBe(5);
        // The usual ids go on from the largest usual number in the file.
        expect(made[0]).toBe(PREFIX[kind] + "8");
      });
    }

    it(`numbers new buildings apart beside the id bld-${digits.slice(0, 24)}-0`, () => {
      let doc = withItem(emptyDocument(), "prop", `bld-${digits}-0`);
      doc = withItem(doc, "prop", "bld-3-0");
      doc = { ...doc, counters: countersFromDocument(doc) };
      const first = nextBuildingNumber(doc);
      expect(first.k).toBe(4);
      const second = nextBuildingNumber({ ...doc, counters: first.counters });
      expect(second.k).toBe(5);
    });
  }

  it("a counter that is not a number to count from starts again at 1", () => {
    for (const bad of [Infinity, NaN, 2 ** 53, 1e23, -5]) {
      const doc = { ...withItem(emptyDocument(), "node", "n1"), counters: { ...emptyDocument().counters, node: bad, building: bad } };
      expect(nextId(doc, "node").id).toBe("n2");
      expect(nextBuildingNumber(doc).k).toBe(1);
    }
  });

  it("Fill gives every new building its own id beside a building with a huge number, and the kit reads the map", () => {
    let doc = oneStreet();
    doc = {
      ...doc,
      props: [{ id: "bld-99999999999999999999999-0", kind: "building", x: 400, y: 80, width: 20, height: 20, rotationDegrees: 0, blockHeight: 10 }],
    };
    doc = { ...doc, counters: countersFromDocument(doc) };
    const filled = fillBuildings(doc);
    expect(filled.buildings).toBeGreaterThan(3);
    const ids = filled.doc.props.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids.slice(1)) expect(id).toMatch(/^bld-\d{1,15}-\d+$/);
    const again = textToDocument(documentToText(filled.doc), new Engine());
    expect("doc" in again).toBe(true);
    // A second fill after a clear of nothing still numbers on.
    const more = fillBuildings({ ...filled.doc, props: filled.doc.props.slice(0, 1) });
    expect(new Set(more.doc.props.map((p) => p.id)).size).toBe(more.doc.props.length);
  });

  it("Fill counts on from the largest building number of a map with thousands of buildings", () => {
    let doc = oneStreet();
    const many = Array.from({ length: 5000 }, (_, i) => ({
      id: `bld-${i + 1}-0`,
      kind: "building",
      x: 5000 + i,
      y: 5000,
      width: 1,
      height: 1,
      rotationDegrees: 0,
    }));
    doc = { ...doc, props: many };
    const filled = fillBuildings({ ...doc, counters: countersFromDocument(doc) });
    expect(filled.buildings).toBeGreaterThan(3);
    expect(filled.doc.props[5000]?.id).toMatch(/^bld-5001-/);
  });
});

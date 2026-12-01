import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { countersFromDocument, nextBuildingNumber, nextId } from "../src/model/ids";
import type { Document, ListKind } from "../src/model/types";
import { emptyDocument, listKinds, oddIdDocument, withItem } from "./generators";

function idsIn(doc: Document, kind: ListKind): string[] {
  const list = { node: doc.nodes, road: doc.roads, place: doc.places, area: doc.blockedAreas, prop: doc.props }[kind];
  return list.map((i) => i.id);
}

describe("ids", () => {
  it("starts at the counter and advances it", () => {
    const r = nextId(emptyDocument(), "node");
    expect(r.id).toBe("n1");
    expect(r.counters.node).toBe(2);
    expect(r.counters.road).toBe(1);
  });

  it("skips ids that exist, whatever the counter says", () => {
    let doc = emptyDocument();
    doc = withItem(doc, "road", "r1");
    doc = withItem(doc, "road", "r2");
    expect(nextId(doc, "road").id).toBe("r3");
    expect(nextId(doc, "road").counters.road).toBe(4);
  });

  it("uses a prefix per kind", () => {
    const doc = emptyDocument();
    expect(nextId(doc, "place").id).toBe("p1");
    expect(nextId(doc, "area").id).toBe("a1");
    expect(nextId(doc, "prop").id).toBe("x1");
  });

  it("derives counters above the largest imported number and ignores odd ids", () => {
    let doc = emptyDocument();
    doc = withItem(doc, "node", "n7");
    doc = withItem(doc, "node", "other");
    doc = withItem(doc, "prop", "bld-4-2");
    const c = countersFromDocument(doc);
    expect(c.node).toBe(8);
    expect(c.road).toBe(1);
    expect(c.building).toBe(5);
  });

  it("picks a Building number no Prop uses", () => {
    let doc = emptyDocument();
    doc = withItem(doc, "prop", "bld-1-1");
    expect(nextBuildingNumber(doc).k).toBe(2);
  });
});

describe("Property 10: Ids stay unique (ids)", () => {
  /** **Validates: Requirements 4.8** */
  it("nextId never returns an id that exists, also after an import with odd ids", () => {
    fc.assert(
      fc.property(oddIdDocument, fc.array(listKinds, { maxLength: 12 }), (start, kinds) => {
        let doc = start;
        for (const kind of kinds) {
          const { id, counters } = nextId(doc, kind);
          expect(idsIn(doc, kind)).not.toContain(id);
          doc = withItem(doc, kind, id, counters);
          expect(new Set(idsIn(doc, kind)).size).toBe(idsIn(doc, kind).length);
        }
      }),
      { numRuns: 200 },
    );
  });
});

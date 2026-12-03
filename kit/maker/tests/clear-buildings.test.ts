import { describe, expect, it } from "vitest";

import { clearBuildings, fillBuildings, isGenerated } from "../src/model/fill-buildings.js";
import { addRoadPath } from "../src/model/junction.js";
import type { Document, PropData } from "../src/model/types.js";
import { buildingsRemoved, pageText, status } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

function town(): Document {
  const doc: Document = { ...emptyDocument(), size: { width: 800, height: 600 } };
  const result = addRoadPath(
    doc,
    [{ kind: "free", point: { x: 60, y: 300 } }, { kind: "free", point: { x: 740, y: 300 } }],
    { kind: "main" },
  );
  if ("error" in result) throw new Error(result.error);
  return result.doc;
}

const BLOCK: PropData = { id: "block-1", kind: "building", x: 600, y: 200, width: 40, height: 30, rotationDegrees: 0, blockHeight: 8 };
const TREE: PropData = { id: "prop-1", kind: "tree", x: 100, y: 100, width: 10, height: 10, rotationDegrees: 0 };

describe("removing the filled buildings", () => {
  const start: Document = { ...town(), props: [BLOCK, TREE] };
  const filled = fillBuildings(start, "town");
  const twice = fillBuildings(filled.doc, "suburb");

  it("knows a filled building by its id", () => {
    expect(isGenerated(BLOCK)).toBe(false);
    expect(isGenerated(TREE)).toBe(false);
    expect(filled.doc.props.filter(isGenerated)).toHaveLength(filled.doc.props.length - 2);
  });

  it("takes every filled building off, of every fill, and counts buildings, not parts", () => {
    const cleared = clearBuildings(twice.doc);
    expect(cleared.doc.props).toEqual([BLOCK, TREE]);
    expect(cleared.removed).toBe(filled.buildings + twice.buildings);
    expect(cleared.doc.roads).toBe(twice.doc.roads);
  });

  it("gives the same Document back when there is none", () => {
    expect(clearBuildings(start)).toEqual({ doc: start, removed: 0 });
    expect(clearBuildings(start).doc).toBe(start);
  });

  it("leaves ids free of clashes for the next fill", () => {
    const again = fillBuildings(clearBuildings(filled.doc).doc, "centre");
    expect(again.buildings).toBeGreaterThan(2);
    expect(new Set(again.doc.props.map((p) => p.id)).size).toBe(again.doc.props.length);
  });

  it("has its texts", () => {
    expect((pageText as Record<string, string>).clearBuildings).toBeTruthy();
    expect(status.buildingsNoneToRemove).toBeTruthy();
    expect(buildingsRemoved(1)).toBe("1 filled building removed.");
    expect(buildingsRemoved(30)).toBe("30 filled buildings removed.");
  });
});

import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { MAX_MAP_REACH, textToDocument } from "../src/model/serialize.js";
import { importErrors } from "../src/voice.js";

// A map with one item a billion units away is read by the kit, but the
// maker cannot work on it: the drawing area grows to hold it, and Fill
// streets then walks a road a billion units long. Such a file is refused
// with a plain reason, and the map on the page stays as it is.

function file(change: (map: Record<string, any>) => void): string {
  const map: Record<string, any> = {
    formatVersion: 1,
    nodes: [
      { id: "n1", x: 100, y: 100 },
      { id: "n2", x: 400, y: 100 },
    ],
    roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 12, kind: "main" }],
    places: [{ id: "p1", name: "Home", category: "home", x: 110, y: 110 }],
    blockedAreas: [{ id: "a1", kind: "water", polygon: [{ x: 500, y: 100 }, { x: 600, y: 100 }, { x: 600, y: 200 }] }],
    props: [{ id: "x1", kind: "building", x: 200, y: 200, width: 40, height: 30, rotationDegrees: 0 }],
    groundAreas: [{ id: "g1", color: "#cfe3b5", polygon: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }] }],
    style: { colors: {}, lineStyles: {} },
  };
  change(map);
  return JSON.stringify(map);
}

const FAR: Array<[string, (map: Record<string, any>) => void]> = [
  ["a node far to the right", (m) => (m.nodes[1].x = 1e9)],
  ["a node far below", (m) => (m.nodes[1].y = MAX_MAP_REACH + 1)],
  ["a node far to the left", (m) => (m.nodes[0].x = -1e9)],
  ["a node at 1e300", (m) => (m.nodes[1].x = 1e300)],
  ["a place", (m) => (m.places[0].y = -1e7)],
  ["a block", (m) => (m.props[0].x = 5e6)],
  ["a corner of an area", (m) => (m.blockedAreas[0].polygon[2].y = 1e12)],
  ["a corner of a ground shape", (m) => (m.groundAreas[0].polygon[1].x = -1e12)],
];

describe("opening a map with an item too far away", () => {
  for (const [what, change] of FAR) {
    it(`refuses a file with ${what}, in plain words`, () => {
      const result = textToDocument(file(change), new Engine());
      expect("error" in result && result.error).toBe(importErrors.tooFar);
      expect("error" in result && result.errors).toEqual([importErrors.tooFar]);
    });
  }

  it("says how far is too far", () => {
    expect(importErrors.tooFar).toContain(String(MAX_MAP_REACH));
  });

  it("opens a map whose items lie at the limit, on every side", () => {
    const result = textToDocument(
      file((m) => {
        m.nodes[1].x = MAX_MAP_REACH;
        m.nodes[0].y = -MAX_MAP_REACH;
        m.places[0].x = -MAX_MAP_REACH;
        m.props[0].y = MAX_MAP_REACH;
      }),
      new Engine(),
    );
    expect("doc" in result).toBe(true);
    if ("doc" in result) {
      expect(result.doc.size).toEqual({ width: MAX_MAP_REACH + 100, height: MAX_MAP_REACH + 100 });
      expect(result.notes.some((n) => n.code === "size-raised")).toBe(true);
    }
  });

  it("the limit is well beyond the largest new map and the plan maps", () => {
    expect(MAX_MAP_REACH).toBeGreaterThanOrEqual(25 * 4000);
  });
});

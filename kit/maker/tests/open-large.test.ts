import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { LARGE_MAP_ITEMS, textToDocument } from "../src/model/serialize.js";
import { importNoteText, importNotes } from "../src/voice.js";

// A map of tens of thousands of points opens, but every action on it
// takes seconds. The person is told so when the file opens, so the slow
// page is not a puzzle.

function ring(corners: number): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < corners; i += 1) {
    const turn = (i / corners) * Math.PI * 2;
    points.push({ x: 2000 + Math.cos(turn) * 1500, y: 2000 + Math.sin(turn) * 1500 });
  }
  return points;
}

function file(corners: number): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes: [
      { id: "n1", x: 100, y: 100 },
      { id: "n2", x: 400, y: 100 },
    ],
    roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 12, kind: "main" }],
    places: [{ id: "p1", name: "Home", category: "home", x: 110, y: 110 }],
    blockedAreas: [],
    props: [],
    groundAreas: [{ id: "g1", color: "#cfe3b5", polygon: ring(corners) }],
    style: { colors: {}, lineStyles: {} },
  });
}

describe("opening a very large map", () => {
  it("opens it and says that the maker will be slow, with the count", () => {
    const result = textToDocument(file(LARGE_MAP_ITEMS), new Engine());
    if ("error" in result) throw new Error(result.error);
    const items = LARGE_MAP_ITEMS + 4;
    expect(result.notes).toContainEqual({ code: "large", items });
    expect(result.notes.map(importNoteText)).toContain(importNotes.large(items));
    expect(importNotes.large(items)).toContain(String(items));
    expect(importNotes.large(items)).toMatch(/slow/);
  });

  it("says nothing of the kind for a map under the mark", () => {
    const result = textToDocument(file(1000), new Engine());
    if ("error" in result) throw new Error(result.error);
    expect(result.notes.filter((note) => note.code === "large")).toEqual([]);
  });
});

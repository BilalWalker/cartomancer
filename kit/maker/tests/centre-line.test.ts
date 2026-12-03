// The centre line of a street: which roads are one street, the model
// command, the map file, and the two fields of the Details panel.

import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { CENTRE_LINE_COLOUR, centreLineOf, setCentreLine, streetOf } from "../src/model/centre-line.js";
import { documentToText } from "../src/model/serialize.js";
import type { Document, ItemRef } from "../src/model/types.js";
import { mountLineDetails } from "../src/ui/line-details.js";
import { pageText, selectionText, status } from "../src/voice.js";
import { FakeCheck, FakeField, FakeNote } from "./fake-dom.js";
import { emptyDocument } from "./generators.js";

// A street of three pieces a-b-c-d, a side road off c, and a lone road.
//
//   a --r1-- b --r2-- c --r3-- d
//                     |
//                     r4 (side)
//                     e          f --r5-- g
function town(): Document {
  const node = (id: string, x: number, y: number) => ({ id, x, y });
  const road = (id: string, fromNodeId: string, toNodeId: string, kind: "main" | "side" = "main", width = 12) => ({
    id,
    fromNodeId,
    toNodeId,
    width,
    kind,
  });
  return {
    ...emptyDocument(),
    size: { width: 800, height: 600 },
    nodes: [node("a", 100, 100), node("b", 200, 100), node("c", 300, 100), node("d", 400, 100), node("e", 300, 200), node("f", 500, 300), node("g", 600, 300)],
    roads: [road("r1", "a", "b"), road("r2", "b", "c"), road("r3", "c", "d"), road("r4", "c", "e", "side", 8), road("r5", "f", "g")],
  };
}

const lines = (doc: Document): Array<string | undefined> => doc.roads.map((r) => r.centerLine);

describe("the roads of one street", () => {
  it("follows like roads through points where nothing else meets, and stops at a junction", () => {
    const doc = town();
    expect(streetOf(doc, "r1")).toEqual(["r1", "r2"]);
    expect(streetOf(doc, "r2")).toEqual(["r1", "r2"]);
    expect(streetOf(doc, "r3")).toEqual(["r3"]);
    expect(streetOf(doc, "r5")).toEqual(["r5"]);
    expect(streetOf(doc, "nope")).toEqual([]);
  });

  it("does not follow a road of another kind or width", () => {
    const doc = town();
    const wider = { ...doc, roads: doc.roads.map((r) => (r.id === "r2" ? { ...r, width: 20 } : r)) };
    expect(streetOf(wider, "r1")).toEqual(["r1"]);
    const path = { ...doc, roads: doc.roads.map((r) => (r.id === "r2" ? { ...r, kind: "footpath" as const } : r)) };
    expect(streetOf(path, "r1")).toEqual(["r1"]);
  });

  it("ends on a ring of roads", () => {
    const base = town();
    const ring: Document = {
      ...base,
      nodes: base.nodes.slice(0, 3),
      roads: [
        { id: "r1", fromNodeId: "a", toNodeId: "b", width: 12, kind: "main" },
        { id: "r2", fromNodeId: "b", toNodeId: "c", width: 12, kind: "main" },
        { id: "r3", fromNodeId: "c", toNodeId: "a", width: 12, kind: "main" },
      ],
    };
    expect(streetOf(ring, "r2")).toEqual(["r1", "r2", "r3"]);
  });
});

describe("the centre line in the model", () => {
  it("gives the line to the whole street and to no other road", () => {
    const doc = town();
    const result = setCentreLine(doc, "r2", "#F2B84B");
    expect(result).toMatchObject({ roads: 2 });
    expect(lines(result.doc)).toEqual(["#f2b84b", "#f2b84b", undefined, undefined, undefined]);
    expect(lines(doc)).toEqual([undefined, undefined, undefined, undefined, undefined]);
    expect(centreLineOf(result.doc, "r1")).toBe("#f2b84b");
    expect(centreLineOf(result.doc, "r3")).toBeNull();
  });

  it("changes the colour, and takes the line away without leaving the field behind", () => {
    const lined = setCentreLine(town(), "r1", "#f2b84b").doc;
    const white = setCentreLine(lined, "r2", "#ffffff");
    expect(lines(white.doc).slice(0, 2)).toEqual(["#ffffff", "#ffffff"]);
    const plain = setCentreLine(white.doc, "r1", null);
    expect(plain).toMatchObject({ roads: 2 });
    expect(plain.doc.roads).toEqual(town().roads);
    expect(plain.doc.roads.some((r) => "centerLine" in r)).toBe(false);
  });

  it("gives the same Document when nothing changes, and refuses what is not a colour", () => {
    const doc = town();
    const lined = setCentreLine(doc, "r1", "#f2b84b").doc;
    expect(setCentreLine(lined, "r2", "#f2b84b")).toEqual({ doc: lined, roads: 0 });
    expect(setCentreLine(doc, "r1", null)).toEqual({ doc, roads: 0 });
    expect(setCentreLine(doc, "nope", "#f2b84b")).toEqual({ doc, roads: 0 });
    for (const bad of ["yellow", "#fff", ""]) expect(setCentreLine(doc, "r1", bad)).toEqual({ doc, error: "bad-colour" });
  });

  it("is kept in the map file, read by the kit and named in the selection text", () => {
    const doc = setCentreLine(town(), "r5", "#f2b84b").doc;
    const text = documentToText(doc);
    expect(JSON.parse(text).roads.find((r: { id: string }) => r.id === "r5").centerLine).toBe("#f2b84b");
    expect("errors" in new Engine().loadMap(text)).toBe(false);
    expect(selectionText(doc, { type: "road", id: "r5" })).toContain("with a centre line");
    expect(selectionText(doc, { type: "road", id: "r1" })).not.toContain("centre line");
  });
});

describe("the centre line fields of the Details panel", () => {
  function mount(doc: Document) {
    let current = doc;
    const commits: Document[] = [];
    const line = new FakeCheck();
    const colour = new FakeField();
    const statusLine = new FakeNote();
    const details = mountLineDetails({
      lineField: line,
      colourField: colour,
      statusLine,
      getDocument: () => current,
      commit: (d) => {
        current = d;
        commits.push(d);
      },
    });
    const select = (ref: ItemRef | null): void => details.show(current, ref);
    const tick = (on: boolean): void => {
      line.checked = on;
      line.fire("change");
      select({ type: "road", id: "r1" });
    };
    return { line, colour, statusLine, commits, select, tick, doc: () => current };
  }

  it("shows a road without a line: box empty, the plain colour waiting", () => {
    const m = mount(town());
    m.select({ type: "road", id: "r1" });
    expect(m.line.checked).toBe(false);
    expect(m.colour.value).toBe(CENTRE_LINE_COLOUR);
  });

  it("turns the line on and off as History steps, for the whole street", () => {
    const m = mount(town());
    m.select({ type: "road", id: "r1" });
    m.tick(true);
    expect(m.commits).toHaveLength(1);
    expect(lines(m.doc()).slice(0, 3)).toEqual([CENTRE_LINE_COLOUR, CENTRE_LINE_COLOUR, undefined]);
    expect(m.statusLine.textContent).toBe(status.centreLineOn);
    expect(m.line.checked).toBe(true);
    m.tick(false);
    expect(m.commits).toHaveLength(2);
    expect(m.doc().roads).toEqual(town().roads);
    expect(m.statusLine.textContent).toBe(status.centreLineOff);
  });

  it("changes the colour of a line, and only keeps a colour chosen before the line is on", () => {
    const m = mount(town());
    m.select({ type: "road", id: "r1" });
    m.colour.value = "#ffffff";
    m.colour.fire("change");
    expect(m.commits).toHaveLength(0);
    m.tick(true);
    expect(lines(m.doc())[0]).toBe("#ffffff");
    m.colour.value = "#223344";
    m.colour.fire("change");
    expect(m.commits).toHaveLength(2);
    expect(lines(m.doc()).slice(0, 2)).toEqual(["#223344", "#223344"]);
    expect(m.statusLine.textContent).toBe(status.centreLineColour);
    m.colour.fire("change");
    expect(m.commits).toHaveLength(2);
  });

  it("shows the line of the road selected next, and does nothing with no road selected", () => {
    const m = mount(setCentreLine(town(), "r5", "#aabbcc").doc);
    m.select({ type: "road", id: "r5" });
    expect([m.line.checked, m.colour.value]).toEqual([true, "#aabbcc"]);
    m.select({ type: "road", id: "r3" });
    expect([m.line.checked, m.colour.value]).toEqual([false, CENTRE_LINE_COLOUR]);
    m.select(null);
    m.line.checked = true;
    m.line.fire("change");
    expect(m.commits).toHaveLength(0);
  });

  it("has its texts", () => {
    const table = pageText as Record<string, string>;
    expect(table.roadLine).toBe("Centre line along the whole street");
    expect(table.roadLineColour).toBe("Colour of the centre line");
  });
});

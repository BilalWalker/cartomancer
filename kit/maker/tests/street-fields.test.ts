// The name and the speed of a street: the model commands, the map file, and
// the two fields of the Details panel.

import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { documentToText } from "../src/model/serialize.js";
import {
  setStreetName,
  setStreetSpeed,
  STREET_NAME_MAX,
  STREET_SPEED_NAMES,
  STREET_SPEEDS,
  streetNameOf,
  streetSpeedOf,
} from "../src/model/street-fields.js";
import type { Document, ItemRef } from "../src/model/types.js";
import { mountStreetFields } from "../src/ui/street-fields.js";
import { pageText, selectionText, status, streetErrors } from "../src/voice.js";
import { FakeField, FakeNote } from "./fake-dom.js";
import { emptyDocument } from "./generators.js";

// A street of two pieces a-b-c, a side road off c, and a road beyond the junction.
function town(): Document {
  const node = (id: string, x: number, y: number) => ({ id, x, y });
  const road = (id: string, fromNodeId: string, toNodeId: string, kind: "main" | "side" = "main", width = 12) => ({ id, fromNodeId, toNodeId, width, kind });
  return {
    ...emptyDocument(),
    size: { width: 800, height: 600 },
    nodes: [node("a", 100, 100), node("b", 200, 100), node("c", 300, 100), node("d", 400, 100), node("e", 300, 200)],
    roads: [road("r1", "a", "b"), road("r2", "b", "c"), road("r3", "c", "d"), road("r4", "c", "e", "side", 8)],
  };
}

const names = (doc: Document): Array<string | undefined> => doc.roads.map((r) => r.name);
const speeds = (doc: Document): Array<number | undefined> => doc.roads.map((r) => r.speed);

describe("the name of a street", () => {
  it("goes to the whole street and to no other road, without the spaces at its ends", () => {
    const doc = town();
    const result = setStreetName(doc, "r2", "  Mill Road ");
    expect(result).toMatchObject({ roads: 2 });
    expect(names(result.doc)).toEqual(["Mill Road", "Mill Road", undefined, undefined]);
    expect(names(doc)).toEqual([undefined, undefined, undefined, undefined]);
    expect(streetNameOf(result.doc, "r1")).toBe("Mill Road");
    expect(streetNameOf(result.doc, "r3")).toBe("");
  });

  it("is taken away by an empty name, and the roads are as they were", () => {
    const named = setStreetName(town(), "r1", "Mill Road").doc;
    const plain = setStreetName(named, "r2", "   ");
    expect(plain).toMatchObject({ roads: 2 });
    expect(plain.doc.roads).toEqual(town().roads);
    expect(plain.doc.roads.some((r) => "name" in r)).toBe(false);
  });

  it("gives the same Document when nothing changes, and refuses a name that is too long", () => {
    const doc = town();
    const named = setStreetName(doc, "r1", "Mill Road").doc;
    expect(setStreetName(named, "r2", "Mill Road")).toEqual({ doc: named, roads: 0 });
    expect(setStreetName(doc, "r1", "")).toEqual({ doc, roads: 0 });
    expect(setStreetName(doc, "nope", "Mill Road")).toEqual({ doc, roads: 0 });
    expect(setStreetName(doc, "r1", "x".repeat(STREET_NAME_MAX)).doc).not.toBe(doc);
    expect(setStreetName(doc, "r1", "x".repeat(STREET_NAME_MAX + 1))).toEqual({ doc, error: "name-long" });
  });

  it("is kept in the map file, read by the kit and named in the selection text", () => {
    const doc = setStreetName(town(), "r3", "Quay Lane").doc;
    const text = documentToText(doc);
    expect(JSON.parse(text).roads.find((r: { id: string }) => r.id === "r3").name).toBe("Quay Lane");
    expect("errors" in new Engine().loadMap(text)).toBe(false);
    expect(selectionText(doc, { type: "road", id: "r3" })).toContain("of Quay Lane");
    expect(selectionText(doc, { type: "road", id: "r1" })).not.toContain(" of ");
  });
});

describe("the speed of a street", () => {
  it("offers four speeds, an ordinary street being 1", () => {
    expect(STREET_SPEED_NAMES).toEqual(["slow", "plain", "main", "highway"]);
    expect(STREET_SPEEDS).toEqual({ slow: 0.5, plain: 1, main: 1.4, highway: 2 });
  });

  it("goes to the whole street, and an ordinary street keeps no field", () => {
    const doc = town();
    const fast = setStreetSpeed(doc, "r1", "highway");
    expect(fast).toMatchObject({ roads: 2 });
    expect(speeds(fast.doc)).toEqual([2, 2, undefined, undefined]);
    expect(streetSpeedOf(fast.doc, "r2")).toBe("highway");
    expect(streetSpeedOf(fast.doc, "r3")).toBe("plain");
    const back = setStreetSpeed(fast.doc, "r2", "plain");
    expect(back.doc.roads).toEqual(doc.roads);
    expect(back.doc.roads.some((r) => "speed" in r)).toBe(false);
  });

  it("gives the same Document when nothing changes or the speed is not one of the four", () => {
    const doc = town();
    expect(setStreetSpeed(doc, "r1", "plain")).toEqual({ doc, roads: 0 });
    expect(setStreetSpeed(doc, "nope", "highway")).toEqual({ doc, roads: 0 });
    expect(setStreetSpeed(doc, "r1", "warp" as never)).toEqual({ doc, roads: 0 });
  });

  it("shows a map's own speed as the nearest of the four", () => {
    const doc = town();
    const odd = { ...doc, roads: doc.roads.map((r, i) => ({ ...r, speed: [1.5, 0.6, 3, 1.1][i] as number })) };
    expect(["r1", "r2", "r3", "r4"].map((id) => streetSpeedOf(odd, id))).toEqual(["main", "slow", "highway", "plain"]);
  });

  it("is kept in the map file, which the kit reads", () => {
    const doc = setStreetSpeed(town(), "r3", "main").doc;
    const text = documentToText(doc);
    expect(JSON.parse(text).roads.find((r: { id: string }) => r.id === "r3").speed).toBe(1.4);
    expect("errors" in new Engine().loadMap(text)).toBe(false);
  });
});

describe("the name and speed fields of the Details panel", () => {
  function mount(doc: Document) {
    let current = doc;
    const commits: Document[] = [];
    const name = new FakeField();
    const speed = new FakeField();
    const statusLine = new FakeNote();
    const panel = mountStreetFields({
      nameField: name,
      speedField: speed,
      statusLine,
      getDocument: () => current,
      commit: (d) => {
        current = d;
        commits.push(d);
      },
    });
    const select = (ref: ItemRef | null): void => panel.show(current, ref);
    const change = (field: FakeField, text: string): void => {
      field.value = text;
      field.fire("change");
    };
    return { name, speed, statusLine, commits, select, change, doc: () => current };
  }

  it("shows the name and the speed of the selected road", () => {
    const m = mount(setStreetSpeed(setStreetName(town(), "r1", "Mill Road").doc, "r1", "highway").doc);
    m.select({ type: "road", id: "r2" });
    expect([m.name.value, m.speed.value]).toEqual(["Mill Road", "highway"]);
    m.select({ type: "road", id: "r4" });
    expect([m.name.value, m.speed.value]).toEqual(["", "plain"]);
  });

  it("names the street as one History step, and removes the name with an empty field", () => {
    const m = mount(town());
    m.select({ type: "road", id: "r1" });
    m.change(m.name, "Mill Road");
    expect(m.commits).toHaveLength(1);
    expect(names(m.doc())).toEqual(["Mill Road", "Mill Road", undefined, undefined]);
    expect(m.statusLine.textContent).toBe(status.streetNamed);
    m.change(m.name, "Mill Road");
    expect(m.commits).toHaveLength(1);
    m.change(m.name, "");
    expect(m.commits).toHaveLength(2);
    expect(m.statusLine.textContent).toBe(status.streetNameRemoved);
  });

  it("says when a name is too long, puts the old one back and keeps the Document", () => {
    const m = mount(setStreetName(town(), "r1", "Mill Road").doc);
    m.select({ type: "road", id: "r1" });
    m.change(m.name, "x".repeat(STREET_NAME_MAX + 1));
    expect(m.commits).toHaveLength(0);
    expect(m.statusLine.textContent).toBe(streetErrors["name-long"]);
    expect(m.name.value).toBe("Mill Road");
  });

  it("changes the speed as one History step, and none for the speed it has or an unknown one", () => {
    const m = mount(town());
    m.select({ type: "road", id: "r1" });
    m.change(m.speed, "highway");
    expect(m.commits).toHaveLength(1);
    expect(speeds(m.doc())).toEqual([2, 2, undefined, undefined]);
    expect(m.statusLine.textContent).toBe(status.streetSpeedChanged);
    m.change(m.speed, "highway");
    m.change(m.speed, "warp");
    expect(m.commits).toHaveLength(1);
  });

  it("does nothing with no road selected, and has its texts", () => {
    const m = mount(town());
    m.select(null);
    m.change(m.name, "Mill Road");
    m.change(m.speed, "highway");
    expect(m.commits).toHaveLength(0);
    const table = pageText as Record<string, string>;
    expect(table.roadName).toBe("Name of the street");
    expect(table.roadSpeed).toBe("How fast the street is");
    expect([table.speedSlow, table.speedPlain, table.speedMain, table.speedHighway]).toEqual(["Slow (a path)", "Ordinary street", "Main street", "Highway"]);
  });
});

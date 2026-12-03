// The tight text of a map file.
import { describe, expect, it } from "vitest";

import { Engine, type MapFile } from "@kit/index.js";
import { mapFileText } from "../src/map-file-text.js";

const MAP: MapFile = {
  formatVersion: 1,
  nodes: [
    { id: "a", x: 0, y: 0 },
    { id: "b", x: 100.5, y: 0, elevation: 9 },
  ],
  roads: [{ id: "r", fromNodeId: "a", toNodeId: "b", width: 8, kind: "main", name: "Mill Road" }],
  places: [{ id: "p", name: 'The "Quay", east', category: "shop", x: 10, y: 4 }],
  blockedAreas: [],
  props: [],
  groundAreas: [{ id: "g", color: "#cfe3b0", polygon: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }] }],
  style: { colors: { ground: "#86bbd3" }, lineStyles: {} },
};

describe("the text of a map file", () => {
  const text = mapFileText(MAP);

  it("reads back as the same map", () => {
    expect(JSON.parse(text)).toEqual(MAP);
    expect("errors" in new Engine().loadMap(text)).toBe(false);
  });

  it("has one line per item of a list, no spaces of indentation, and ends with one newline", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe("{");
    expect(lines[lines.length - 2]).toBe("}");
    expect(lines[lines.length - 1]).toBe("");
    expect(text.endsWith("}\n")).toBe(true);
    expect(lines).toContain('{"id":"a","x":0,"y":0},');
    expect(lines).toContain('{"id":"b","x":100.5,"y":0,"elevation":9}');
    expect(lines.every((line) => !line.startsWith(" "))).toBe(true);
    // A whole ground shape, corners and all, is one line.
    expect(lines.filter((line) => line.includes('"polygon"'))).toHaveLength(1);
  });

  it("writes an empty list and a plain value on the key's own line", () => {
    const lines = text.split("\n");
    expect(lines).toContain('"formatVersion":1,');
    expect(lines).toContain('"blockedAreas":[],');
    expect(lines).toContain('"style":{"colors":{"ground":"#86bbd3"},"lineStyles":{}}');
  });

  it("keeps text with quotes and commas whole, and leaves out a field that is not there", () => {
    expect((JSON.parse(text) as MapFile).places[0]!.name).toBe('The "Quay", east');
    const { groundAreas: _none, ...without } = MAP;
    const short = mapFileText({ ...without, groundAreas: undefined } as MapFile);
    expect(short).not.toContain("groundAreas");
    expect(JSON.parse(short)).toEqual(without);
  });

  it("is much shorter than the same map with indentation", () => {
    const many: MapFile = {
      ...MAP,
      nodes: Array.from({ length: 400 }, (_, i) => ({ id: `n${i}`, x: i * 1.5, y: i * 2.5 })),
    };
    expect(mapFileText(many).length).toBeLessThan(JSON.stringify(many, null, 2).length * 0.6);
  });
});

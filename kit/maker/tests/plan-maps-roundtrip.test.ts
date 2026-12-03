import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { documentToText, textToDocument } from "../src/model/serialize.js";

function mapText(name: string): string {
  return readFileSync(fileURLToPath(new URL(`../../../apps/city-run/maps/${name}.map.json`, import.meta.url)), "utf8");
}

// The three hand-drawn maps of City Run use every newer part of the map file:
// ground areas, prop colours, place icons, centre lines and node elevations.
describe("maps with the newer fields in the maker", () => {
  for (const name of ["harbour", "twin", "country"]) {
    it(`opens ${name} without calling any field unknown, and saves it back unchanged`, () => {
      const text = mapText(name);
      const result = textToDocument(text, new Engine());
      if ("error" in result) throw new Error(result.error);
      expect(result.notes.filter((n) => n.code === "unknown-field")).toEqual([]);
      expect(result.doc.groundAreas?.length).toBeGreaterThan(50);
      expect(JSON.parse(documentToText(result.doc))).toEqual(JSON.parse(text));
    });
  }

  it("keeps a prop's colours, a place's icon, a road's centre line and a node's height in the document", () => {
    const result = textToDocument(mapText("twin"), new Engine());
    if ("error" in result) throw new Error(result.error);
    const { doc } = result;
    expect(doc.props.some((p) => typeof p.color === "string" && typeof p.sideColor === "string")).toBe(true);
    expect(doc.places.every((p) => typeof p.icon === "string" && typeof p.color === "string")).toBe(true);
    expect(doc.roads.some((r) => typeof r.centerLine === "string")).toBe(true);
    expect(doc.nodes.some((n) => (n.elevation ?? 0) > 0)).toBe(true);
  });

  it("still calls a field the format does not have unknown", () => {
    const raw = JSON.parse(mapText("country"));
    raw.places[0].mood = "calm";
    raw.groundAreas[0].texture = "grass";
    const result = textToDocument(JSON.stringify(raw), new Engine());
    if ("error" in result) throw new Error(result.error);
    const unknown = result.notes.filter((n) => n.code === "unknown-field");
    expect(unknown).toEqual([
      { code: "unknown-field", where: "places", field: "mood" },
      { code: "unknown-field", where: "groundAreas", field: "texture" },
    ]);
  });

  it("writes no ground areas for a map that has none", () => {
    const blank = { formatVersion: 1, nodes: [], roads: [], places: [], blockedAreas: [], props: [], style: { colors: {}, lineStyles: {} } };
    const result = textToDocument(JSON.stringify(blank), new Engine());
    if ("error" in result) throw new Error(result.error);
    expect(result.doc.groundAreas).toBeUndefined();
    expect(JSON.parse(documentToText(result.doc))).not.toHaveProperty("groundAreas");
  });
});

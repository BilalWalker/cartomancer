import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { FILL_STYLES, FILL_STYLE_NAMES, fillBuildings, isFillStyle } from "../src/model/fill-buildings.js";
import { addRoadPath } from "../src/model/junction.js";
import { documentToText, textToDocument } from "../src/model/serialize.js";
import type { Document, SnapResult } from "../src/model/types.js";
import { buildingsAddedWithin, fillButtonText, fillStyleNames, pageText, status } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

const free = (x: number, y: number): SnapResult => ({ kind: "free", point: { x, y } });

function road(doc: Document, points: [number, number][], kind: "main" | "side"): Document {
  const result = addRoadPath(doc, points.map(([x, y]) => free(x, y)), { kind });
  if ("error" in result) throw new Error(result.error);
  return result.doc;
}

/** A main street across the map with a side street up from its middle. */
function town(): Document {
  let doc: Document = { ...emptyDocument(), size: { width: 1200, height: 800 } };
  doc = road(doc, [[60, 400], [1140, 400]], "main");
  doc = road(doc, [[600, 400], [600, 80]], "side");
  return doc;
}

/** The left half of the map. */
const WEST = [
  { x: 0, y: 0 },
  { x: 500, y: 0 },
  { x: 500, y: 800 },
  { x: 0, y: 800 },
];

describe("the text of the Fill button", () => {
  it("says when only the streets inside the selected ground shape are filled", () => {
    expect(fillButtonText(null)).toBe("Fill streets with buildings");
    expect(fillButtonText({ type: "road" })).toBe("Fill streets with buildings");
    expect(fillButtonText({ type: "ground" })).toBe("Fill streets inside the shape");
  });
});

describe("the building styles of the fill", () => {
  const doc = town();

  it("offers five styles, each with a name on the page", () => {
    expect(FILL_STYLE_NAMES).toEqual(["plain", "centre", "town", "suburb", "village"]);
    expect(Object.keys(fillStyleNames)).toEqual(FILL_STYLE_NAMES);
    const table = pageText as Record<string, string>;
    for (const key of ["fillStyle", "stylePlain", "styleCentre", "styleTown", "styleSuburb", "styleVillage"]) {
      expect(table[key], key).toBeTruthy();
    }
    expect(isFillStyle("suburb")).toBe(true);
    expect(isFillStyle("toString")).toBe(false);
    expect(isFillStyle(3)).toBe(false);
  });

  it("fills as before when no style is asked for", () => {
    expect(fillBuildings(doc)).toEqual(fillBuildings(doc, "plain"));
    expect(fillBuildings(doc).doc.props.every((p) => p.color === undefined && p.sideColor === undefined)).toBe(true);
  });

  it("gives every building of a coloured style a roof and wall pair of that style", () => {
    for (const name of ["centre", "town", "suburb", "village"] as const) {
      const pairs = FILL_STYLES[name].colors.map(([roof, wall]) => [roof, wall].join(" "));
      const props = fillBuildings(doc, name).doc.props;
      expect(props.length, name).toBeGreaterThan(4);
      for (const p of props) expect(pairs, `${name} ${p.id}`).toContain([p.color, p.sideColor].join(" "));
      expect(new Set(props.map((p) => p.color)).size, name).toBeGreaterThan(1);
    }
  });

  it("makes a centre tall and close, a suburb low, and a village sparse", () => {
    const of = (name: (typeof FILL_STYLE_NAMES)[number]) => fillBuildings(doc, name);
    const tallest = (name: (typeof FILL_STYLE_NAMES)[number]) => Math.max(...of(name).doc.props.map((p) => p.blockHeight ?? 0));
    expect(tallest("centre")).toBeGreaterThan(20);
    expect(tallest("suburb")).toBeLessThanOrEqual(8);
    expect(tallest("village")).toBeLessThanOrEqual(9);
    expect(of("village").buildings).toBeLessThan(of("suburb").buildings);
    expect(of("suburb").buildings).toBeLessThan(of("plain").buildings);
  });

  it("writes coloured buildings the kit loads", () => {
    const filled = fillBuildings(doc, "town").doc;
    const back = textToDocument(documentToText(filled), new Engine());
    if ("error" in back) throw new Error(back.error);
    expect(back.doc.props).toEqual(filled.props);
    expect(back.notes).toEqual([]);
  });
});

describe("filling inside an outline", () => {
  const doc = town();
  const all = fillBuildings(doc, "town");
  const west = fillBuildings(doc, "town", WEST);

  it("builds only along the streets inside it", () => {
    expect(west.buildings).toBeGreaterThan(4);
    expect(west.buildings).toBeLessThan(all.buildings / 2);
    // A lot starts inside the outline; its building may reach a little past the edge.
    for (const p of west.doc.props) expect(p.x, p.id).toBeLessThan(500 + 44);
  });

  it("lets a second fill give the rest of the map another style", () => {
    const both = fillBuildings(west.doc, "suburb");
    const later = both.doc.props.slice(west.doc.props.length);
    expect(both.buildings).toBeGreaterThan(4);
    expect(new Set(both.doc.props.map((p) => p.id)).size).toBe(both.doc.props.length);
    const pastel = FILL_STYLES.suburb.colors.map(([roof]) => roof as string);
    for (const p of later) expect(pastel, p.id).toContain(p.color);
    // The west keeps its town; the new houses stand east of it.
    expect(later.filter((p) => p.x < 440).length).toBeLessThan(later.length / 6);
  });

  it("gives the same Document back when no street lies inside", () => {
    const corner = [{ x: 0, y: 500 }, { x: 300, y: 500 }, { x: 300, y: 800 }, { x: 0, y: 800 }];
    expect(fillBuildings(doc, "town", corner)).toEqual({ doc, buildings: 0 });
    expect(status.buildingsNoneWithin).toBeTruthy();
  });

  it("says how many were added inside the shape", () => {
    expect(buildingsAddedWithin(1)).toBe("1 building added inside the selected ground shape.");
    expect(buildingsAddedWithin(9)).toBe("9 buildings added inside the selected ground shape.");
  });
});

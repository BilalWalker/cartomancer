import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { addRoadPath } from "../src/model/junction.js";
import { curvedSnaps } from "../src/model/curve-road.js";
import { fillBuildings, streetChains } from "../src/model/fill-buildings.js";
import { addPlace } from "../src/model/places.js";
import { isBlockProp } from "../src/model/props.js";
import { documentToText, textToDocument } from "../src/model/serialize.js";
import type { Document, PropData, Pt, SnapResult } from "../src/model/types.js";
import { buildingsAdded } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

const free = (x: number, y: number): SnapResult => ({ kind: "free", point: { x, y } });

function road(doc: Document, points: [number, number][], kind: "main" | "side" | "footpath" = "side", curved = false): Document {
  const snaps = points.map(([x, y]) => free(x, y));
  const result = addRoadPath(doc, curved ? curvedSnaps(snaps) : snaps, { kind });
  if ("error" in result) throw new Error(result.error);
  return result.doc;
}

/** A town of one main street, a curved side street off it and a footpath. */
function town(): Document {
  let doc: Document = { ...emptyDocument(), size: { width: 800, height: 600 } };
  doc = road(doc, [[60, 300], [740, 300]], "main");
  doc = road(doc, [[400, 300], [430, 180], [560, 120], [700, 140]], "side", true);
  doc = road(doc, [[100, 480], [300, 520]], "footpath");
  return doc;
}

function distanceToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

describe("streetChains", () => {
  it("joins the pieces of a curved road into one street", () => {
    const doc = town();
    const chains = streetChains(doc);
    // The main street is cut in two where the side street leaves it; the curved street is one chain.
    const side = chains.filter((c) => c.kind === "side");
    expect(side).toHaveLength(1);
    expect(side[0]!.points.length).toBeGreaterThan(8);
    expect(chains.filter((c) => c.kind === "main")).toHaveLength(2);
    expect(chains.find((c) => c.kind === "footpath")!.frontage).toBe(false);
    const pieces = chains.reduce((sum, c) => sum + c.points.length - 1, 0);
    expect(pieces).toBe(doc.roads.length);
  });
});

describe("fillBuildings", () => {
  const doc = town();
  const filled = fillBuildings(doc);
  const added = filled.doc.props;

  it("adds buildings along the streets, with ids no block command touches", () => {
    expect(filled.buildings).toBeGreaterThan(20);
    expect(added.length).toBeGreaterThanOrEqual(filled.buildings);
    expect(added.every((p) => /^bld-\d+-\d+$/.test(p.id))).toBe(true);
    expect(added.some((p) => isBlockProp(p))).toBe(false);
    expect(new Set(added.map((p) => p.id)).size).toBe(added.length);
    expect(filled.doc.counters.building).toBeGreaterThan(doc.counters.building);
    expect(filled.doc.roads).toBe(doc.roads);
  });

  it("keeps every building off every road, the footpath too, and inside the map", () => {
    const nodes = new Map(filled.doc.nodes.map((n) => [n.id, n]));
    for (const part of added) {
      const reach = Math.hypot(part.width, part.height) / 2;
      expect(part.x - reach).toBeGreaterThan(0);
      expect(part.x + reach).toBeLessThan(800);
      expect(part.y - reach).toBeGreaterThan(0);
      expect(part.y + reach).toBeLessThan(600);
      for (const r of filled.doc.roads) {
        const d = distanceToSegment(part, nodes.get(r.fromNodeId)!, nodes.get(r.toNodeId)!);
        // The centre of a part is further from a road than half the road plus half the part's shorter side.
        expect(d, `${part.id} ${r.id}`).toBeGreaterThan(r.width / 2 + Math.min(part.width, part.height) / 2);
      }
    }
  });

  it("builds along the curved street as well as the straight one, and none along the footpath", () => {
    expect(added.some((p) => p.y < 220 && p.x > 420)).toBe(true);
    expect(added.some((p) => Math.abs(p.y - 300) < 40 && p.x < 380)).toBe(true);
    expect(added.some((p) => p.y > 440 && p.x < 320)).toBe(false);
  });

  it("is the same for the same Document, and a second fill adds little or nothing", () => {
    expect(fillBuildings(doc)).toEqual(filled);
    const again = fillBuildings(filled.doc);
    expect(again.buildings).toBeLessThan(filled.buildings / 4);
    expect(new Set(again.doc.props.map((p) => p.id)).size).toBe(again.doc.props.length);
  });

  it("leaves a place, a blocked area and a block that is already there clear", () => {
    const withPlace = addPlace(doc, { x: 200, y: 285 }, "Bank", "service").doc;
    const block: PropData = { id: "block-1", kind: "building", x: 600, y: 270, width: 40, height: 30, rotationDegrees: 0, blockHeight: 8 };
    const busy: Document = {
      ...withPlace,
      props: [block],
      blockedAreas: [{ id: "lake", kind: "water", polygon: [{ x: 250, y: 310 }, { x: 350, y: 310 }, { x: 350, y: 380 }, { x: 250, y: 380 }] }],
    };
    const result = fillBuildings(busy).doc.props.filter((p) => p.id !== "block-1");
    expect(result.length).toBeGreaterThan(10);
    for (const part of result) {
      const reach = Math.min(part.width, part.height) / 2;
      expect(Math.hypot(part.x - 200, part.y - 285)).toBeGreaterThan(10 + reach * 0.9);
      expect(part.x > 250 && part.x < 350 && part.y > 310 && part.y < 380).toBe(false);
      expect(Math.abs(part.x - 600) < 20 && Math.abs(part.y - 270) < 15).toBe(false);
    }
  });

  it("gives the same Document back when there is no street, or only footpaths", () => {
    const empty = { ...emptyDocument(), size: { width: 800, height: 600 } };
    expect(fillBuildings(empty)).toEqual({ doc: empty, buildings: 0 });
    const paths = road(empty, [[100, 100], [600, 120]], "footpath");
    expect(fillBuildings(paths).doc).toBe(paths);
  });

  it("writes buildings the kit loads, and says how many were added", () => {
    const text = documentToText(filled.doc);
    const back = textToDocument(text, new Engine());
    if ("error" in back) throw new Error(back.error);
    expect(back.doc.props).toHaveLength(added.length);
    expect(buildingsAdded(1)).toBe("1 building added along the streets.");
    expect(buildingsAdded(12)).toBe("12 buildings added along the streets.");
  });
});

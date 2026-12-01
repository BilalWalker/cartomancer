import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { addNode, deleteItem, moveNode, reverseRoad, setRoad } from "../src/model/edit";
import { countersFromDocument } from "../src/model/ids";
import { addRoadPath } from "../src/model/junction";
import { MAX_FILE_CHARS, documentToText, textToDocument } from "../src/model/serialize";
import type { ImportNote } from "../src/model/serialize";
import type { Document, SnapResult } from "../src/model/types";
import { emptyDocument, smallDocument } from "./generators";

const SHIPPED = [
  { name: "city.map.json", path: "../../../apps/city-run/maps/city.map.json" },
  { name: "clinic.map.json", path: "../../../apps/room-finder/maps/clinic.map.json" },
];

function readShipped(path: string): string {
  return readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
}

function fileFields(doc: Document): unknown {
  return {
    nodes: doc.nodes,
    roads: doc.roads,
    places: doc.places,
    blockedAreas: doc.blockedAreas,
    props: doc.props,
    backgroundPicture: doc.backgroundPicture,
    style: doc.style,
  };
}

function importOk(text: string): { doc: Document; notes: ImportNote[] } {
  const r = textToDocument(text, new Engine());
  if ("error" in r) throw new Error(r.error);
  return r;
}

const polygon = [
  { x: 10, y: 10 },
  { x: 60, y: 10 },
  { x: 30, y: 50 },
];

/** A small Document that also has oneWay roads, an area, props, a picture and a style. */
const richDocument: fc.Arbitrary<Document> = fc
  .tuple(
    smallDocument,
    fc.array(fc.boolean(), { maxLength: 10 }),
    fc.constantFrom("mountain" as const, "water" as const, "wall" as const),
    fc.option(fc.record({ scale: fc.double({ min: 0.1, max: 4, noNaN: true }), opacity: fc.double({ min: 0, max: 1, noNaN: true }) }), {
      nil: undefined,
    }),
    fc.record({
      color: fc.constantFrom("#336699", "#aa5500", "#101010"),
      lineWidth: fc.integer({ min: 1, max: 6 }),
      dash: fc.option(fc.array(fc.integer({ min: 0, max: 9 }), { maxLength: 3 }), { nil: undefined }),
    }),
    fc.option(fc.integer({ min: 0, max: 40 }), { nil: undefined }),
  )
  .map(([base, oneWays, areaKind, picture, style, blockHeight]): Document => {
    const doc: Document = {
      ...base,
      roads: base.roads.map((r, i) => (oneWays[i] === undefined ? r : { ...r, oneWay: oneWays[i]! })),
      blockedAreas: [{ id: "a1", kind: areaKind, polygon }],
      props: [
        {
          id: "x1",
          kind: "tree",
          x: 20,
          y: 30,
          width: 6,
          height: 6,
          rotationDegrees: 15,
          ...(blockHeight !== undefined ? { blockHeight } : {}),
        },
      ],
      style: {
        colors: { road: style.color },
        lineStyles: { main: { width: style.lineWidth, ...(style.dash !== undefined ? { dash: style.dash } : {}) } },
      },
    };
    if (picture !== undefined) doc.backgroundPicture = { ref: "plan.png", ...picture };
    doc.counters = countersFromDocument(doc);
    return doc;
  });

describe("documentToText", () => {
  it("writes the kit's text: two-space indentation, final newline, same text twice", () => {
    const doc = emptyDocument();
    const text = documentToText(doc);
    expect(text.endsWith("\n")).toBe(true);
    expect(text).toContain('\n  "formatVersion": 1');
    expect(documentToText(doc)).toBe(text);
    expect(text).not.toContain("counters");
    expect(text).not.toContain("size");
  });
});

describe("shipped maps (Property 2: Shipped maps keep their content)", () => {
  /** **Validates: Requirements 10.7** */
  for (const { name, path } of SHIPPED) {
    it(`${name} imports and exports with the same parsed content`, () => {
      const original = readShipped(path);
      const { doc } = importOk(original);
      const written = documentToText(doc);
      expect(JSON.parse(written)).toEqual(JSON.parse(original));
      const same = written === original;
      console.log(`Byte comparison for ${name}: ${same ? "identical" : "not identical"} (original ${original.length} characters, written ${written.length}).`);
    });
  }
});

describe("textToDocument errors", () => {
  function expectPlainError(text: string): void {
    const r = textToDocument(text, new Engine());
    expect("doc" in r).toBe(false);
    if ("error" in r) {
      expect(r.error.length).toBeGreaterThan(0);
      expect(r.errors[0]).toBe(r.error);
    } else {
      throw new Error("expected an error");
    }
  }

  it("refuses text that is not JSON", () => expectPlainError("this is not a map"));

  it("refuses format version 2", () => {
    const parsed = JSON.parse(documentToText(emptyDocument())) as Record<string, unknown>;
    parsed["formatVersion"] = 2;
    expectPlainError(JSON.stringify(parsed));
  });

  it("refuses a file with a missing field", () => {
    const parsed = JSON.parse(documentToText(emptyDocument())) as Record<string, unknown>;
    delete parsed["places"];
    const r = textToDocument(JSON.stringify(parsed), new Engine());
    expect("error" in r && r.error.includes("places")).toBe(true);
  });

  it("refuses a text over the size limit before parsing", () => {
    const engine = new Engine();
    let loaded = false;
    const watching = {
      loadMap: (t: string) => {
        loaded = true;
        return engine.loadMap(t);
      },
      getMap: () => engine.getMap(),
    };
    const r = textToDocument("x".repeat(MAX_FILE_CHARS + 1), watching);
    expect("error" in r && r.error.includes("20 MB")).toBe(true);
    expect(loaded).toBe(false);
  });

  it("keeps the Engine's previous map when a load fails", () => {
    const engine = new Engine();
    importOkWith(engine, documentToText(emptyDocument()));
    const before = engine.getMapVersion();
    textToDocument("nope", engine);
    expect(engine.getMapVersion()).toBe(before);
  });
});

function importOkWith(engine: Engine, text: string): void {
  const r = textToDocument(text, engine);
  expect("doc" in r).toBe(true);
}

describe("textToDocument content", () => {
  it("gives a note for each field the format does not list, once per part", () => {
    const parsed = JSON.parse(documentToText(emptyDocument())) as Record<string, unknown>;
    parsed["author"] = "someone";
    parsed["nodes"] = [
      { id: "n1", x: 1, y: 1, label: "a" },
      { id: "n2", x: 2, y: 2, label: "b" },
    ];
    const { notes } = importOk(JSON.stringify(parsed));
    expect(notes).toEqual([
      { code: "unknown-field", where: "file", field: "author" },
      { code: "unknown-field", where: "nodes", field: "label" },
    ]);
  });

  it("gives no note for a file with only listed fields", () => {
    expect(importOk(documentToText(emptyDocument())).notes).toEqual([]);
  });

  it("keeps the style as it was", () => {
    const style = {
      colors: { road: "#112233", water: "#445566" },
      lineStyles: { main: { width: 3, dash: [4, 2] }, side: { width: 1 } },
    };
    const parsed = JSON.parse(documentToText(emptyDocument())) as Record<string, unknown>;
    parsed["style"] = style;
    const { doc } = importOk(JSON.stringify(parsed));
    expect(doc.style).toEqual(style);
    expect(JSON.parse(documentToText(doc)).style).toEqual(style);
  });

  it("derives the size and the counters", () => {
    const parsed = JSON.parse(documentToText(emptyDocument())) as Record<string, unknown>;
    parsed["nodes"] = [
      { id: "n7", x: 0, y: 0 },
      { id: "n8", x: 951, y: 20 },
    ];
    const { doc } = importOk(JSON.stringify(parsed));
    expect(doc.size).toEqual({ width: 1100, height: 600 });
    expect(doc.counters.node).toBe(9);
  });

  it("raises the size beyond 4000 only as far as needed and says so", () => {
    const parsed = JSON.parse(documentToText(emptyDocument())) as Record<string, unknown>;
    parsed["nodes"] = [{ id: "n1", x: 4500, y: 10 }];
    const { doc, notes } = importOk(JSON.stringify(parsed));
    expect(doc.size).toEqual({ width: 4600, height: 600 });
    expect(notes.some((n) => n.code === "size-raised")).toBe(true);
  });
});

describe("Property 1: Document round trip", () => {
  /** **Validates: Requirements 9.2, 10.2, 10.3** */
  it("importing the exported text gives the same file fields, counters and a stable text", () => {
    fc.assert(
      fc.property(richDocument, (doc) => {
        const text = documentToText(doc);
        const r = textToDocument(text, new Engine());
        if (!("doc" in r)) return false;
        expect(fileFields(r.doc)).toEqual(fileFields(doc));
        expect(r.doc.counters).toEqual(countersFromDocument(doc));
        expect(documentToText(r.doc)).toBe(text);
        return true;
      }),
      { numRuns: 100 },
    );
  });
});

describe("Property 3: What the maker writes loads", () => {
  /** **Validates: Requirements 9.1, 9.2, 8.2** */
  const step = fc.record({
    op: fc.constantFrom("addNode", "path", "move", "delNode", "delRoad", "setRoad", "reverse"),
    a: fc.nat(),
    x: fc.integer({ min: 0, max: 800 }),
    y: fc.integer({ min: 0, max: 600 }),
  });
  type Step = { op: string; a: number; x: number; y: number };

  function apply(doc: Document, s: Step): Document {
    const node = doc.nodes.length ? doc.nodes[s.a % doc.nodes.length]! : undefined;
    const road = doc.roads.length ? doc.roads[s.a % doc.roads.length]! : undefined;
    switch (s.op) {
      case "addNode":
        return addNode(doc, { x: s.x, y: s.y }).doc;
      case "path": {
        const snaps: SnapResult[] = [
          { kind: "free", point: { x: s.x, y: s.y } },
          { kind: "free", point: { x: (s.x + 97) % 800, y: (s.y + 53) % 600 } },
        ];
        const r = addRoadPath(doc, snaps, { kind: "side" });
        return "error" in r ? doc : r.doc;
      }
      case "move":
        return node ? moveNode(doc, node.id, { x: s.x, y: s.y }).doc : doc;
      case "delNode":
        return node ? deleteItem(doc, { type: "node", id: node.id }).doc : doc;
      case "delRoad":
        return road ? deleteItem(doc, { type: "road", id: road.id }).doc : doc;
      case "setRoad":
        return road ? setRoad(doc, road.id, { width: 1 + (s.x % 20), oneWay: s.y % 2 === 0 }).doc : doc;
      case "reverse":
        return road ? reverseRoad(doc, road.id).doc : doc;
      default:
        return doc;
    }
  }

  it("the Engine loads the text of any Document built by commands with no errors", () => {
    fc.assert(
      fc.property(richDocument, fc.array(step, { maxLength: 8 }), (start, steps) => {
        const doc = steps.reduce(apply, start);
        const result = new Engine().loadMap(documentToText(doc));
        return "map" in result;
      }),
      { numRuns: 100 },
    );
  });
});

describe("Property 16: Imported items fit the Work_Area_Size", () => {
  /** **Validates: Requirements 10.5** */
  it("every item lies inside the size, which is a multiple of 100 and no larger than needed", () => {
    fc.assert(
      fc.property(
        richDocument,
        fc.integer({ min: 0, max: 5000 }),
        fc.integer({ min: 0, max: 5000 }),
        (base, dx, dy) => {
          const doc: Document = {
            ...base,
            nodes: base.nodes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy })),
            places: base.places.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
            blockedAreas: base.blockedAreas.map((a) => ({
              ...a,
              polygon: a.polygon.map((v) => ({ x: v.x + dx, y: v.y + dy })),
            })),
          };
          const r = textToDocument(documentToText(doc), new Engine());
          if (!("doc" in r)) return false;
          const { size } = r.doc;
          const points = [
            ...r.doc.nodes,
            ...r.doc.places,
            ...r.doc.props,
            ...r.doc.blockedAreas.flatMap((a) => a.polygon),
          ];
          const maxX = Math.max(0, ...points.map((p) => p.x));
          const maxY = Math.max(0, ...points.map((p) => p.y));
          const fits = maxX + 50 <= size.width && maxY + 50 <= size.height;
          const hundreds = size.width % 100 === 0 && size.height % 100 === 0;
          const least =
            (size.width === 800 || size.width - 100 < maxX + 50) && (size.height === 600 || size.height - 100 < maxY + 50);
          const sizeNote = r.notes.some((n) => n.code === "size-raised");
          const noteOk = sizeNote === (size.width > 4000 || size.height > 4000);
          return fits && hundreds && least && size.width >= 800 && size.height >= 600 && noteOk;
        },
      ),
      { numRuns: 100 },
    );
  });
});

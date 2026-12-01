import { Engine } from "@kit/index.js";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  addPlace,
  deletePlace,
  movePlace,
  parsePlaceInput,
  PLACE_CATEGORIES,
  renamePlace,
  setPlaceCategory,
} from "../src/model/places";
import type { PlaceResult } from "../src/model/places";
import { documentToText } from "../src/model/serialize";
import type { Document } from "../src/model/types";
import { emptyDocument, smallDocument } from "./generators";

function ok(r: PlaceResult): Document {
  if ("error" in r) throw new Error(r.error);
  return r.doc;
}

function oneBank(): Document {
  return ok(addPlace(emptyDocument(), { x: 100, y: 120 }, "Bank", "service"));
}

describe("addPlace", () => {
  it("adds a Place with a new id and moves the counter on", () => {
    const doc = emptyDocument();
    const r = addPlace(doc, { x: 100, y: 120 }, "Bank", "service");
    if ("error" in r) throw new Error(r.error);
    expect(r.place).toEqual({ id: "p1", name: "Bank", category: "service", x: 100, y: 120 });
    expect(r.doc.places).toEqual([r.place]);
    expect(r.doc.counters.place).toBe(2);
    expect(doc.places).toEqual([]);
  });

  it("takes the spaces off the name and the category", () => {
    const place = ok(addPlace(emptyDocument(), { x: 1, y: 1 }, "  Bank  ", " shop ")).places[0]!;
    expect(place).toMatchObject({ name: "Bank", category: "shop" });
  });

  it("accepts the limits: 60 characters of name, 30 of category, any free text", () => {
    expect(ok(addPlace(emptyDocument(), { x: 1, y: 1 }, "n".repeat(60), "c".repeat(30))).places).toHaveLength(1);
    expect(ok(addPlace(emptyDocument(), { x: 1, y: 1 }, "A", "clinic wing")).places[0]!.category).toBe("clinic wing");
    for (const category of PLACE_CATEGORIES) expect(parsePlaceInput("A", category)).toEqual({ name: "A", category });
  });

  it("refuses a bad name or category with a code and the same Document", () => {
    const doc = oneBank();
    const cases: Array<[string, string, string]> = [
      ["", "shop", "name-empty"],
      ["   ", "shop", "name-empty"],
      ["n".repeat(61), "shop", "name-long"],
      ["A", "", "category-empty"],
      ["A", "  ", "category-empty"],
      ["A", "c".repeat(31), "category-long"],
    ];
    for (const [name, category, error] of cases) {
      const r = addPlace(doc, { x: 1, y: 1 }, name, category);
      expect(r, `${name}|${category}`).toEqual({ doc, error });
      expect(r.doc).toBe(doc);
    }
  });

  it("refuses a point that is not a number, and keeps a far point inside the area", () => {
    const doc = emptyDocument();
    expect(addPlace(doc, { x: Number.NaN, y: 1 }, "A", "shop")).toEqual({ doc, error: "bad-number" });
    const place = ok(addPlace(doc, { x: -50, y: 9999 }, "A", "shop")).places[0]!;
    expect(place).toMatchObject({ x: 0, y: doc.size.height });
  });

  it("keeps two Places with the same name", () => {
    const doc = ok(addPlace(oneBank(), { x: 5, y: 5 }, "Bank", "shop"));
    expect(doc.places.map((p) => p.name)).toEqual(["Bank", "Bank"]);
    expect(new Set(doc.places.map((p) => p.id)).size).toBe(2);
  });
});

describe("renamePlace, setPlaceCategory, movePlace, deletePlace", () => {
  it("renames and changes the category without touching the rest", () => {
    const doc = oneBank();
    const renamed = ok(renamePlace(doc, "p1", " Post office "));
    expect(renamed.places[0]).toEqual({ id: "p1", name: "Post office", category: "service", x: 100, y: 120 });
    const recategorised = ok(setPlaceCategory(renamed, "p1", "shop"));
    expect(recategorised.places[0]).toMatchObject({ name: "Post office", category: "shop" });
    expect(doc.places[0]!.name).toBe("Bank");
  });

  it("a bad name or category gives an error and the same Document", () => {
    const doc = oneBank();
    expect(renamePlace(doc, "p1", "  ")).toEqual({ doc, error: "name-empty" });
    expect(renamePlace(doc, "p1", "x".repeat(61)).doc).toBe(doc);
    expect(setPlaceCategory(doc, "p1", "").doc).toBe(doc);
    expect(setPlaceCategory(doc, "p1", "y".repeat(31))).toEqual({ doc, error: "category-long" });
  });

  it("the same text, or an unknown id, gives the same Document and no error", () => {
    const doc = oneBank();
    for (const r of [
      renamePlace(doc, "p1", "Bank"),
      renamePlace(doc, "zz", "Bank"),
      setPlaceCategory(doc, "p1", "service"),
      setPlaceCategory(doc, "zz", "shop"),
      movePlace(doc, "zz", { x: 1, y: 1 }),
      deletePlace(doc, "zz"),
    ]) {
      expect(r).toEqual({ doc });
      expect(r.doc).toBe(doc);
    }
  });

  it("moves a Place inside the area and refuses a number that is not finite", () => {
    const doc = oneBank();
    expect(ok(movePlace(doc, "p1", { x: 300, y: 40 })).places[0]).toMatchObject({ id: "p1", x: 300, y: 40, name: "Bank" });
    expect(ok(movePlace(doc, "p1", { x: 5000, y: -3 })).places[0]).toMatchObject({ x: doc.size.width, y: 0 });
    expect(movePlace(doc, "p1", { x: 1, y: Number.POSITIVE_INFINITY })).toEqual({ doc, error: "bad-number" });
  });

  it("deletes one Place and leaves the others", () => {
    const two = ok(addPlace(oneBank(), { x: 5, y: 5 }, "Shop", "shop"));
    expect(ok(deletePlace(two, "p1")).places.map((p) => p.id)).toEqual(["p2"]);
  });
});

// --- property: any sequence of Place commands leaves a Document the Engine loads ---

type Command =
  | { kind: "add"; x: number; y: number; name: string; category: string }
  | { kind: "rename"; pick: number; name: string }
  | { kind: "category"; pick: number; category: string }
  | { kind: "move"; pick: number; x: number; y: number }
  | { kind: "delete"; pick: number };

const names = fc.oneof(
  fc.string({ maxLength: 80 }),
  fc.constantFrom("", "   ", "Bank", " Clinic ", "n".repeat(60), "n".repeat(61)),
);
const categories = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc.constantFrom("", "  ", "shop", "home", "service", "room", "other", "c".repeat(30), "c".repeat(31)),
);
const coordinate = fc.oneof(fc.integer({ min: -100, max: 1000 }), fc.double({ noNaN: false }));
const pick = fc.nat({ max: 5 });

const commands: fc.Arbitrary<Command[]> = fc.array(
  fc.oneof(
    fc.record({ kind: fc.constant("add" as const), x: coordinate, y: coordinate, name: names, category: categories }),
    fc.record({ kind: fc.constant("rename" as const), pick, name: names }),
    fc.record({ kind: fc.constant("category" as const), pick, category: categories }),
    fc.record({ kind: fc.constant("move" as const), pick, x: coordinate, y: coordinate }),
    fc.record({ kind: fc.constant("delete" as const), pick }),
  ),
  { maxLength: 12 },
);

function apply(doc: Document, c: Command): PlaceResult {
  /** An existing id, or an unknown one when there is no Place yet. */
  const target = (n: number): string => (doc.places.length > 0 ? doc.places[n % doc.places.length]!.id : "none");
  switch (c.kind) {
    case "add":
      return addPlace(doc, { x: c.x, y: c.y }, c.name, c.category);
    case "rename":
      return renamePlace(doc, target(c.pick), c.name);
    case "category":
      return setPlaceCategory(doc, target(c.pick), c.category);
    case "move":
      return movePlace(doc, target(c.pick), { x: c.x, y: c.y });
    case "delete":
      return deletePlace(doc, target(c.pick));
  }
}

/**
 * Property 3 (what the maker writes loads), for the Place commands.
 * **Validates: Requirements 9.1, 11.2, 11.3**
 */
describe("Place commands keep the Document loadable", () => {
  it("any sequence of Place commands leaves a Document that the Engine loads", () => {
    fc.assert(
      fc.property(smallDocument, commands, (start, list) => {
        let doc = start;
        for (const command of list) {
          const result = apply(doc, command);
          if ("error" in result) expect(result.doc).toBe(doc);
          doc = result.doc;
          const loaded = new Engine().loadMap(documentToText(doc));
          expect("errors" in loaded ? loaded.errors.map((e) => e.message) : []).toEqual([]);
          const ids = doc.places.map((p) => p.id);
          expect(new Set(ids).size).toBe(ids.length);
          for (const p of doc.places) {
            expect(p.name).toBe(p.name.trim());
            expect(p.name.length).toBeGreaterThanOrEqual(1);
            expect(p.name.length).toBeLessThanOrEqual(60);
            expect(p.category.length).toBeGreaterThanOrEqual(1);
            expect(p.category.length).toBeLessThanOrEqual(30);
            expect(p.x).toBeGreaterThanOrEqual(0);
            expect(p.x).toBeLessThanOrEqual(doc.size.width);
            expect(p.y).toBeGreaterThanOrEqual(0);
            expect(p.y).toBeLessThanOrEqual(doc.size.height);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});

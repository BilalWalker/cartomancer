// The optional `shape` of a prop in the map file: tiers, roof and spire
// height are checked on load and written back by saveMap.

import { describe, expect, it } from "vitest";

import { Engine } from "../src/engine.js";
import { saveMap } from "../src/map-saver.js";
import { MAX_BUILDING_TIERS } from "../src/types.js";
import { smallTown } from "./views/helpers/small-town.js";

/** A map file text whose first prop is a tower with the given shape. */
function withShape(shape: unknown): string {
  const map = smallTown();
  const file = JSON.parse(saveMap(map)) as { props: Record<string, unknown>[] };
  file.props.unshift({ id: "tower", kind: "tower", x: 50, y: 50, width: 20, height: 20, rotationDegrees: 0, blockHeight: 20, shape });
  return JSON.stringify(file);
}

const messages = (text: string): string[] => {
  const result = new Engine().loadMap(text);
  return "errors" in result ? result.errors.map((e) => e.message) : [];
};

describe("a prop's shape in the map file", () => {
  it("loads tiers, a roof and a spire height, and saveMap writes them back", () => {
    const shape = { tiers: [{ inset: 4, height: 24 }, { inset: 0, height: 6 }], roof: "spire", spireHeight: 12 };
    const engine = new Engine();
    const result = engine.loadMap(withShape(shape));
    expect("errors" in result).toBe(false);
    const tower = engine.getMap()!.props.find((p) => p.id === "tower")!;
    expect(tower.shape).toEqual(shape);
    const again = JSON.parse(saveMap(engine.getMap()!)) as { props: { id: string; shape?: unknown }[] };
    expect(again.props.find((p) => p.id === "tower")!.shape).toEqual(shape);
    // A prop without a shape is written without one.
    expect(again.props.filter((p) => p.id !== "tower").every((p) => !("shape" in p))).toBe(true);
  });

  it("accepts an empty shape and each part alone", () => {
    for (const shape of [{}, { roof: "flat" }, { roof: "pitched" }, { tiers: [] }, { spireHeight: 3 }]) {
      expect(messages(withShape(shape)), JSON.stringify(shape)).toEqual([]);
    }
  });

  it("refuses a shape that is not an object, and bad tiers, roofs and spire heights, naming the field", () => {
    const cases: [unknown, string][] = [
      ["tall", "shape"],
      [{ tiers: "two" }, "tiers"],
      [{ tiers: [1] }, "tiers"],
      [{ tiers: [{ inset: -1, height: 4 }] }, "inset"],
      [{ tiers: [{ inset: 1, height: 0 }] }, "height"],
      [{ tiers: [{ inset: 1 }] }, "height"],
      [{ tiers: Array.from({ length: MAX_BUILDING_TIERS + 1 }, () => ({ inset: 0, height: 1 })) }, "tiers"],
      [{ roof: "dome" }, "roof"],
      [{ spireHeight: 0 }, "spireHeight"],
      [{ spireHeight: "high" }, "spireHeight"],
    ];
    for (const [shape, field] of cases) {
      const said = messages(withShape(shape));
      expect(said.length, JSON.stringify(shape)).toBeGreaterThan(0);
      expect(said.join(" "), JSON.stringify(shape)).toContain(field);
      expect(said.join(" "), JSON.stringify(shape)).toContain("tower");
    }
  });
});

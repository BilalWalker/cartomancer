import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { parseMap } from "@kit/map-loader.js";
import { saveMap } from "@kit/map-saver.js";
import { buildProps, CITY_SEED, layout } from "../src/city-layout.js";
import { cityMapText } from "../src/city-map-text.js";
import { buildMap } from "../src/map-builder.js";
import { palette } from "../src/palette.js";

const PROP_FIELDS = new Set(["id", "kind", "x", "y", "width", "height", "rotationDegrees", "blockHeight"]);

const writtenText = readFileSync(
  fileURLToPath(new URL("../maps/city.map.json", import.meta.url)),
  "utf8",
);

/** The map text for the town with the props of one seed. */
function textForSeed(seed: number): string {
  const file = buildMap({ ...layout, props: buildProps(seed) }, palette);
  return JSON.stringify(file, null, 2) + "\n";
}

function loaded(text: string) {
  const result = parseMap(text);
  if (!("map" in result)) throw new Error(result.errors.map((e) => e.message).join("; "));
  return result;
}

describe("city map with composite buildings", () => {
  it("is the text the script writes, and it loads with the unchanged loader", () => {
    expect(writtenText).toBe(cityMapText());
    const engine = new Engine();
    expect("errors" in engine.loadMap(writtenText)).toBe(false);
  });

  it("raises no notice beyond the ones the same roads and areas give without props", () => {
    const withBuildings = loaded(writtenText);
    const bare = loaded(JSON.stringify({ ...JSON.parse(writtenText), props: [] }));
    expect(withBuildings.notices).toEqual(bare.notices);
  });

  it("uses only existing prop fields and keeps ids unique", () => {
    const props = loaded(writtenText).map.props;
    expect(props.length).toBeGreaterThan(0);
    for (const prop of props) {
      for (const key of Object.keys(prop)) expect(PROP_FIELDS.has(key)).toBe(true);
    }
    expect(new Set(props.map((p) => p.id)).size).toBe(props.length);
  });

  it("builds the layout with City_Seed 1", () => {
    expect(CITY_SEED).toBe(1);
    expect(layout.props).toEqual(buildProps(1));
  });

  it("has composite buildings: some building ids have several parts", () => {
    const parts = new Map<string, number>();
    for (const p of layout.props) {
      const match = /^(building-\d+-\d+)-\d+$/.exec(p.id);
      if (match) parts.set(match[1] as string, (parts.get(match[1] as string) ?? 0) + 1);
    }
    expect([...parts.values()].some((n) => n >= 2)).toBe(true);
  });
});

describe("city map properties", () => {
  const seeds = fc.integer({ min: 0, max: 99 });

  /** **Validates: Requirements 1.4, 1.5** */
  it("Property 4: same seed gives byte-identical Map_File text", () => {
    fc.assert(
      fc.property(seeds, (seed) => textForSeed(seed) === textForSeed(seed)),
      { numRuns: 100 },
    );
    expect(cityMapText()).toBe(cityMapText());
  });

  /** **Validates: Requirements 1.9, 2.1** */
  it("Property 6: generated maps load cleanly, with the notices of the bare town", () => {
    const bare = loaded(JSON.stringify({ ...JSON.parse(cityMapText()), props: [] })).notices;
    fc.assert(
      fc.property(seeds, (seed) => {
        const result = parseMap(textForSeed(seed));
        return "map" in result && JSON.stringify(result.notices) === JSON.stringify(bare);
      }),
      { numRuns: 100 },
    );
  });

  /** **Validates: Requirements 2.2** */
  it("Property 7: generated props use only existing fields", () => {
    fc.assert(
      fc.property(seeds, (seed) =>
        buildProps(seed).every((p) => Object.keys(p).every((k) => PROP_FIELDS.has(k))),
      ),
      { numRuns: 100 },
    );
  });

  /** **Validates: Requirements 2.4** */
  it("round trip: load, save, load gives the same map", () => {
    fc.assert(
      fc.property(seeds, (seed) => {
        const first = loaded(textForSeed(seed)).map;
        const saved = saveMap(first);
        const second = loaded(saved).map;
        expect(second).toEqual(first);
        return saveMap(second) === saved;
      }),
      { numRuns: 100 },
    );
    const first = loaded(writtenText).map;
    expect(loaded(saveMap(first)).map).toEqual(first);
  });
});

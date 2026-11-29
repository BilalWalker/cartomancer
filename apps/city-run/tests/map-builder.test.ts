import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { BlockedAreaKind, MapFile, RoadKind } from "@kit/index.js";
import { layout } from "../src/city-layout.js";
import type { CityLayout } from "../src/city-layout.js";
import { buildMap } from "../src/map-builder.js";
import { palette } from "../src/palette.js";

/** Drop the fields the loader derives, keeping only the map file fields. */
function fileFields(map: MapFile): MapFile {
  const { formatVersion, nodes, roads, places, blockedAreas, props, style } = map;
  const out: MapFile = { formatVersion, nodes, roads, places, blockedAreas, props, style };
  if (map.backgroundPicture !== undefined) out.backgroundPicture = map.backgroundPicture;
  return out;
}

const kinds: RoadKind[] = ["main", "side", "footpath", "corridor"];

/** A small layout: nodes on a line with unique ids, roads between existing nodes. */
const layoutArbitrary: fc.Arbitrary<CityLayout> = fc
  .integer({ min: 2, max: 6 })
  .chain((count) =>
    fc.record({
      ys: fc.array(fc.integer({ min: 0, max: 200 }), { minLength: count, maxLength: count }),
      roads: fc.array(
        fc.record({
          a: fc.integer({ min: 0, max: count - 1 }),
          b: fc.integer({ min: 1, max: count - 1 }),
          width: fc.integer({ min: 1, max: 20 }),
          kind: fc.constantFrom(...kinds),
          oneWay: fc.option(fc.boolean(), { nil: undefined }),
        }),
        { maxLength: 8 },
      ),
      places: fc.array(
        fc.record({
          name: fc.string({ minLength: 1, maxLength: 12 }),
          category: fc.constantFrom("shop", "park", "depot"),
          x: fc.integer({ min: 0, max: 500 }),
          y: fc.integer({ min: 0, max: 200 }),
        }),
        { maxLength: 4 },
      ),
      areaKind: fc.option(fc.constantFrom<BlockedAreaKind>("mountain", "water", "wall"), {
        nil: undefined,
      }),
      props: fc.array(
        fc.record({
          kind: fc.constantFrom("tree", "house", "building"),
          x: fc.integer({ min: 0, max: 500 }),
          y: fc.integer({ min: 0, max: 200 }),
          width: fc.integer({ min: 1, max: 40 }),
          height: fc.integer({ min: 1, max: 40 }),
          rotationDegrees: fc.integer({ min: 0, max: 359 }),
          blockHeight: fc.option(fc.integer({ min: 0, max: 30 }), { nil: undefined }),
        }),
        { maxLength: 4 },
      ),
    }),
  )
  .map((g): CityLayout => {
    const nodes = g.ys.map((y, i) => ({ id: `n${i}`, x: i * 100, y }));
    const roads = g.roads
      .filter((r) => r.a !== r.b)
      .map((r, i) => ({
        id: `r${i}`,
        fromNodeId: `n${r.a}`,
        toNodeId: `n${r.b}`,
        width: r.width,
        kind: r.kind,
        ...(r.oneWay !== undefined ? { oneWay: r.oneWay } : {}),
      }));
    const places = g.places.map((p, i) => ({ id: `p${i}`, ...p }));
    const blockedAreas =
      g.areaKind === undefined
        ? []
        : [
            {
              id: "a0",
              kind: g.areaKind,
              polygon: [
                { x: 700, y: 0 },
                { x: 800, y: 0 },
                { x: 750, y: 100 },
              ],
            },
          ];
    const props = g.props.map((p, i) => {
      const { blockHeight, ...rest } = p;
      return { id: `q${i}`, ...rest, ...(blockHeight !== undefined ? { blockHeight } : {}) };
    });
    return { nodes, roads, places, blockedAreas, props };
  });

describe("map builder", () => {
  it("builds a map the engine loads without errors", () => {
    const engine = new Engine();
    const result = engine.loadMap(JSON.stringify(buildMap(layout, palette)));
    expect("errors" in result).toBe(false);
  });

  it("copies the palette colors and line styles, and no HUD colours", () => {
    const map = buildMap(layout, palette);
    expect(map.formatVersion).toBe(1);
    expect(map.style.colors).toEqual(palette.colors);
    expect(map.style.lineStyles).toEqual(palette.lineStyles);
    expect(JSON.stringify(map)).not.toContain(palette.hud["page"]);
    expect(Object.keys(map.style)).toEqual(["colors", "lineStyles"]);
  });

  it("carries the layout data unchanged", () => {
    const map = buildMap(layout, palette);
    expect(map.nodes).toEqual(layout.nodes);
    expect(map.roads).toEqual(layout.roads);
    expect(map.places).toEqual(layout.places);
    expect(map.blockedAreas).toEqual(layout.blockedAreas);
    expect(map.props).toEqual(layout.props);
  });

  // Feature: city-run, Property 1: Map round trip
  // **Validates: Requirements 1.7, 1.9, 7.2**
  it("JSON then loadMap gives the same map for generated layouts", () => {
    fc.assert(
      fc.property(layoutArbitrary, (generated) => {
        const built = buildMap(generated, palette);
        const engine = new Engine();
        const result = engine.loadMap(JSON.stringify(built));
        if ("errors" in result) {
          throw new Error(`load failed: ${JSON.stringify(result.errors)}`);
        }
        const loaded = engine.getMap();
        expect(loaded).toBeDefined();
        expect(fileFields(loaded as MapFile)).toEqual(built);
      }),
      { numRuns: 100 },
    );
  });
});

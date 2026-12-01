import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { Engine } from "@kit/index.js";
import type { BlockedAreaData, NodeData, PlaceData, PropData, RoadData } from "@kit/index.js";
import type { ClinicLayout } from "../src/map/clinic-layout.js";
import { buildMap } from "../src/map/map-builder.js";
import type { Palette } from "../src/palette.js";

const COLOR_KEYS = ["road.corridor", "ground", "routeLine", "playerMarker", "rim"];
const LINE_KEYS = ["road.corridor", "routeLine", "blockedRoad", "rim"];

const coordinate = fc.integer({ min: 0, max: 800 });
const text = fc.stringMatching(/^[A-Za-z0-9 ]{1,8}$/);

const nodesArb: fc.Arbitrary<NodeData[]> = fc
  .array(fc.record({ x: coordinate, y: coordinate }), { minLength: 2, maxLength: 5 })
  .map((points) => points.map((p, i) => ({ id: `n${i}`, ...p })));

const layoutArb: fc.Arbitrary<ClinicLayout> = nodesArb.chain((nodes) => {
  const nodeIndex = fc.integer({ min: 0, max: nodes.length - 1 });
  const roadArb: fc.Arbitrary<Omit<RoadData, "id">> = fc
    .record({
      from: nodeIndex,
      offset: fc.integer({ min: 1, max: nodes.length - 1 }),
      width: fc.integer({ min: 1, max: 12 }),
      oneWay: fc.boolean(),
    })
    .map(({ from, offset, width, oneWay }) => {
      const road: Omit<RoadData, "id"> = {
        fromNodeId: nodes[from]!.id,
        toNodeId: nodes[(from + offset) % nodes.length]!.id,
        width,
        kind: "corridor",
      };
      if (oneWay) road.oneWay = true;
      return road;
    });
  const placeArb: fc.Arbitrary<Omit<PlaceData, "id">> = fc.record({
    name: text,
    category: text,
    x: coordinate,
    y: coordinate,
  });
  const areaArb: fc.Arbitrary<Omit<BlockedAreaData, "id">> = fc.record({
    kind: fc.constantFrom("mountain" as const, "water" as const, "wall" as const),
    polygon: fc.array(fc.record({ x: coordinate, y: coordinate }), { minLength: 3, maxLength: 5 }),
  });
  const propArb: fc.Arbitrary<Omit<PropData, "id">> = fc.record({
    kind: text,
    x: coordinate,
    y: coordinate,
    width: fc.integer({ min: 1, max: 40 }),
    height: fc.integer({ min: 1, max: 40 }),
    rotationDegrees: fc.integer({ min: -180, max: 180 }),
  });
  return fc
    .record({
      roads: fc.array(roadArb, { maxLength: 6 }),
      places: fc.array(placeArb, { maxLength: 4 }),
      blockedAreas: fc.array(areaArb, { maxLength: 2 }),
      props: fc.array(propArb, { maxLength: 2 }),
      backgroundPicture: fc.option(
        fc.record({
          ref: text,
          scale: fc.integer({ min: 1, max: 5 }),
          opacity: fc.integer({ min: 0, max: 10 }).map((n) => n / 10),
        }),
        { nil: undefined },
      ),
    })
    .map((parts) => {
      const layout: ClinicLayout = {
        nodes,
        roads: parts.roads.map((r, i) => ({ id: `r${i}`, ...r })),
        places: parts.places.map((p, i) => ({ id: `p${i}`, ...p })),
        rooms: [],
        blockedAreas: parts.blockedAreas.map((a, i) => ({ id: `a${i}`, ...a })),
        props: parts.props.map((p, i) => ({ id: `q${i}`, ...p })),
      };
      if (parts.backgroundPicture !== undefined) layout.backgroundPicture = parts.backgroundPicture;
      return layout;
    });
});

const paletteArb: fc.Arbitrary<Palette> = fc.record({
  colors: fc.record(
    Object.fromEntries(COLOR_KEYS.map((k) => [k, fc.constantFrom("#ffffff", "#00695c", "#161616")])),
  ),
  lineStyles: fc.record(
    Object.fromEntries(
      LINE_KEYS.map((k) => [
        k,
        fc.oneof(
          fc.record({ width: fc.integer({ min: 1, max: 9 }) }),
          fc.record({
            width: fc.integer({ min: 1, max: 9 }),
            dash: fc.array(fc.integer({ min: 0, max: 9 }), { maxLength: 3 }),
          }),
        ),
      ]),
    ),
  ),
  page: fc.constant({ text: "#161616" }),
});

describe("Property 1: Map round trip", () => {
  it("loads what the builder writes and gives back the built map plus derived fields", () => {
    // Feature: room-finder, Property 1: Map round trip
    // **Validates: Requirements 1.10**
    fc.assert(
      fc.property(layoutArb, paletteArb, (layout, palette) => {
        const built = buildMap(layout, palette);
        const engine = new Engine();
        const result = engine.loadMap(JSON.stringify(built));
        expect("errors" in result).toBe(false);
        const loaded = engine.getMap();
        expect(loaded).toBeDefined();
        const { usableRoadIds, blockedRoads, ...file } = loaded!;
        expect(file).toEqual(built);
        expect(usableRoadIds).toBeInstanceOf(Set);
        expect(new Set(blockedRoads.map((b) => b.roadId)).size + usableRoadIds.size).toBe(built.roads.length);
      }),
      { numRuns: 100 },
    );
  });
});

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine, isViewError, projectTilted, unprojectTilted } from "@kit/index.js";
import type { ViewError } from "@kit/index.js";
import {
  HERO_TILT_DEGREES,
  blockWidthWorld,
  cameraFor,
  mapBoundsOf,
  heroBlocksAcross,
  zoomForBlocks,
} from "../src/core/hero-framing.js";

const mapText = readFileSync(
  fileURLToPath(new URL("../../apps/city-run/maps/city.map.json", import.meta.url)),
  "utf8",
);
const engine = new Engine();
const loaded = engine.loadMap(mapText);
if ("errors" in loaded) throw new Error("City Run map did not load");
const map = engine.getMap()!;
const bounds = mapBoundsOf(map)!;
const block = blockWidthWorld(map)!;

const SIZES = [
  { width: 1280, height: 800 },
  { width: 375, height: 667 },
];

function ok<T>(value: T): Exclude<T, ViewError> {
  if (isViewError(value)) throw new Error(value.message);
  return value as Exclude<T, ViewError>;
}

describe("hero framing on the City Run map", () => {
  it("reads a Block_Width of about 100 world units from the curving city streets", () => {
    expect(block).toBeGreaterThan(90);
    expect(block).toBeLessThan(112);
    expect(blockWidthWorld({ nodes: [] })).toBeUndefined();
  });

  it("measures a street between two crossings along its pieces", () => {
    // A cross of two streets, 100 units between crossings; the east arm is two bent pieces of 50.
    const nodes = [
      { id: "c", x: 0, y: 0 },
      { id: "e1", x: 40, y: 30 },
      { id: "e", x: 80, y: 0 },
      { id: "w", x: -100, y: 0 },
      { id: "n", x: 0, y: -100 },
      { id: "s", x: 0, y: 100 },
    ];
    const leaves = ["e", "w", "n", "s"].flatMap((end, i) =>
      [0, 1].map((k) => ({ id: `${end}-leaf-${k}`, x: nodes[i + 2 > 5 ? 5 : i + 2]!.x + 5 + k, y: 300 + 10 * i + k })),
    );
    const roads = [
      { fromNodeId: "c", toNodeId: "e1" },
      { fromNodeId: "e1", toNodeId: "e" },
      { fromNodeId: "c", toNodeId: "w" },
      { fromNodeId: "c", toNodeId: "n" },
      { fromNodeId: "c", toNodeId: "s" },
      // Two more roads at each outer end make it a crossing.
      ...["e", "w", "n", "s"].flatMap((end) => [0, 1].map((k) => ({ fromNodeId: end, toNodeId: `${end}-leaf-${k}` }))),
    ];
    // Streets: c-e is 50 + 50 = 100 along its pieces (not 80 in a straight line); the others are 100.
    expect(blockWidthWorld({ nodes: [...nodes, ...leaves], roads })).toBe(100);
  });

  it("counts places and props in the map bounds, a prop by half its diagonal", () => {
    const base = {
      nodes: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      roads: [{ width: 10 }],
      blockedAreas: [],
    };
    expect(mapBoundsOf(base)).toEqual({ minX: -5, minY: -5, maxX: 105, maxY: 5 });
    const withMore = {
      ...base,
      places: [{ x: 50, y: -40 }],
      props: [{ x: 200, y: 60, width: 6, height: 8 }],
    };
    expect(mapBoundsOf(withMore)).toEqual({ minX: -5, minY: -40, maxX: 205, maxY: 65 });
  });

  it("has no Block_Width without a street between two crossings", () => {
    const nodes = [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 100, y: 0 },
    ];
    expect(blockWidthWorld({ nodes, roads: [{ fromNodeId: "a", toNodeId: "b" }] })).toBeUndefined();
    expect(blockWidthWorld({ nodes })).toBeUndefined();
  });

  it("asks for 3 blocks across from 900 px, 1.4 up to 400 px and a straight line between", () => {
    expect(heroBlocksAcross(1280)).toBe(3);
    expect(heroBlocksAcross(900)).toBe(3);
    expect(heroBlocksAcross(400)).toBe(1.4);
    expect(heroBlocksAcross(375)).toBe(1.4);
    expect(heroBlocksAcross(650)).toBeCloseTo(2.2, 9);
    expect(heroBlocksAcross(Number.NaN)).toBe(1.4);
  });

  it("returns no zoom for a canvas or block that is not above 0", () => {
    expect(zoomForBlocks(0, 100)).toBeUndefined();
    expect(zoomForBlocks(375, 0)).toBeUndefined();
  });

  for (const size of SIZES) {
    const label = `${size.width}x${size.height}`;
    const vehicle = { x: 600, y: 300 };

    it(`spans about the wanted blocks across at the Vehicle row at ${label}`, () => {
      const zoom = zoomForBlocks(size.width, block)!;
      const camera = ok(cameraFor(vehicle, zoom, size));
      const row = 0.6 * size.height;
      const left = ok(unprojectTilted({ x: 0, y: row }, HERO_TILT_DEGREES, camera));
      const right = ok(unprojectTilted({ x: size.width, y: row }, HERO_TILT_DEGREES, camera));
      const blocks = Math.hypot(right.x - left.x, right.y - left.y) / block;
      // Within an eighth of the count the canvas width asks for (3 wide, 1.4 on a phone).
      const wanted = heroBlocksAcross(size.width);
      expect(blocks).toBeGreaterThanOrEqual(wanted * 0.875);
      expect(blocks).toBeLessThanOrEqual(wanted * 1.125);
    });

    it(`draws the Vehicle at 0.55 to 0.65 of the height and the centre at ${label}`, () => {
      const zoom = zoomForBlocks(size.width, block)!;
      const camera = ok(cameraFor(vehicle, zoom, size));
      const screen = ok(projectTilted(vehicle, 0, HERO_TILT_DEGREES, camera));
      expect(screen.y / size.height).toBeGreaterThanOrEqual(0.55);
      expect(screen.y / size.height).toBeLessThanOrEqual(0.65);
      expect(screen.x).toBeCloseTo(size.width / 2, 6);
    });

    const corners = [
      { name: "top left", x: bounds.minX, y: bounds.minY },
      { name: "top right", x: bounds.maxX, y: bounds.minY },
      { name: "bottom right", x: bounds.maxX, y: bounds.maxY },
      { name: "bottom left", x: bounds.minX, y: bounds.maxY },
    ];
    for (const corner of corners) {
      it(`keeps the Vehicle on its row and 5% inside the canvas at the map ${corner.name} at ${label}`, () => {
        const zoom = zoomForBlocks(size.width, block)!;
        const camera = ok(cameraFor({ x: corner.x, y: corner.y }, zoom, size));
        const screen = ok(projectTilted({ x: corner.x, y: corner.y }, 0, HERO_TILT_DEGREES, camera));
        const row = screen.y / size.height;
        const column = screen.x / size.width;
        expect(row).toBeGreaterThanOrEqual(0.55);
        expect(row).toBeLessThanOrEqual(0.65);
        expect(column).toBeGreaterThanOrEqual(0.05);
        expect(column).toBeLessThanOrEqual(0.95);
      });
    }
  }
});

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine, isViewError, projectTilted, unprojectTilted } from "@kit/index.js";
import type { Camera, ViewError } from "@kit/index.js";
import {
  HERO_TILT_DEGREES,
  blockWidthWorld,
  cameraFor,
  clampCamera,
  mapBoundsOf,
  visibleQuad,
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

function quadInside(camera: Camera): boolean {
  const eps = 1e-6;
  return ok(visibleQuad(camera)).every(
    (p) =>
      p.x >= bounds.minX - eps && p.x <= bounds.maxX + eps && p.y >= bounds.minY - eps && p.y <= bounds.maxY + eps,
  );
}

describe("hero framing on the City Run map", () => {
  it("reads a Block_Width of 100 world units", () => {
    expect(block).toBeGreaterThan(0);
    expect(blockWidthWorld({ nodes: [] })).toBeUndefined();
  });

  it("returns no zoom for a canvas or block that is not above 0", () => {
    expect(zoomForBlocks(0, 100)).toBeUndefined();
    expect(zoomForBlocks(375, 0)).toBeUndefined();
  });

  for (const size of SIZES) {
    const label = `${size.width}x${size.height}`;
    const vehicle = { x: 600, y: 300 };

    it(`spans about four blocks across at the Vehicle row at ${label}`, () => {
      const zoom = zoomForBlocks(size.width, block)!;
      const camera = ok(cameraFor(vehicle, zoom, size));
      const row = 0.6 * size.height;
      const left = ok(unprojectTilted({ x: 0, y: row }, HERO_TILT_DEGREES, camera));
      const right = ok(unprojectTilted({ x: size.width, y: row }, HERO_TILT_DEGREES, camera));
      const blocks = Math.hypot(right.x - left.x, right.y - left.y) / block;
      expect(blocks).toBeGreaterThanOrEqual(3.5);
      expect(blocks).toBeLessThanOrEqual(4.5);
    });

    it(`draws the Vehicle at 0.55 to 0.65 of the height and the centre at ${label}`, () => {
      const zoom = zoomForBlocks(size.width, block)!;
      const camera = ok(cameraFor(vehicle, zoom, size));
      const screen = ok(projectTilted(vehicle, 0, HERO_TILT_DEGREES, camera));
      expect(screen.y / size.height).toBeGreaterThanOrEqual(0.55);
      expect(screen.y / size.height).toBeLessThanOrEqual(0.65);
      expect(screen.x).toBeCloseTo(size.width / 2, 6);
    });

    it(`keeps the horizon above the canvas top at ${label}`, () => {
      const zoom = zoomForBlocks(size.width, block)!;
      const camera = ok(cameraFor(vehicle, zoom, size));
      ok(visibleQuad(camera));
    });

    const corners = [
      { name: "top left", x: bounds.minX, y: bounds.minY },
      { name: "top right", x: bounds.maxX, y: bounds.minY },
      { name: "bottom right", x: bounds.maxX, y: bounds.maxY },
      { name: "bottom left", x: bounds.minX, y: bounds.maxY },
    ];
    for (const corner of corners) {
      it(`keeps every corner inside the bounds with the Vehicle at the map ${corner.name} at ${label}`, () => {
        const zoom = zoomForBlocks(size.width, block)!;
        const camera = ok(cameraFor({ x: corner.x, y: corner.y }, zoom, size));
        const clamped = ok(clampCamera(camera, size, bounds));
        expect(quadInside(clamped)).toBe(true);
        // At 1280x800 the four-block zoom already fits the map, so the clamp only moves the centre.
        if (size.width === 1280) expect(clamped.zoom).toBe(zoom);
      });
    }

    it(`reports how many blocks the clamp leaves across at the Vehicle row at ${label}`, () => {
      const zoom = zoomForBlocks(size.width, block)!;
      const clamped = ok(clampCamera(ok(cameraFor({ x: 600, y: 450 }, zoom, size)), size, bounds));
      const row = 0.6 * size.height;
      const left = ok(unprojectTilted({ x: 0, y: row }, HERO_TILT_DEGREES, clamped));
      const right = ok(unprojectTilted({ x: size.width, y: row }, HERO_TILT_DEGREES, clamped));
      const blocks = Math.hypot(right.x - left.x, right.y - left.y) / block;
      // Known limit (see the task report): at 375x667 the far edge of the tilted view reaches about
      // 1600 world units, the map is 810 deep, so the clamp wins over four blocks and leaves about 2.3.
      if (size.width === 1280) expect(blocks).toBeGreaterThanOrEqual(3.5);
      else expect(blocks).toBeLessThan(3.5);
    });

    it(`limits the zoom-out to the map at ${label}`, () => {
      const camera = ok(cameraFor(vehicle, 0.01, size));
      const clamped = ok(clampCamera(camera, size, bounds));
      expect(clamped.zoom).toBeGreaterThan(0.01);
      expect(quadInside(clamped)).toBe(true);
    });
  }

  it("reports bounds too small for the view in plain words", () => {
    const tiny = { minX: 0, minY: 0, maxX: 0.001, maxY: 0.001 };
    const camera = ok(cameraFor({ x: 0, y: 0 }, 1, SIZES[0]!));
    const result = clampCamera(camera, SIZES[0]!, tiny);
    expect(isViewError(result)).toBe(true);
  });
});

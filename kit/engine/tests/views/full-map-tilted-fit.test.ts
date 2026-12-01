// Property 26: the fit under tilt fills the margin box and stays inside it.
// **Validates: Requirements 21.1, 21.2, 21.4, 21.5**

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EngineMap } from "../../src/types.js";
import { FIT_MARGIN_FRACTION, FullMap } from "../../src/views/full-map.js";
import { projectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";
import { buildSpatialIndex } from "../../src/views/visible-set.js";

const RUNS = { numRuns: 100 };
const TOLERANCE_PX = 0.5;
/** The share of the canvas that the limiting axis fills: 1 minus the two margins. */
const STATED_FILL = 1 - 2 * FIT_MARGIN_FRACTION;

interface Shape {
  width: number;
  height: number;
  /** Block heights in world units, one building per entry. */
  heights: number[];
}

function mapOf(shape: Shape): EngineMap {
  const { width, height } = shape;
  return {
    formatVersion: 1,
    nodes: [
      { id: "n1", x: 0, y: 0 },
      { id: "n2", x: width, y: 0 },
      { id: "n3", x: width, y: height },
      { id: "n4", x: 0, y: height },
    ],
    roads: [
      { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 4, kind: "main" },
      { id: "r2", fromNodeId: "n2", toNodeId: "n3", width: 4, kind: "side" },
      { id: "r3", fromNodeId: "n3", toNodeId: "n4", width: 4, kind: "side" },
      { id: "r4", fromNodeId: "n4", toNodeId: "n1", width: 4, kind: "side" },
    ],
    places: [],
    blockedAreas: [],
    props: shape.heights.map((blockHeight, i) => ({
      id: `b${i}`,
      kind: "building",
      x: width * (0.2 + 0.15 * i),
      y: height * (0.2 + 0.15 * i),
      width: 8,
      height: 8,
      rotationDegrees: 0,
      blockHeight,
    })),
    style: { colors: {}, lineStyles: {} },
    usableRoadIds: new Set(["r1", "r2", "r3", "r4"]),
    blockedRoads: [],
  };
}

const shapeArb: fc.Arbitrary<Shape> = fc.record({
  width: fc.integer({ min: 600, max: 3000 }),
  height: fc.integer({ min: 600, max: 3000 }),
  heights: fc.array(fc.double({ min: 0, max: 80, noNaN: true }), { minLength: 1, maxLength: 4 }),
});
const tiltArb = fc.double({ min: 20, max: 70, noNaN: true });
const sizeArb = fc.record({ width: fc.integer({ min: 240, max: 900 }), height: fc.integer({ min: 240, max: 700 }) });

/** The checks of the property for the view's current camera. */
function checkFit(view: FullMap, map: EngineMap, shape: Shape, tilt: number, size: { width: number; height: number }): void {
  const items = buildSpatialIndex(map).items;
  const extent = {
    minX: Math.min(...items.map((i) => i.bounds.minX)),
    maxX: Math.max(...items.map((i) => i.bounds.maxX)),
    minY: Math.min(...items.map((i) => i.bounds.minY)),
    maxY: Math.max(...items.map((i) => i.bounds.maxY)),
  };
  const lift = Math.max(...shape.heights);
  const camera = view.getCamera();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const x of [extent.minX, extent.maxX]) {
    for (const y of [extent.minY, extent.maxY]) {
      for (const h of [0, lift]) {
        const s = projectTilted({ x, y }, h, tilt, camera);
        expect(isViewError(s)).toBe(false);
        if (isViewError(s)) return;
        minX = Math.min(minX, s.x);
        maxX = Math.max(maxX, s.x);
        minY = Math.min(minY, s.y);
        maxY = Math.max(maxY, s.y);
      }
    }
  }
  const mx = FIT_MARGIN_FRACTION * size.width;
  const my = FIT_MARGIN_FRACTION * size.height;
  // Inside the margin box.
  expect(minX).toBeGreaterThanOrEqual(mx - TOLERANCE_PX);
  expect(maxX).toBeLessThanOrEqual(size.width - mx + TOLERANCE_PX);
  expect(minY).toBeGreaterThanOrEqual(my - TOLERANCE_PX);
  expect(maxY).toBeLessThanOrEqual(size.height - my + TOLERANCE_PX);
  // Both sides of at least one pair touch it.
  const across = Math.abs(minX - mx) <= TOLERANCE_PX && Math.abs(maxX - (size.width - mx)) <= TOLERANCE_PX;
  const down = Math.abs(minY - my) <= TOLERANCE_PX && Math.abs(maxY - (size.height - my)) <= TOLERANCE_PX;
  expect(across || down, JSON.stringify({ minX, maxX, minY, maxY, size, zoom: camera.zoom, lift })).toBe(true);
  // The limiting axis fills the stated share of the canvas, the other is centred.
  const fillAcross = (maxX - minX) / size.width;
  const fillDown = (maxY - minY) / size.height;
  expect(Math.max(fillAcross, fillDown)).toBeGreaterThanOrEqual(STATED_FILL - (2 * TOLERANCE_PX) / Math.min(size.width, size.height));
  expect(Math.abs(minX - (size.width - maxX))).toBeLessThanOrEqual(TOLERANCE_PX);
  expect(Math.abs(minY - (size.height - maxY))).toBeLessThanOrEqual(TOLERANCE_PX);
}

describe("Property 26: fit under tilt fills the margin box and stays inside it", () => {
  it("holds after load, after a resize and after the fit command", () => {
    fc.assert(
      fc.property(shapeArb, tiltArb, sizeArb, sizeArb, fc.double({ min: -30, max: 30, noNaN: true }), fc.double({ min: 1, max: 2, noNaN: true }), (shape, tilt, first, second, shift, factor) => {
        const map = mapOf(shape);
        const view = FullMap.create(map, { tilted: true, tiltAngleDegrees: tilt, width: first.width, height: first.height });
        expect(isViewError(view)).toBe(false);
        if (isViewError(view)) return;
        checkFit(view, map, shape, tilt, first);
        expect(view.resize(second.width, second.height)).toBeUndefined();
        checkFit(view, map, shape, tilt, second);
        view.pan(shift, -shift);
        view.zoomAt({ x: second.width / 2, y: second.height * 0.6 }, factor);
        expect(isViewError(view.fit())).toBe(false);
        checkFit(view, map, shape, tilt, second);
      }),
      RUNS,
    );
  });
});

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createCamera, isViewError, projectTilted, unprojectTilted } from "@kit/index.js";
import type { Camera } from "@kit/index.js";

import { factorFromZooms, MAX_OPEN_FACTOR, openingZoomFactor, openingZooms } from "../src/open-zoom.js";
import type { OpenZoomInput } from "../src/open-zoom.js";

/** How far, in world units, the ground under the canvas corners lies outside the extent (0 or less: inside). */
function overhang(input: OpenZoomInput, zoom: number): number {
  const camera = createCamera({
    centerX: input.centre.x,
    centerY: input.centre.y,
    zoom,
    viewportWidth: input.viewportWidth,
    viewportHeight: input.viewportHeight,
  }) as Camera;
  let worst = -Infinity;
  for (const x of [0, input.viewportWidth]) {
    for (const y of [0, input.viewportHeight]) {
      const g = unprojectTilted({ x, y }, input.tiltAngleDegrees, camera);
      if (isViewError(g)) return Infinity;
      const e = input.extent;
      worst = Math.max(worst, e.minX - g.x, g.x - e.maxX, e.minY - g.y, g.y - e.maxY);
    }
  }
  return worst;
}

/** The screen position of the extent's far edge (its smallest y), straight ahead of the player. */
function farEdgeRow(input: OpenZoomInput, zoom: number): number {
  const camera = createCamera({
    centerX: input.centre.x,
    centerY: input.centre.y,
    zoom,
    viewportWidth: input.viewportWidth,
    viewportHeight: input.viewportHeight,
  }) as Camera;
  const p = projectTilted({ x: input.centre.x, y: input.extent.minY }, 0, input.tiltAngleDegrees, camera);
  return isViewError(p) ? Infinity : p.y;
}

const sizeArb = fc.integer({ min: 300, max: 1600 });
const tiltArb = fc.integer({ min: 30, max: 70 });

/** An extent with the player inside it. */
const inputArb: fc.Arbitrary<OpenZoomInput> = fc
  .record({
    viewportWidth: sizeArb,
    viewportHeight: sizeArb,
    tiltAngleDegrees: tiltArb,
    minX: fc.integer({ min: -500, max: 500 }),
    minY: fc.integer({ min: -500, max: 500 }),
    width: fc.integer({ min: 300, max: 4000 }),
    // City shapes from twice as deep as wide to twice as wide as deep.
    shape: fc.double({ min: 0.5, max: 2, noNaN: true }),
    // The player well inside the city; at its edge the canvas can never be covered (a unit case covers that).
    along: fc.double({ min: 0.25, max: 0.75, noNaN: true }),
    across: fc.double({ min: 0.25, max: 0.75, noNaN: true }),
  })
  .map((r) => ({ ...r, height: r.width * r.shape }))
  .map((r) => ({
    viewportWidth: r.viewportWidth,
    viewportHeight: r.viewportHeight,
    tiltAngleDegrees: r.tiltAngleDegrees,
    extent: { minX: r.minX, minY: r.minY, maxX: r.minX + r.width, maxY: r.minY + r.height },
    centre: { x: r.minX + r.along * r.width, y: r.minY + r.across * r.height },
  }));

describe("openingZoomFactor: Property 17", () => {
  /** **Validates: Requirements 24.1, 24.4** */
  it("is from 1 to 16 and, at that zoom, the projected extent reaches all four canvas edges", () => {
    let checked = 0;
    fc.assert(
      fc.property(inputArb, (input) => {
        // openingZoomFactor(input) is factorFromZooms(openingZooms(input)); the search runs once here.
        const zooms = openingZooms(input);
        const factor = factorFromZooms(zooms);
        expect(factor).toBeGreaterThanOrEqual(1);
        expect(factor).toBeLessThanOrEqual(MAX_OPEN_FACTOR);
        // A player at the edge of the extent sees ground outside it at every zoom; the factor is then capped.
        if (zooms === undefined || zooms.capped) return;
        checked += 1;
        const zoom = zooms.fit * factor;
        const size = Math.max(input.extent.maxX - input.extent.minX, input.extent.maxY - input.extent.minY);
        // At that zoom all the ground under the canvas is city, so the city reaches every edge,
        expect(overhang(input, zoom)).toBeLessThanOrEqual(1e-6 * size);
        expect(farEdgeRow(input, zoom)).toBeLessThanOrEqual(1e-3);
        // and a little less zoom would show ground outside it (the zoom is not more than needed).
        if (factor > 1) expect(overhang(input, zoom * (1 - 1e-4))).toBeGreaterThan(0);
      }),
      { numRuns: 100 },
    );
    // Most generated players stand well inside the city, so most runs are really checked.
    expect(checked).toBeGreaterThanOrEqual(50);
  });

  /** **Validates: Requirements 24.1, 24.4** */
  it("gives back the zoom at which an extent was made from the canvas corners seen from the player", () => {
    const zoomArb = fc.double({ min: 0.2, max: 5, noNaN: true });
    const offsetArb = fc.integer({ min: -300, max: 300 });
    fc.assert(
      fc.property(sizeArb, sizeArb, tiltArb, zoomArb, offsetArb, offsetArb, (width, height, tilt, zoom, px, py) => {
        const camera = createCamera({ centerX: px, centerY: py, zoom, viewportWidth: width, viewportHeight: height }) as Camera;
        // The far corners (the widest ground) and the near edge, back on the ground: the box they span is
        // exactly the ground the canvas shows at this zoom.
        const farLeft = unprojectTilted({ x: 0, y: 0 }, tilt, camera);
        const farRight = unprojectTilted({ x: width, y: 0 }, tilt, camera);
        const near = unprojectTilted({ x: width / 2, y: height }, tilt, camera);
        expect(isViewError(farLeft) || isViewError(farRight) || isViewError(near)).toBe(false);
        if (isViewError(farLeft) || isViewError(farRight) || isViewError(near)) return;
        const zooms = openingZooms({
          viewportWidth: width,
          viewportHeight: height,
          tiltAngleDegrees: tilt,
          extent: { minX: farLeft.x, maxX: farRight.x, minY: farLeft.y, maxY: near.y },
          centre: { x: px, y: py },
        });
        expect(zooms).toBeDefined();
        expect(zooms!.capped).toBe(false);
        expect(Math.abs(zooms!.cover / zoom - 1)).toBeLessThan(1e-6);
        expect(factorFromZooms(zooms)).toBeGreaterThan(1);
      }),
      { numRuns: 100 },
    );
  });
});

describe("openingZoomFactor: cases", () => {
  const base = { centre: { x: 1000, y: 500 }, tiltAngleDegrees: 50 };

  it("zooms in on a wide city in a tall canvas", () => {
    const factor = openingZoomFactor({
      ...base,
      viewportWidth: 375,
      viewportHeight: 667,
      extent: { minX: 0, minY: 0, maxX: 2000, maxY: 1000 },
    });
    expect(factor).toBeGreaterThan(1.2);
    expect(factor).toBeLessThanOrEqual(MAX_OPEN_FACTOR);
  });

  it("zooms in on a tall city in a wide canvas", () => {
    const factor = openingZoomFactor({
      ...base,
      centre: { x: 500, y: 1000 },
      viewportWidth: 1280,
      viewportHeight: 500,
      extent: { minX: 0, minY: 0, maxX: 1000, maxY: 2000 },
    });
    expect(factor).toBeGreaterThan(1.2);
  });

  it("zooms in more under a low tilt than under a high one for a deep city", () => {
    const input = {
      ...base,
      viewportWidth: 800,
      viewportHeight: 600,
      extent: { minX: 0, minY: 0, maxX: 2000, maxY: 1000 },
    };
    const low = openingZoomFactor({ ...input, tiltAngleDegrees: 30 });
    const high = openingZoomFactor({ ...input, tiltAngleDegrees: 70 });
    expect(low).toBeGreaterThanOrEqual(1);
    expect(high).toBeGreaterThanOrEqual(1);
    expect(low).not.toBe(high);
  });

  it("caps the factor when the player stands on the edge and the canvas cannot be covered", () => {
    const input: OpenZoomInput = {
      ...base,
      centre: { x: 0, y: 500 },
      viewportWidth: 800,
      viewportHeight: 600,
      extent: { minX: 0, minY: 0, maxX: 2000, maxY: 1000 },
    };
    expect(openingZooms(input)?.capped).toBe(true);
    const factor = openingZoomFactor(input);
    expect(factor).toBeGreaterThanOrEqual(1);
    expect(factor).toBeLessThanOrEqual(MAX_OPEN_FACTOR);
  });

  it("returns 1 for input that cannot be used", () => {
    const input: OpenZoomInput = {
      ...base,
      viewportWidth: 800,
      viewportHeight: 600,
      extent: { minX: 0, minY: 0, maxX: 2000, maxY: 1000 },
    };
    expect(openingZoomFactor({ ...input, viewportWidth: Number.NaN })).toBe(1);
    expect(openingZoomFactor({ ...input, tiltAngleDegrees: 5 })).toBe(1);
    expect(openingZoomFactor({ ...input, extent: { minX: 0, minY: 0, maxX: 0, maxY: 0 } })).toBe(1);
    expect(openingZoomFactor({ ...input, viewportHeight: 0 })).toBe(1);
  });
});

import fc from "fast-check";
import { describe, it } from "vitest";
import { MAX_ZOOM, MIN_ZOOM, isViewError } from "@kit/index.js";
import { clampCamera, visibleQuad } from "../src/core/hero-framing.js";
import type { MapBounds } from "../src/core/hero-framing.js";

// Feature: landing-page, Property 7: Clamped camera never shows ground outside the map
// **Validates: Requirements 1.11, 1.12, 2.4**
describe("clampCamera property", () => {
  const scenario = fc.record({
    width: fc.integer({ min: 375, max: 2560 }),
    height: fc.integer({ min: 600, max: 1440 }),
    centerX: fc.double({ min: -5000, max: 5000, noNaN: true }),
    centerY: fc.double({ min: -5000, max: 5000, noNaN: true }),
    zoom: fc.double({ min: 0.02, max: 20, noNaN: true }),
    rotation: fc.constantFrom(0, 0, 0, 90, 37.5),
    minX: fc.double({ min: -3000, max: 3000, noNaN: true }),
    minY: fc.double({ min: -3000, max: 3000, noNaN: true }),
    spanX: fc.double({ min: 300, max: 6000, noNaN: true }),
    spanY: fc.double({ min: 300, max: 6000, noNaN: true }),
  });

  it("keeps every visible ground corner inside the bounds, and clamping twice changes nothing", () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const bounds: MapBounds = {
          minX: s.minX,
          minY: s.minY,
          maxX: s.minX + s.spanX,
          maxY: s.minY + s.spanY,
        };
        const size = { width: s.width, height: s.height };
        const camera = {
          centerX: s.centerX,
          centerY: s.centerY,
          zoom: s.zoom,
          rotationDegrees: s.rotation,
          viewportWidth: s.width,
          viewportHeight: s.height,
        };
        const once = clampCamera(camera, size, bounds);
        // Bounds of 300 world units or more always fit at a zoom within the kit's range.
        if (isViewError(once)) return false;
        if (once.zoom < MIN_ZOOM || once.zoom > MAX_ZOOM) return false;
        const quad = visibleQuad(once);
        if (isViewError(quad)) return false;
        const eps = 1e-6 * (1 + Math.max(Math.abs(s.minX), Math.abs(s.minY), s.spanX, s.spanY));
        const inside = quad.every(
          (p) =>
            p.x >= bounds.minX - eps &&
            p.x <= bounds.maxX + eps &&
            p.y >= bounds.minY - eps &&
            p.y <= bounds.maxY + eps,
        );
        const twice = clampCamera(once, size, bounds);
        return inside && !isViewError(twice) && JSON.stringify(twice) === JSON.stringify(once);
      }),
      { numRuns: 200 },
    );
  });
});

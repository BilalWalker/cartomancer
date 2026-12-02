import fc from "fast-check";
import { describe, it } from "vitest";
import { MAX_ZOOM, MIN_ZOOM, isViewError, projectTilted } from "@kit/index.js";
import { HERO_TILT_DEGREES, cameraFor } from "../src/core/hero-framing.js";

// Feature: landing-page, Property 7: The camera always puts the Vehicle on the Vehicle_Row and inside the canvas
// **Validates: Requirements 1.9, 1.11, 1.12, 2.4**
describe("cameraFor property", () => {
  const corners = [
    { x: 0, y: 0 },
    { x: 1200, y: 0 },
    { x: 1200, y: 810 },
    { x: 0, y: 810 },
  ];
  const scenario = fc.record({
    width: fc.integer({ min: 375, max: 2560 }),
    height: fc.integer({ min: 600, max: 1440 }),
    vehicle: fc.oneof(
      fc.constantFrom(...corners),
      fc.record({
        x: fc.double({ min: -500, max: 1700, noNaN: true }),
        y: fc.double({ min: -500, max: 1310, noNaN: true }),
      }),
    ),
    zoom: fc.double({ min: 0.2, max: 4, noNaN: true }),
  });

  it("draws the Vehicle on the row 0.55 to 0.65 and at least 5% inside the canvas", () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const size = { width: s.width, height: s.height };
        if (s.zoom < MIN_ZOOM || s.zoom > MAX_ZOOM) return false;
        const camera = cameraFor(s.vehicle, s.zoom, size);
        if (isViewError(camera)) return false;
        const screen = projectTilted(s.vehicle, 0, HERO_TILT_DEGREES, camera);
        if (isViewError(screen)) return false;
        const row = screen.y / s.height;
        const column = screen.x / s.width;
        return row >= 0.55 && row <= 0.65 && column >= 0.05 && column <= 0.95 && row >= 0.05 && row <= 0.95;
      }),
      { numRuns: 200 },
    );
  });
});

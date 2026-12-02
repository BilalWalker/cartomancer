import { describe, expect, it } from "vitest";

import {
  BLOCK_DETAIL,
  HERO_TILT_ANGLE_DEGREES,
  HERO_VIEW_OPTIONS,
  SMOOTH_PICTURES,
  TILT_ANGLE_DEGREES,
} from "../src/views.js";

describe("HERO_VIEW_OPTIONS", () => {
  it("has exactly the four keys", () => {
    expect(Object.keys(HERO_VIEW_OPTIONS).sort()).toEqual([
      "blockDetail",
      "playerMarker",
      "smoothPictures",
      "tiltAngleDegrees",
    ]);
  });

  it("carries City Run's block detail, vehicle marker and unsmoothed pictures", () => {
    expect(HERO_VIEW_OPTIONS.blockDetail).toBe(BLOCK_DETAIL);
    expect(HERO_VIEW_OPTIONS.playerMarker).toBe("vehicle");
    expect(HERO_VIEW_OPTIONS.smoothPictures).toBe(SMOOTH_PICTURES);
    expect(SMOOTH_PICTURES).toBe(false);
  });

  it("looks from further up than the driving view, inside the kit's 20 to 70 degrees", () => {
    expect(HERO_VIEW_OPTIONS.tiltAngleDegrees).toBe(HERO_TILT_ANGLE_DEGREES);
    expect(HERO_TILT_ANGLE_DEGREES).toBe(60);
    expect(HERO_TILT_ANGLE_DEGREES).toBeGreaterThan(TILT_ANGLE_DEGREES);
    expect(HERO_TILT_ANGLE_DEGREES).toBeLessThanOrEqual(70);
  });
});

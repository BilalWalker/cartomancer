import { describe, expect, it } from "vitest";

import { BLOCK_DETAIL, HERO_VIEW_OPTIONS, TILT_ANGLE_DEGREES } from "../src/views.js";

describe("HERO_VIEW_OPTIONS", () => {
  it("has exactly the three keys", () => {
    expect(Object.keys(HERO_VIEW_OPTIONS).sort()).toEqual(["blockDetail", "playerMarker", "tiltAngleDegrees"]);
  });

  it("carries the City Run tilt, block detail and vehicle marker", () => {
    expect(HERO_VIEW_OPTIONS.tiltAngleDegrees).toBe(TILT_ANGLE_DEGREES);
    expect(HERO_VIEW_OPTIONS.blockDetail).toBe(BLOCK_DETAIL);
    expect(HERO_VIEW_OPTIONS.playerMarker).toBe("vehicle");
  });
});

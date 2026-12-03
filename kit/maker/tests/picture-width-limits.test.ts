import { describe, expect, it } from "vitest";

import {
  MAX_PICTURE_WIDTH,
  MIN_PICTURE_WIDTH,
  pictureWidthOnMap,
  scaleForWidth,
} from "../src/model/background-picture.js";
import { picture as say } from "../src/voice.js";

// A width that the field would show as 0, or one far beyond any map, is
// not a usable width: the picture could not be seen, and the field would
// not show what was typed. Both are refused like any other bad width.

describe("the width of the picture on the map", () => {
  it("refuses a width that the field would show as 0", () => {
    for (const tiny of [0.0001, 1e-300, 0.04, MIN_PICTURE_WIDTH / 2]) {
      expect(scaleForWidth(400, tiny), String(tiny)).toBeUndefined();
    }
  });

  it("refuses a width far beyond any map", () => {
    for (const huge of [1e300, 1e9, MAX_PICTURE_WIDTH + 1]) {
      expect(scaleForWidth(400, huge), String(huge)).toBeUndefined();
    }
  });

  it("takes the smallest and the largest width, and each shows as typed", () => {
    for (const width of [MIN_PICTURE_WIDTH, 1, 800, MAX_PICTURE_WIDTH]) {
      const scale = scaleForWidth(400, width);
      expect(scale).toBeDefined();
      expect(pictureWidthOnMap(400, scale!)).toBe(width);
    }
  });

  it("says the two ends in the sentence for a refused width", () => {
    expect(say.badWidth).toContain(String(MIN_PICTURE_WIDTH));
    expect(say.badWidth).toContain(String(MAX_PICTURE_WIDTH));
  });
});

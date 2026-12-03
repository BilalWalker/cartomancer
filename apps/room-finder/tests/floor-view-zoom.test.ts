// The floor is 60 m wide. The kit's default highest zoom (8 CSS pixels per
// metre) stops the fit at 480 pixels, so on a wide page the plan stayed
// small and the wheel could not make it larger. The view asks for a higher
// limit.
import { asImageHandle } from "@kit/index.js";
import type { ImageEntry, mountFullMap } from "@kit/index.js";
import { describe, expect, it } from "vitest";

import { FLOOR_MAX_ZOOM, FLOOR_MIN_ZOOM, mountFloorView } from "../src/floor-view.js";

const pictureEntry: ImageEntry = { image: asImageHandle({ id: "p" }), width: 1200, height: 900 };

describe("floor view zoom limit", () => {
  it("lets the 60 m floor fill a 1400 pixel page and be zoomed in past that", async () => {
    let options: Record<string, unknown> = {};
    const mount = ((_canvas: unknown, _engine: unknown, given: Record<string, unknown>) => {
      options = given;
      return { fit: () => undefined, resize: () => undefined };
    }) as unknown as typeof mountFullMap;
    await mountFloorView({
      engine: {} as never,
      canvas: {} as HTMLCanvasElement,
      liveRegion: {} as HTMLElement,
      loadPicture: () => Promise.resolve(pictureEntry),
      show: () => undefined,
      watchResize: () => undefined,
      mount,
    });
    expect(options["maxZoom"]).toBe(FLOOR_MAX_ZOOM);
    // 1400 pixels over 60 m is about 23 pixels per metre.
    expect(FLOOR_MAX_ZOOM).toBeGreaterThanOrEqual(2 * (1400 / 60));
    expect(FLOOR_MAX_ZOOM).toBeLessThanOrEqual(1000);
    // The lowest zoom is given too, so the floor still fits a canvas of 200
    // pixels after the page was first laid out wide (60 m and two margins of 5%).
    expect(options["minZoom"]).toBe(FLOOR_MIN_ZOOM);
    expect(FLOOR_MIN_ZOOM * 60).toBeLessThanOrEqual(200 * 0.9);
  });
});

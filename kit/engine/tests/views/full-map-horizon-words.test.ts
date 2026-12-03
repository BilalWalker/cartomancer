// A wheel turn or a drag with the pointer above the horizon of the tilted
// full map is refused. The sentence goes to the person at the map, so it
// says what to do in plain words and names no input of the kit.

import { describe, expect, it } from "vitest";
import { FullMap } from "../../src/views/full-map.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

function tilted(): FullMap {
  const view = FullMap.create(smallTown(), { tilted: true, tiltAngleDegrees: 40, width: 400, height: 300 });
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

describe("the refusal of a pointer above the horizon", () => {
  const sky = { x: 200, y: -5000 };

  for (const [what, act] of [
    ["a zoom", (view: FullMap) => view.zoomAt(sky, 1.2)],
    ["a pan", (view: FullMap) => view.pan(5, 5, sky)],
    ["a wheel command", (view: FullMap) => view.applyCommand({ type: "zoom", anchor: sky, factor: 1.2 })],
  ] as Array<[string, (view: FullMap) => unknown]>) {
    it(`says in plain words why ${what} did nothing`, () => {
      const view = tilted();
      const before = view.getCamera();
      const result = act(view);
      expect(isViewError(result)).toBe(true);
      if (!isViewError(result)) return;
      expect(result.message).toBe(
        "Point at the ground, below the horizon. There is no map in the sky, so the tilted map was not moved.",
      );
      expect(result.message).not.toMatch(/screen row|input/);
      expect(view.getCamera()).toEqual(before);
    });
  }
});

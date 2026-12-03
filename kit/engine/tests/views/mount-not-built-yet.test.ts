import { describe, expect, it } from "vitest";
import { mountFullMap } from "../../src/views/mount.js";
import { isViewError } from "../../src/views/view-errors.js";
import { FakeDestinationEngine, FakeInputCanvas, makeStandIns } from "./helpers/stand-ins.js";
import { smallTown } from "./helpers/small-town.js";

// The view of a full map is built by the frame after a map arrives, or
// after the canvas gets its first size. A control used in between has a
// map but no view yet. It must say that the view is not ready, and not
// that no map was loaded, which sends the reader to the wrong place.

const CONTROLS: Array<[string, (h: Exclude<ReturnType<typeof mountFullMap>, { message: string }>) => unknown]> = [
  ["fit", (h) => h.fit()],
  ["follow", (h) => h.follow()],
  ["pan", (h) => h.pan(5, 5)],
  ["zoomAt", (h) => h.zoomAt({ x: 10, y: 10 }, 2)],
  ["select", (h) => h.select({ x: 10, y: 10 })],
];

describe("a control used after the map came and before the next frame", () => {
  for (const [name, call] of CONTROLS) {
    it(`${name} says the view is not ready yet, and works after the frame`, () => {
      const engine = new FakeDestinationEngine();
      engine.map = undefined;
      engine.mapVersion = 0;
      const stand = makeStandIns();
      const handle = mountFullMap(new FakeInputCanvas(), engine, { services: stand.services });
      if (isViewError(handle)) throw new Error(handle.message);
      engine.loadMap(smallTown());

      const early = call(handle);
      expect(isViewError(early)).toBe(true);
      if (isViewError(early)) {
        expect(early.message).not.toContain("No map has been loaded yet");
        expect(early.message).toContain("The view is not ready");
        expect(early.message).toContain("next frame");
        expect(early.message).toContain(name);
      }

      stand.scheduler.runFrame(0);
      const late = call(handle);
      if (isViewError(late)) expect(late.message).not.toContain("not ready");
    });
  }
});

describe("a control used after the canvas got its first size and before the next frame", () => {
  it("fit says the view is not ready yet, not that no map was loaded", () => {
    const engine = new FakeDestinationEngine();
    engine.loadMap(smallTown());
    const canvas = new FakeInputCanvas();
    canvas.clientWidth = 0;
    canvas.clientHeight = 0;
    const stand = makeStandIns();
    const handle = mountFullMap(canvas, engine, { services: stand.services });
    if (isViewError(handle)) throw new Error(handle.message);
    const zero = handle.fit();
    expect(isViewError(zero) && zero.message).toContain("CSS width or height of 0");

    canvas.clientWidth = 400;
    canvas.clientHeight = 300;
    expect(handle.resize()).toBeUndefined();
    const early = handle.fit();
    expect(isViewError(early)).toBe(true);
    if (isViewError(early)) {
      expect(early.message).not.toContain("No map has been loaded yet");
      expect(early.message).toContain("next frame");
    }
    stand.scheduler.runFrame(0);
    expect(handle.fit()).toBeUndefined();
  });
});

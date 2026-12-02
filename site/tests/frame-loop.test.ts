import { describe, expect, it } from "vitest";
import { createFrameLoop } from "../src/dom/frame-loop.js";

describe("frame loop", () => {
  it("gives dt 0 on the first frame and the gap on later frames, and stops", () => {
    let pending: (() => void) | undefined;
    let clock = 100;
    const seen: Array<[number, number]> = [];
    const loop = createFrameLoop({
      requestFrame: (cb) => {
        pending = cb;
        return 1;
      },
      cancelFrame: () => {
        pending = undefined;
      },
      now: () => clock,
      onFrame: (dt, now) => seen.push([dt, now]),
    });
    loop.start();
    pending?.();
    clock = 116;
    pending?.();
    clock = 110;
    pending?.();
    expect(seen).toEqual([
      [0, 100],
      [16, 116],
      [0, 110],
    ]);
    loop.stop();
    expect(loop.isRunning()).toBe(false);
    expect(pending).toBeUndefined();
  });
});

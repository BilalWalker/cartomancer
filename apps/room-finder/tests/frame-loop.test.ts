import { describe, expect, it } from "vitest";

import { createFrameLoop } from "../src/frame-loop.js";

function harness(times: number[]) {
  let pending: (() => void) | null = null;
  let clock = 0;
  const gaps: number[] = [];
  const loop = createFrameLoop({
    requestFrame: (cb) => {
      pending = cb;
      return 1;
    },
    cancelFrame: () => {
      pending = null;
    },
    now: () => times[clock++] ?? 0,
    onFrame: (dt) => void gaps.push(dt),
  });
  return { loop, gaps, run: () => pending?.() };
}

describe("frame loop", () => {
  it("gives dt 0 first, then the gap, and 0 when the clock goes back", () => {
    const h = harness([100, 116, 110]);
    h.loop.start();
    h.run();
    h.run();
    h.run();
    expect(h.gaps).toEqual([0, 16, 0]);
  });

  it("stops requesting frames after stop", () => {
    const h = harness([1, 2]);
    h.loop.start();
    h.loop.stop();
    h.run();
    expect(h.gaps).toEqual([]);
    expect(h.loop.isRunning()).toBe(false);
  });
});

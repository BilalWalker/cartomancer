import { describe, expect, it } from "vitest";
import { FixedStepper } from "../src/driving/stepper.js";
import { createFrameLoop } from "../src/frame-loop.js";

function setup() {
  let nextHandle = 1;
  let pending: { handle: number; cb: () => void } | null = null;
  const cancelled: number[] = [];
  const requested: number[] = [];
  const calls: Array<[number, number]> = [];
  const clock = { t: 1000 };
  const loop = createFrameLoop({
    requestFrame(cb) {
      const handle = nextHandle++;
      pending = { handle, cb };
      requested.push(handle);
      return handle;
    },
    cancelFrame(handle) {
      cancelled.push(handle);
      if (pending && pending.handle === handle) pending = null;
    },
    now: () => clock.t,
    onFrame: (dt, now) => {
      calls.push([dt, now]);
    },
  });
  const fire = (at: number) => {
    clock.t = at;
    const p = pending;
    pending = null;
    p?.cb();
  };
  return { loop, fire, cancelled, requested, calls, hasPending: () => pending !== null };
}

describe("createFrameLoop", () => {
  it("passes dt 0 on the first frame, then the difference", () => {
    const s = setup();
    s.loop.start();
    s.fire(1000);
    s.fire(1016);
    s.fire(1050);
    expect(s.calls).toEqual([
      [0, 1000],
      [16, 1016],
      [34, 1050],
    ]);
  });

  it("gives 0 when the clock goes backwards", () => {
    const s = setup();
    s.loop.start();
    s.fire(2000);
    s.fire(1990);
    expect(s.calls[1]).toEqual([0, 1990]);
  });

  it("passes a long gap on and the stepper clamps it to 6 steps", () => {
    const s = setup();
    const stepper = new FixedStepper();
    let steps = 0;
    s.loop.start();
    s.fire(0);
    s.fire(5000);
    const dt = s.calls[1]![0];
    expect(dt).toBe(5000);
    steps = stepper.advance(dt).length;
    expect(steps).toBe(6);
  });

  it("stop cancels the pending frame and no more frames run", () => {
    const s = setup();
    s.loop.start();
    s.fire(10);
    expect(s.hasPending()).toBe(true);
    s.loop.stop();
    expect(s.cancelled).toEqual([s.requested[1]]);
    expect(s.loop.isRunning()).toBe(false);
    s.fire(30);
    expect(s.calls).toHaveLength(1);
  });

  it("start twice requests only one frame", () => {
    const s = setup();
    s.loop.start();
    s.loop.start();
    expect(s.requested).toHaveLength(1);
    expect(s.loop.isRunning()).toBe(true);
  });

  it("restart after stop gives dt 0 again", () => {
    const s = setup();
    s.loop.start();
    s.fire(100);
    s.fire(116);
    s.loop.stop();
    s.loop.start();
    s.fire(9000);
    expect(s.calls[2]).toEqual([0, 9000]);
  });

  it("keeps a pending frame when onFrame throws", () => {
    let pending: (() => void) | null = null;
    const loop = createFrameLoop({
      requestFrame(cb) {
        pending = cb;
        return 1;
      },
      cancelFrame() {},
      now: () => 0,
      onFrame() {
        throw new Error("boom");
      },
    });
    loop.start();
    const first = pending as unknown as () => void;
    pending = null;
    expect(() => first()).toThrow("boom");
    expect(pending).not.toBeNull();
    expect(loop.isRunning()).toBe(true);
  });
});

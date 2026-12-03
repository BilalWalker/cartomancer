// The glide after a drag and the eased zoom step: the arithmetic, and the
// input binding running them on frames.

import { describe, expect, it } from "vitest";
import { FullMap } from "../../src/views/full-map.js";
import { bindInput, type BindableCanvas, type BindableEvent } from "../../src/views/input-binding.js";
import {
  GLIDE_MAX_SPEED,
  GLIDE_MIN_SPEED,
  GLIDE_STOP_SPEED,
  GLIDE_TIME_MS,
  glideStep,
  releaseVelocity,
  zoomStep,
} from "../../src/views/input-motion.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

describe("the speed of a released drag", () => {
  const drag = (stepPx: number, everyMs: number, count = 6) =>
    Array.from({ length: count }, (_, i) => ({ x: 100 + i * stepPx, y: 200, timestampMs: i * everyMs }));

  it("is the pointer's speed over the last stretch of the drag", () => {
    const samples = drag(16, 16);
    const v = releaseVelocity(samples, samples[samples.length - 1]!.timestampMs)!;
    expect(v.vx).toBeCloseTo(1, 9);
    expect(v.vy).toBe(0);
  });

  it("is nothing for a slow drag, a single sample, or a pointer that rested before it was let go", () => {
    const slow = drag(2, 16);
    expect(2 / 16).toBeLessThan(GLIDE_MIN_SPEED);
    expect(releaseVelocity(slow, 80)).toBeUndefined();
    expect(releaseVelocity([{ x: 0, y: 0, timestampMs: 0 }], 0)).toBeUndefined();
    expect(releaseVelocity([], 0)).toBeUndefined();
    const fast = drag(16, 16);
    // Released half a second after the last move: the hand had stopped.
    expect(releaseVelocity(fast, fast[fast.length - 1]!.timestampMs + 500)).toBeUndefined();
  });

  it("is never faster than the top speed, in the same direction", () => {
    const flick = [
      { x: 0, y: 0, timestampMs: 0 },
      { x: 300, y: 400, timestampMs: 10 },
    ];
    const v = releaseVelocity(flick, 10)!;
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(GLIDE_MAX_SPEED, 9);
    expect(v.vy / v.vx).toBeCloseTo(4 / 3, 9);
  });
});

describe("a glide", () => {
  it("slows evenly: the same distance however the frames are cut", () => {
    const run = (frameMs: number): number => {
      let velocity = { vx: 1, vy: 0 };
      let travelled = 0;
      for (let t = 0; t < 480; t += frameMs) {
        const step = glideStep(velocity, frameMs);
        travelled += step.dx;
        velocity = step.velocity;
      }
      return travelled;
    };
    expect(run(16)).toBeCloseTo(run(8), 6);
    expect(run(16)).toBeCloseTo(run(48), 6);
    // It never goes further than the speed times the slowing time.
    expect(run(16)).toBeLessThan(GLIDE_TIME_MS);
    expect(run(16)).toBeGreaterThan(GLIDE_TIME_MS * 0.8);
  });

  it("ends when it has become slow, and does not move on a frame of no time", () => {
    let velocity = { vx: 1.5, vy: -0.5 };
    let frames = 0;
    for (;;) {
      const step = glideStep(velocity, 16);
      velocity = step.velocity;
      frames += 1;
      if (step.done) break;
      expect(frames).toBeLessThan(400);
    }
    expect(Math.hypot(velocity.vx, velocity.vy)).toBeLessThan(GLIDE_STOP_SPEED);
    expect(frames).toBeGreaterThan(20);
    expect(glideStep({ vx: 1, vy: 1 }, 0)).toMatchObject({ dx: 0, dy: 0, done: false });
  });

  it("counts a stalled frame as a short one, so the map is not thrown", () => {
    expect(glideStep({ vx: 1, vy: 0 }, 5000).dx).toBe(glideStep({ vx: 1, vy: 0 }, 50).dx);
  });
});

describe("an eased zoom step", () => {
  it("multiplies up to the whole factor exactly, and ends", () => {
    for (const factor of [1.2, 1 / 1.2, 2.5]) {
      let remaining = Math.log(factor);
      let applied = 1;
      let frames = 0;
      while (remaining !== 0) {
        const step = zoomStep(remaining, 16);
        applied *= step.factor;
        remaining = step.remaining;
        frames += 1;
        expect(frames).toBeLessThan(200);
      }
      expect(applied).toBeCloseTo(factor, 9);
      expect(frames).toBeGreaterThan(3);
    }
  });

  it("does most of the step early: two thirds within the easing time", () => {
    const whole = Math.log(1.2);
    const after = zoomStep(whole, 50);
    expect(Math.log(after.factor) / whole).toBeGreaterThan(0.5);
    expect(zoomStep(0, 16)).toEqual({ factor: 1, remaining: 0 });
    expect(zoomStep(whole, 0)).toEqual({ factor: 1, remaining: whole });
  });
});

// --- the binding ------------------------------------------------------------

type Listener = (event: BindableEvent) => void;

function stand() {
  const active = new Map<string, Set<Listener>>();
  const canvas: BindableCanvas = {
    addEventListener(type, listener) {
      if (!active.has(type)) active.set(type, new Set());
      active.get(type)!.add(listener);
    },
    removeEventListener(type, listener) {
      active.get(type)?.delete(listener);
    },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    style: {},
  };
  const fire = (type: string, props: Partial<BindableEvent> = {}): void => {
    const event: BindableEvent = { ...props, preventDefault: () => undefined };
    for (const l of [...(active.get(type) ?? [])]) l(event);
  };
  // A frame service the test steps by hand.
  let next = 1;
  const waiting = new Map<number, (t: number) => void>();
  const frames = {
    request(callback: (t: number) => void): number {
      waiting.set(next, callback);
      return next++;
    },
    cancel(handle: number): void {
      waiting.delete(handle);
    },
  };
  const runFrame = (t: number): number => {
    const due = [...waiting.values()];
    waiting.clear();
    for (const callback of due) callback(t);
    return due.length;
  };
  const view = FullMap.create(smallTown(), { width: 400, height: 300 });
  if (isViewError(view)) throw new Error(view.message);
  let reduced = false;
  const off = bindInput(canvas, view, { frames, reducedMotion: () => reduced });
  /** A drag to the left at `pxPerMs`, let go at once. */
  const flick = (pxPerMs: number): void => {
    fire("pointerdown", { clientX: 300, clientY: 150, pointerId: 1, timeStamp: 0 });
    for (let i = 1; i <= 6; i += 1) fire("pointermove", { clientX: 300 - i * pxPerMs * 16, clientY: 150, pointerId: 1, timeStamp: i * 16 });
    fire("pointerup", { clientX: 300 - 6 * pxPerMs * 16, clientY: 150, pointerId: 1, timeStamp: 96 });
  };
  return { fire, runFrame, view, off, flick, waiting: () => waiting.size, reduce: (on: boolean) => void (reduced = on) };
}

describe("the map after a drag is let go", () => {
  it("glides on in the direction of the drag, slower each frame, and comes to rest", () => {
    const s = stand();
    s.flick(1);
    const released = s.view.getCamera().centerX;
    expect(s.waiting()).toBe(1);
    const moves: number[] = [];
    let last = released;
    for (let t = 100; s.waiting() > 0 && t < 5000; t += 16) {
      s.runFrame(t);
      const x = s.view.getCamera().centerX;
      moves.push(x - last);
      last = x;
    }
    // Dragging the map to the left moves the camera to the right, and the glide goes the same way.
    expect(last).toBeGreaterThan(released);
    const moving = moves.filter((m) => m !== 0);
    expect(moving.length).toBeGreaterThan(10);
    for (let i = 2; i < moving.length; i += 1) expect(moving[i]!).toBeLessThanOrEqual(moving[i - 1]! + 1e-9);
    expect(s.waiting()).toBe(0);
  });

  it("stays where it is after a slow drag, and when the user asks for less motion", () => {
    const slow = stand();
    slow.flick(0.1);
    expect(slow.waiting()).toBe(0);
    const calm = stand();
    calm.reduce(true);
    calm.flick(1);
    expect(calm.waiting()).toBe(0);
  });

  it("stops under the next press", () => {
    const s = stand();
    s.flick(1);
    s.runFrame(100);
    s.runFrame(116);
    expect(s.waiting()).toBe(1);
    s.fire("pointerdown", { clientX: 200, clientY: 150, pointerId: 1, timeStamp: 130 });
    expect(s.waiting()).toBe(0);
    const held = s.view.getCamera().centerX;
    s.runFrame(146);
    expect(s.view.getCamera().centerX).toBe(held);
  });

  it("asks for no more frames once the binding is removed", () => {
    const s = stand();
    s.flick(1);
    expect(s.waiting()).toBe(1);
    s.off();
    expect(s.waiting()).toBe(0);
  });
});

describe("a zoom step of the wheel", () => {
  const wheel = (s: ReturnType<typeof stand>): void => s.fire("wheel", { clientX: 200, clientY: 150, deltaY: -100, timeStamp: 0 });

  it("starts at once, goes on over the next frames, and ends at the zoom one plain step gives", () => {
    const plain = stand();
    plain.reduce(true);
    const before = plain.view.getCamera().zoom;
    wheel(plain);
    const whole = plain.view.getCamera().zoom;
    expect(whole).toBeGreaterThan(before);
    expect(plain.waiting()).toBe(0);

    const s = stand();
    wheel(s);
    const first = s.view.getCamera().zoom;
    // Part of the step is there in the same frame, the rest is still to come.
    expect(first).toBeGreaterThan(before);
    expect(first).toBeLessThan(whole);
    let frames = 0;
    for (let t = 16; s.waiting() > 0 && t < 3000; t += 16) {
      s.runFrame(t);
      frames += 1;
    }
    expect(frames).toBeGreaterThan(3);
    expect(s.view.getCamera().zoom).toBeCloseTo(whole, 9);
  });

  it("adds a second notch to what is left of the first", () => {
    const twice = stand();
    twice.reduce(true);
    wheel(twice);
    wheel(twice);
    const whole = twice.view.getCamera().zoom;
    const s = stand();
    wheel(s);
    s.runFrame(16);
    wheel(s);
    for (let t = 32; s.waiting() > 0 && t < 3000; t += 16) s.runFrame(t);
    expect(s.view.getCamera().zoom).toBeCloseTo(whole, 9);
  });

  it("ends when the map can zoom no further, and asks for no more frames", () => {
    const s = stand();
    for (let i = 0; i < 60; i += 1) {
      wheel(s);
      for (let t = 16; s.waiting() > 0 && t < 2000; t += 16) s.runFrame(t);
    }
    const top = s.view.getCamera().zoom;
    wheel(s);
    for (let t = 16; s.waiting() > 0 && t < 2000; t += 16) s.runFrame(t);
    expect(s.view.getCamera().zoom).toBe(top);
    expect(s.waiting()).toBe(0);
  });
});

describe("the speed of a release on a page that draws slowly", () => {
  // Pointer moves 90 ms apart, as a slow page gets them.
  const far = (gapMs: number, restMs: number) => ({
    samples: [0, 1, 2, 3].map((i) => ({ x: 400 - i * 30, y: 100, timestampMs: i * gapMs })),
    release: 3 * gapMs + restMs,
  });

  it("is taken from the last two moves when only one lies in the last stretch", () => {
    const { samples, release } = far(90, 60);
    const v = releaseVelocity(samples, release)!;
    expect(v.vx).toBeCloseTo(-30 / 90, 9);
    expect(v.vy).toBe(0);
  });

  it("is nothing when the last move is old, or the two are too far apart to tell a speed", () => {
    const rested = far(90, 150);
    expect(releaseVelocity(rested.samples, rested.release)).toBeUndefined();
    const sparse = far(260, 20);
    expect(releaseVelocity(sparse.samples, sparse.release)).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import { RedrawLoop, browserScheduler } from "../src/ui/scheduler.js";
import type { TimeWindow } from "../src/ui/scheduler.js";
import { FakeFrames } from "./fake-canvas.js";

describe("RedrawLoop", () => {
  it("draws once for any number of changes before the frame", () => {
    const frames = new FakeFrames();
    const drawn: number[] = [];
    const loop = new RedrawLoop(frames, (t) => drawn.push(t));
    loop.markDirty();
    loop.markDirty();
    loop.markDirty();
    expect(frames.count).toBe(1);
    expect(loop.pending).toBe(true);
    frames.run(16);
    expect(drawn).toEqual([16]);
    expect(loop.pending).toBe(false);
    frames.run(32);
    expect(drawn).toEqual([16]);
  });

  it("asks for a new frame when something changes after a draw", () => {
    const frames = new FakeFrames();
    let count = 0;
    const loop = new RedrawLoop(frames, () => count++);
    loop.markDirty();
    frames.run();
    loop.markDirty();
    expect(frames.count).toBe(1);
    frames.run();
    expect(count).toBe(2);
  });

  it("draws nothing after dispose", () => {
    const frames = new FakeFrames();
    let count = 0;
    const loop = new RedrawLoop(frames, () => count++);
    loop.markDirty();
    loop.dispose();
    frames.run();
    expect(count).toBe(0);
    expect(frames.count).toBe(0);
  });
});

describe("browserScheduler", () => {
  function fakeWindow(): { win: TimeWindow; log: string[] } {
    const log: string[] = [];
    const win: TimeWindow = {
      requestAnimationFrame: () => (log.push("raf"), 7),
      cancelAnimationFrame: (h) => void log.push(`caf${h}`),
      setTimeout: (_fn, ms) => (log.push(`st${ms}`), 9),
      clearTimeout: (h) => void log.push(`ct${h}`),
      performance: { now: () => 1234 },
    };
    return { win, log };
  }

  it("passes frames, timers and the clock to the window and cancels by handle", () => {
    const { win, log } = fakeWindow();
    const s = browserScheduler(win);
    s.requestFrame(() => undefined)();
    s.after(250, () => undefined)();
    expect(s.now()).toBe(1234);
    expect(log).toEqual(["raf", "caf7", "st250", "ct9"]);
  });
});

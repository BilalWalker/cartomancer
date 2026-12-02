import { describe, expect, it } from "vitest";
import { createCameraReturn } from "../src/dom/camera-return";

/** A fake handle on a fake screen: the vehicle sits at `offset`; a pan moves it by (dx, dy). */
function setup(offset = { x: 300, y: -120 }) {
  const calls: string[] = [];
  const state = { x: offset.x, y: offset.y };
  const handle = {
    pan(dx: number, dy: number) {
      calls.push("pan");
      state.x += dx;
      state.y += dy;
    },
    follow() {
      calls.push("follow");
      state.x = 0;
      state.y = 0;
    },
  };
  const ret = createCameraReturn({ handle, vehicleOffset: () => ({ x: state.x, y: state.y }) });
  return { calls, state, ret };
}

describe("camera return", () => {
  it("does nothing before any input", () => {
    const { calls, ret } = setup();
    for (let t = 0; t < 10000; t += 16) ret.tick(t);
    expect(calls).toEqual([]);
  });

  it("does nothing during the first 2 s after input, then starts gliding", () => {
    const { calls, ret } = setup();
    ret.noteInput(1000);
    for (let t = 1000; t < 3000; t += 16) ret.tick(t);
    expect(calls).toEqual([]);
    expect(ret.isGliding()).toBe(false);
    ret.tick(3016);
    expect(calls).toEqual(["pan"]);
    expect(ret.isGliding()).toBe(true);
  });

  it("pans toward the vehicle and ends with follow() within 1 s of the glide start", () => {
    const { calls, state, ret } = setup();
    ret.noteInput(0);
    let doneAt = -1;
    for (let t = 0; t <= 4000 && doneAt < 0; t += 16) {
      ret.tick(t);
      if (calls.includes("follow")) doneAt = t;
    }
    expect(doneAt).toBeGreaterThan(2000);
    expect(doneAt - 2000).toBeLessThanOrEqual(1000 + 16);
    expect(calls.filter((c) => c === "pan").length).toBeGreaterThan(10);
    expect(calls.filter((c) => c === "follow")).toHaveLength(1);
    expect(calls[calls.length - 1]).toBe("follow");
    expect(state).toEqual({ x: 0, y: 0 });
    const after = calls.length;
    for (let t = doneAt + 16; t < doneAt + 5000; t += 16) ret.tick(t);
    expect(calls).toHaveLength(after);
  });

  it("brings the vehicle closer on every pan", () => {
    const { state, ret } = setup();
    ret.noteInput(0);
    let last = Math.hypot(state.x, state.y);
    for (let t = 2000; t < 2992; t += 16) {
      ret.tick(t);
      const d = Math.hypot(state.x, state.y);
      expect(d).toBeLessThanOrEqual(last);
      last = d;
    }
    // The last tick is 24 ms before the end of the glide: 2.4% of the start distance remains.
    expect(last).toBeLessThan(0.03 * Math.hypot(300, 120));
  });

  it("stops the glide on new input and waits 2 s again", () => {
    const { calls, ret } = setup();
    ret.noteInput(0);
    ret.tick(2000);
    ret.tick(2300);
    expect(ret.isGliding()).toBe(true);
    ret.noteInput(2400);
    expect(ret.isGliding()).toBe(false);
    const before = calls.length;
    for (let t = 2400; t < 4400; t += 16) ret.tick(t);
    expect(calls).toHaveLength(before);
    expect(calls).not.toContain("follow");
    ret.tick(4416);
    expect(calls.length).toBe(before + 1);
  });

  it("calls follow() at once when the vehicle is already at the centre", () => {
    const { calls, ret } = setup({ x: 0, y: 0 });
    ret.noteInput(0);
    ret.tick(2000);
    expect(calls).toEqual(["follow"]);
  });

  it("calls follow() when the vehicle position is unknown", () => {
    const calls: string[] = [];
    const ret = createCameraReturn({
      handle: { pan: () => calls.push("pan"), follow: () => calls.push("follow") },
      vehicleOffset: () => undefined,
    });
    ret.noteInput(0);
    ret.tick(2500);
    expect(calls).toEqual(["follow"]);
  });
});

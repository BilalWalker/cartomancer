import { describe, expect, it } from "vitest";
import { RerouteDetector } from "../src/run-link/reroute-detector.js";

function counter(start: number) {
  const state = { count: start };
  return { state, getRerouteCount: () => state.count };
}

describe("RerouteDetector", () => {
  it("is quiet while the count stays the same", () => {
    const engine = counter(0);
    const detector = new RerouteDetector(engine);
    expect(detector.observe()).toBe(false);
    expect(detector.observe()).toBe(false);
  });

  it("reports a rise once", () => {
    const engine = counter(0);
    const detector = new RerouteDetector(engine);
    engine.state.count = 1;
    expect(detector.observe()).toBe(true);
    expect(detector.observe()).toBe(false);
  });

  it("treats a lower count as a new baseline, not a reroute", () => {
    const engine = counter(3);
    const detector = new RerouteDetector(engine);
    engine.state.count = 0;
    expect(detector.observe()).toBe(false);
    engine.state.count = 1;
    expect(detector.observe()).toBe(true);
  });

  it("reset takes the current count as the baseline", () => {
    const engine = counter(0);
    const detector = new RerouteDetector(engine);
    engine.state.count = 2;
    detector.reset();
    expect(detector.observe()).toBe(false);
  });
});

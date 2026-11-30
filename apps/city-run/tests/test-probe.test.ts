import { describe, expect, it } from "vitest";
import { createTestProbe, installTestProbe } from "../src/test-probe.js";
import type { TestProbe } from "../src/test-probe.js";
import { setup } from "./helpers/page-stubs.js";

// Validates: Requirements 10.3, 10.10, 10.11

describe("installTestProbe: query gate", () => {
  for (const search of ["", "?seed=1", "?testing", "?seed=1&tester=2", "?"]) {
    it(`sets nothing for "${search}"`, () => {
      const s = setup();
      const target: { __cityRun?: unknown } = {};
      expect(installTestProbe(target, s.page, search)).toBe(false);
      expect(Object.keys(target)).toEqual([]);
      expect("__cityRun" in target).toBe(false);
    });
  }

  for (const search of ["?test", "?seed=1&test", "?test&seed=1", "?test=1"]) {
    it(`installs for "${search}"`, () => {
      const s = setup();
      const target: { __cityRun?: unknown } = {};
      expect(installTestProbe(target, s.page, search)).toBe(true);
      expect(typeof (target.__cityRun as TestProbe).getState).toBe("function");
    });
  }
});

function probeSetup() {
  const s = setup();
  const target: { __cityRun?: unknown } = {};
  installTestProbe(target, s.page, "?test");
  s.page.start();
  s.step();
  return { s, probe: target.__cityRun as TestProbe };
}

describe("test probe: state", () => {
  it("reflects the phase, car and destination live, as copies", () => {
    const { s, probe } = probeSetup();
    const first = probe.getState();
    expect(first.phase).toBe("driving");
    expect(first.destinationName).toBe(s.page.getGame()!.getDestination()!.name);
    expect(first.rerouteCount).toBe(0);
    expect(first.resultVisible).toBe(false);
    const car = s.page.getGame()!.getCar();
    expect(first.car).toEqual({ x: car.x, y: car.y, headingDegrees: car.headingDegrees, speed: car.speed });

    first.car.x = 1e9;
    s.keyEvent("keydown", "ArrowUp");
    s.step(60);
    const second = probe.getState();
    expect(second.car.x).not.toBe(1e9);
    expect(second.elapsedMs).toBeGreaterThan(first.elapsedMs);
    expect(second.car.speed).toBeGreaterThan(0);
    expect(second.distanceUnits).toBeGreaterThan(0);
  });

  it("says overlay open and returns the places", () => {
    const { s, probe } = probeSetup();
    s.keyEvent("keydown", "KeyM");
    expect(probe.getState().overlayOpen).toBe(true);
    expect(probe.getPlaces().length).toBeGreaterThan(1);
    expect(probe.getPlaces().some((p) => p.id === "depot")).toBe(true);
  });
});

describe("test probe: autopilot and nudge", () => {
  it("autopilot drives to arrival", () => {
    const { s, probe } = probeSetup();
    probe.setAutopilot(true);
    expect(probe.getState().autopilot).toBe(true);
    for (let i = 0; i < 40000 && probe.getState().phase !== "arrived"; i++) s.step();
    const state = probe.getState();
    expect(state.phase).toBe("arrived");
    expect(state.resultVisible).toBe(true);
    probe.setAutopilot(false);
    expect(probe.getState().autopilot).toBe(false);
  });

  it("nudgeOffRoute makes the engine reroute and the new route starts at the car", () => {
    const { s, probe } = probeSetup();
    const before = probe.getState().destinationId;
    expect(probe.nudgeOffRoute()).toBe(true);
    s.step(30); // about 480 ms: still inside the delay
    expect(probe.getState().rerouteCount).toBe(0);
    s.step(90); // well beyond 1000 ms
    const state = probe.getState();
    expect(state.rerouteCount).toBeGreaterThanOrEqual(1);
    expect(state.destinationId).toBe(before);
    const first = s.engine.getRoute()!.parts[0]!;
    const car = s.page.getGame()!.getCar();
    expect(Math.hypot(first.start.x - car.x, first.start.y - car.y)).toBeLessThan(30);
  });
});

describe("test probe: never throws", () => {
  it("odd calls and a page without a game", () => {
    const { probe } = probeSetup();
    expect(() => probe.setAutopilot(undefined as never)).not.toThrow();
    expect(() => probe.setAutopilot(true)).not.toThrow();
    expect(() => probe.setAutopilot(true)).not.toThrow();

    const broken = setup("this is not a map");
    const bad = createTestProbe(broken.page);
    expect(bad.getState().phase).toBe("none");
    expect(bad.nudgeOffRoute()).toBe(false);
    expect(() => bad.setAutopilot(true)).not.toThrow();
    broken.page.start();
    expect(() => broken.step(3)).not.toThrow();
    expect(bad.getPlaces()).toEqual(bad.getPlaces());
    expect(() => installTestProbe({}, broken.page, undefined as never)).not.toThrow();
  });
});

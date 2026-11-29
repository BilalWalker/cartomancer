// Feature: city-run, Property 10: Timer
// **Validates: Requirements 4.4, 4.6, 6.4**
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { RunState } from "../src/run/run-state.js";

describe("RunState transitions", () => {
  it("starts ready with zeros", () => {
    const s = new RunState();
    expect(s.phase).toBe("ready");
    expect(s.elapsedMs).toBe(0);
    expect(s.distanceUnits).toBe(0);
  });

  it("start, tick, pause, resume, arrive", () => {
    const s = new RunState();
    s.start(5000);
    expect(s.phase).toBe("driving");
    expect(s.parMs).toBe(5000);
    s.tick(100, 3);
    s.pause();
    expect(s.phase).toBe("paused");
    s.tick(100, 3);
    s.resume();
    expect(s.phase).toBe("driving");
    s.tick(50, 1);
    const r = s.arrive();
    expect(s.phase).toBe("arrived");
    expect(r).toEqual({ elapsedMs: 150, distanceUnits: 4, parMs: 5000, score: 1000 });
    s.tick(100, 3);
    expect(s.arrive()).toEqual(r);
  });

  it("arrive returns the score for the elapsed time against par", () => {
    const s = new RunState();
    s.start(1000);
    s.tick(2000, 10);
    expect(s.arrive().score).toBe(500);
  });

  it("ignores invalid values and no-op transitions", () => {
    const s = new RunState();
    s.pause();
    s.resume();
    expect(s.phase).toBe("ready");
    expect(s.arrive().elapsedMs).toBe(0);
    expect(s.phase).toBe("ready");
    s.start(1);
    s.tick(Number.NaN, -1);
    s.tick(-5, Infinity);
    expect(s.elapsedMs).toBe(0);
    expect(s.distanceUnits).toBe(0);
    s.reset();
    expect(s.phase).toBe("ready");
  });
});

type Op =
  | { k: "start"; par: number }
  | { k: "tick"; dt: number; d: number }
  | { k: "pause" }
  | { k: "resume" }
  | { k: "arrive" }
  | { k: "reset" };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ k: fc.constant("start" as const), par: fc.integer({ min: 0, max: 100000 }) }),
  fc.record({
    k: fc.constant("tick" as const),
    dt: fc.integer({ min: 0, max: 1000 }),
    d: fc.integer({ min: 0, max: 100 }),
  }),
  fc.constant({ k: "pause" as const }),
  fc.constant({ k: "resume" as const }),
  fc.constant({ k: "arrive" as const }),
  fc.constant({ k: "reset" as const }),
);

describe("Property 10: Timer", () => {
  it("elapsed is the sum of ticks taken while driving; never decreases between resets", () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 60 }), (ops) => {
        const s = new RunState();
        let expectedMs = 0;
        let expectedDist = 0;
        for (const op of ops) {
          const beforeMs = s.elapsedMs;
          const beforeDist = s.distanceUnits;
          const was = s.phase;
          let resetting = false;
          switch (op.k) {
            case "start":
              s.start(op.par);
              expectedMs = 0;
              expectedDist = 0;
              resetting = true;
              break;
            case "tick":
              if (was === "driving") {
                expectedMs += op.dt;
                expectedDist += op.d;
              }
              s.tick(op.dt, op.d);
              break;
            case "pause":
              s.pause();
              break;
            case "resume":
              s.resume();
              break;
            case "arrive":
              s.arrive();
              break;
            case "reset":
              s.reset();
              expectedMs = 0;
              expectedDist = 0;
              resetting = true;
              break;
          }
          expect(s.elapsedMs).toBe(expectedMs);
          expect(s.distanceUnits).toBe(expectedDist);
          if (!resetting) {
            expect(s.elapsedMs).toBeGreaterThanOrEqual(beforeMs);
            expect(s.distanceUnits).toBeGreaterThanOrEqual(beforeDist);
            if (op.k === "tick" && was !== "driving") {
              expect(s.elapsedMs).toBe(beforeMs);
            }
          }
        }
      }),
    );
  });
});

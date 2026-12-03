// The route walker on the real clinic map: it takes the visitor along the
// route to arrival, the distance left never rises, and it stops when the
// visitor chooses something else.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { Game } from "../src/game.js";
import { createRouteWalker, WALK_FEED_M, WALK_PACE_M_PER_S } from "../src/route-walker.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function setup(destination?: string) {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  if (destination !== undefined) game.chooseDestination(destination);
  const walker = createRouteWalker(game);
  let now = 1000;
  /** Frames of 100 ms until the walker stops, or `limit` frames. */
  const run = (limit = 600): number => {
    let frames = 0;
    while (walker.isWalking() && frames < limit) {
      walker.tick(100, (now += 100));
      frames += 1;
    }
    return frames;
  };
  const tick = (dtMs = 100) => walker.tick(dtMs, (now += dtMs));
  return { game, walker, run, tick, at: () => game.getEngine()!.getPosition()! };
}

describe("route walker", () => {
  it("does not start without a route", () => {
    const s = setup();
    expect(s.walker.canWalk()).toBe(false);
    expect(s.walker.start()).toBe(false);
    expect(s.walker.isWalking()).toBe(false);
    expect(s.tick()).toBeUndefined();
  });

  it("walks the whole route to arrival and then stops by itself", () => {
    const s = setup("pharmacy");
    const length = s.game.getEngine()!.getRoute()!.lengthWorldUnits;
    expect(s.walker.start()).toBe(true);
    const frames = s.run();
    expect(s.walker.isWalking()).toBe(false);
    expect(s.game.getArrivalName()).toBe("Pharmacy");
    // At 3 m a second and 100 ms a frame, about length / 0.3 frames.
    expect(frames).toBeGreaterThanOrEqual(Math.floor(length / (WALK_PACE_M_PER_S * 0.1)) - 1);
    expect(frames).toBeLessThanOrEqual(Math.ceil(length / (WALK_PACE_M_PER_S * 0.1)) + 2);
    expect(s.walker.canWalk()).toBe(false);
    expect(s.walker.start()).toBe(false);
  });

  it("never lets the distance left rise, and never leaves the route", () => {
    const s = setup("exam-7");
    s.walker.start();
    let before = s.game.getDistanceLeft()!;
    for (let i = 0; i < 600 && s.walker.isWalking(); i += 1) {
      const outcome = s.tick();
      expect(outcome?.message ?? "").toBe("");
      const left = s.game.getDistanceLeft();
      if (left === undefined) break;
      expect(left).toBeLessThanOrEqual(before + 1e-6);
      before = left;
    }
    expect(s.game.getEngine()!.getRerouteCount()).toBe(0);
    expect(s.game.getArrivalName()).toBe("Exam Room 7");
  });

  it("feeds the engine in pieces of at most one metre, also after a long frame", () => {
    const s = setup("pharmacy");
    const fed: Array<{ x: number; y: number }> = [];
    const walker = createRouteWalker({
      getEngine: () => s.game.getEngine(),
      getArrivalName: () => s.game.getArrivalName(),
      walkTo: (x, y, heading, nowMs) => {
        fed.push({ x, y });
        return s.game.walkTo(x, y, heading, nowMs);
      },
    });
    walker.start();
    // A frame of 5 s (a hidden tab) counts as 250 ms: 0.75 m, not 15 m.
    walker.tick(5000, 2000);
    expect(fed).toHaveLength(1);
    walker.tick(250, 2250);
    walker.tick(250, 2500);
    for (let i = 1; i < fed.length; i += 1) {
      expect(Math.hypot(fed[i]!.x - fed[i - 1]!.x, fed[i]!.y - fed[i - 1]!.y)).toBeLessThanOrEqual(WALK_FEED_M + 1e-9);
    }
  });

  it("stops when asked and goes on from the same place", () => {
    const s = setup("pharmacy");
    s.walker.start();
    for (let i = 0; i < 10; i += 1) s.tick();
    s.walker.stop();
    const stopped = { ...s.at() };
    expect(s.tick()).toBeUndefined();
    expect(s.at()).toEqual(stopped);
    expect(s.walker.start()).toBe(true);
    s.run();
    expect(s.game.getArrivalName()).toBe("Pharmacy");
  });

  it("stops when the visitor picks another destination", () => {
    const s = setup("pharmacy");
    s.walker.start();
    for (let i = 0; i < 5; i += 1) s.tick();
    s.game.chooseDestination("radiology");
    const here = { ...s.at() };
    expect(s.tick()).toBeUndefined();
    expect(s.walker.isWalking()).toBe(false);
    expect(s.at()).toEqual(here);
  });

  it("stops when the route is cleared or the visitor is put somewhere else", () => {
    const cleared = setup("pharmacy");
    cleared.walker.start();
    cleared.tick();
    cleared.game.clearRoute();
    expect(cleared.tick()).toBeUndefined();
    expect(cleared.walker.isWalking()).toBe(false);

    const moved = setup("pharmacy");
    moved.walker.start();
    moved.tick();
    moved.game.chooseStart("exam-1", 5000);
    expect(moved.tick()).toBeUndefined();
    expect(moved.walker.isWalking()).toBe(false);
  });

  it("goes on after one press of a step button", () => {
    const s = setup("pharmacy");
    s.walker.start();
    for (let i = 0; i < 5; i += 1) s.tick();
    s.game.step("forward", 9000);
    expect(s.tick(100)).toBeDefined();
    expect(s.walker.isWalking()).toBe(true);
  });

  it("with reduced motion, each press goes to the next turn and the last to the Room", () => {
    const s = setup("pharmacy");
    const steps = s.game.getSteps().length;
    let presses = 0;
    let now = 3000;
    while (s.walker.canWalk() && presses < 20) {
      const outcome = s.walker.walkToNextTurn((now += 10));
      expect(outcome?.changed).toBe(true);
      presses += 1;
    }
    expect(presses).toBe(steps);
    expect(s.game.getArrivalName()).toBe("Pharmacy");
    expect(s.walker.walkToNextTurn((now += 10))).toBeUndefined();
  });
});

describe("the Step the visitor is on", () => {
  it("is the first at the start, moves on at each turn and is past the last on arrival", () => {
    const s = setup("pharmacy");
    const count = s.game.getSteps().length;
    expect(count).toBeGreaterThan(1);
    expect(s.game.getCurrentStepIndex()).toBe(0);
    const seen: number[] = [0];
    let now = 4000;
    while (s.walker.canWalk()) {
      s.walker.walkToNextTurn((now += 10));
      seen.push(s.game.getCurrentStepIndex()!);
    }
    expect(seen).toEqual(Array.from({ length: count + 1 }, (_, i) => i));
  });

  it("is undefined without a route", () => {
    expect(setup().game.getCurrentStepIndex()).toBeUndefined();
  });
});

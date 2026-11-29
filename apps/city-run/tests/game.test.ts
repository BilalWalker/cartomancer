import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { autopilotControls } from "../src/autopilot";
import { layout } from "../src/city-layout";
import { Game } from "../src/game";
import { NO_CONTROLS } from "../src/input/controls";
import { buildMap } from "../src/map-builder";
import { palette } from "../src/palette";

const DT = 16.67;
const CAP_FRAMES = 18000;

function makeEngine(): Engine {
  const engine = new Engine();
  const loaded = engine.loadMap(JSON.stringify(buildMap(layout, palette)));
  if ("errors" in loaded) throw new Error(loaded.errors[0]?.message);
  return engine;
}

function countFeeds(engine: Engine): { calls: number } {
  const counter = { calls: 0 };
  const original = engine.feedPosition.bind(engine);
  engine.feedPosition = (position, timestampMs) => {
    counter.calls += 1;
    return original(position, timestampMs);
  };
  return counter;
}

describe("Game on the city map with the real engine", () => {
  it("start gives a destination and the driving phase", () => {
    const game = new Game({ engine: makeEngine(), seed: 1 });
    const started = game.start();
    expect(started.ok).toBe(true);
    expect(game.getRunPhase()).toBe("driving");
    expect(game.getDestination()).toBeDefined();
    expect(game.getCar().speed).toBe(0);
  });

  it("start with an unknown start place fails in words and stays ready", () => {
    const game = new Game({ engine: makeEngine(), seed: 1, startPlaceId: "nowhere" });
    const started = game.start();
    expect(started.ok).toBe(false);
    expect(game.getRunPhase()).toBe("ready");
  });

  it("the autopilot drives from the depot to the destination", () => {
    const engine = makeEngine();
    const game = new Game({ engine, seed: 1 });
    const started = game.start();
    if (!started.ok) throw new Error(started.message);

    let t = 0;
    let reroutes = 0;
    let frames = 0;
    while (game.getRunPhase() === "driving" && frames < CAP_FRAMES) {
      const controls = autopilotControls(game.getCar(), engine.getRemainingRoute());
      t += DT;
      frames += 1;
      if (game.frame(DT, t, controls).rerouted) reroutes += 1;
    }

    expect(game.getRunPhase()).toBe("arrived");
    const result = game.getResult();
    expect(result).toBeDefined();
    expect(result!.elapsedMs).toBeGreaterThan(0);
    expect(result!.distanceUnits).toBeGreaterThan(0);
    expect(result!.score).toBeGreaterThanOrEqual(0);
    expect(result!.score).toBeLessThanOrEqual(1000);
    const car = game.getCar();
    const place = started.destination;
    expect(Math.hypot(car.x - place.x, car.y - place.y)).toBeLessThanOrEqual(10);
    expect(engine.getGuidance().arrived).toBe(true);
    expect(reroutes).toBe(0);
  });

  it("startRunTo begins a run to exactly that place", () => {
    const game = new Game({ engine: makeEngine(), seed: 1 });
    const started = game.startRunTo("moss-library");
    expect(started.ok).toBe(true);
    if (started.ok) expect(started.destination.id).toBe("moss-library");
    expect(game.getDestination()?.id).toBe("moss-library");
    expect(game.getRunPhase()).toBe("driving");
    expect(game.getCar().speed).toBe(0);
  });

  it("startRunTo an unknown place fails in words and stays ready", () => {
    const game = new Game({ engine: makeEngine(), seed: 1 });
    const started = game.startRunTo("nowhere");
    expect(started.ok).toBe(false);
    if (!started.ok) expect(started.message.length).toBeGreaterThan(0);
    expect(game.getRunPhase()).toBe("ready");
    expect(game.getDestination()).toBeUndefined();
  });

  it("startRunTo with a missing start place fails and stays ready", () => {
    const game = new Game({ engine: makeEngine(), seed: 1, startPlaceId: "nowhere" });
    expect(game.startRunTo("moss-library").ok).toBe(false);
    expect(game.getRunPhase()).toBe("ready");
  });

  it("frame in phase ready does not move the car", () => {
    const game = new Game({ engine: makeEngine(), seed: 1 });
    const before = game.getCar();
    const summary = game.frame(DT, DT, { throttle: true, brake: false, left: false, right: false });
    expect(summary.phase).toBe("ready");
    expect(game.getCar()).toEqual(before);
  });

  it("feeds the engine position once per frame", () => {
    const engine = makeEngine();
    const game = new Game({ engine, seed: 1 });
    game.start();
    const counter = countFeeds(engine);
    let t = 0;
    for (let i = 0; i < 5; i++) {
      t += DT;
      game.frame(DT, t, NO_CONTROLS);
    }
    game.frame(100, t + 100, NO_CONTROLS);
    expect(counter.calls).toBe(6);
  });
});

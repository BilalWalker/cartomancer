import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { MapFile, NoWayResult } from "@kit/index.js";

import { autopilotControls } from "../src/autopilot";
import { layout } from "../src/city-layout";
import { Game } from "../src/game";
import { NO_CONTROLS } from "../src/input/controls";
import { buildMap } from "../src/map-builder";
import { palette } from "../src/palette";

const DT = 16.67;
const CAP_FRAMES = 18000;

function engineFor(map: MapFile): Engine {
  const engine = new Engine();
  const loaded = engine.loadMap(JSON.stringify(map));
  if ("errors" in loaded) throw new Error(loaded.errors[0]?.message);
  return engine;
}

/** Two roads that do not touch: a-b, and c-d (with two places on it). */
function splitMap(isoPlaces: number): MapFile {
  const base = buildMap(layout, palette);
  const places = [
    { id: "p-a", name: "Alpha", category: "x", x: 0, y: 0 },
    { id: "p-b", name: "Beta", category: "x", x: 500, y: 0 },
    { id: "p-c", name: "Gamma", category: "x", x: 0, y: 500 },
    { id: "p-d", name: "Delta", category: "x", x: 500, y: 500 },
  ];
  return {
    formatVersion: 1,
    nodes: [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 500, y: 0 },
      { id: "c", x: 0, y: 500 },
      { id: "d", x: 500, y: 500 },
    ],
    roads: [
      { id: "ab", fromNodeId: "a", toNodeId: "b", width: 10, kind: "main" },
      { id: "cd", fromNodeId: "c", toNodeId: "d", width: 10, kind: "main" },
    ],
    places: isoPlaces === 2 ? [places[0]!, places[2]!, places[3]!] : [places[0]!, places[1]!, places[2]!],
    blockedAreas: [],
    props: [],
    style: base.style,
  };
}

function drive(game: Game, engine: Engine, startT: number): number {
  let t = startT;
  let frames = 0;
  while (game.getRunPhase() === "driving" && frames < CAP_FRAMES) {
    const controls = autopilotControls(game.getCar(), engine.getRemainingRoute());
    t += DT;
    frames += 1;
    game.frame(DT, t, controls);
  }
  return t;
}

describe("Game.nextRun on the city map", () => {
  it("gives a new destination from where the car stands, then can be driven", () => {
    const engine = engineFor(buildMap(layout, palette));
    const game = new Game({ engine, seed: 3 });
    const first = game.start();
    if (!first.ok) throw new Error(first.message);
    const t = drive(game, engine, 0);
    expect(game.getRunPhase()).toBe("arrived");
    const carBefore = { ...game.getCar() };

    const next = game.nextRun();
    if (!next.ok) throw new Error(next.message);

    expect(next.destination.id).not.toBe(first.destination.id);
    expect(game.getRunPhase()).toBe("driving");
    expect(game.getResult()).toBeUndefined();
    const summary = game.frame(0, t, NO_CONTROLS);
    expect(summary.elapsedMs).toBe(0);
    expect(summary.distanceUnits).toBe(0);
    expect(summary.result).toBeUndefined();
    const car = game.getCar();
    expect(car.x).toBe(carBefore.x);
    expect(car.y).toBe(carBefore.y);
    expect(car.speed).toBe(0);
    expect(Math.hypot(next.destination.x - car.x, next.destination.y - car.y)).toBeGreaterThanOrEqual(200);

    drive(game, engine, t);
    expect(game.getRunPhase()).toBe("arrived");
    const end = game.getCar();
    expect(Math.hypot(end.x - next.destination.x, end.y - next.destination.y)).toBeLessThanOrEqual(10);
    expect(game.getResult()!.elapsedMs).toBeGreaterThan(0);
  });
});

describe("Game.nextRun and start with unreachable places", () => {
  it("start skips an isolated place and picks the reachable one", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = new Game({ engine: engineFor(splitMap(1)), seed, startPlaceId: "p-a" });
      const started = game.start();
      expect(started.ok).toBe(true);
      if (started.ok) expect(started.destination.id).toBe("p-b");
    }
  });

  it("nextRun returns the plain message and phase ready when nothing is reachable", () => {
    const engine = engineFor(splitMap(2));
    const game = new Game({ engine, seed: 1, startPlaceId: "p-a" });
    const started = game.start();
    expect(started.ok).toBe(false);
    expect(game.getRunPhase()).toBe("ready");

    const next = game.nextRun();
    expect(next.ok).toBe(false);
    if (!next.ok) expect(next.message.length).toBeGreaterThan(0);
    expect(game.getRunPhase()).toBe("ready");
    expect(game.getDestination()).toBeUndefined();
    expect(engine.getRoute()).toBeUndefined();
  });

  it("nextRun after a run fails to ready when only an isolated place is left", () => {
    const engine = engineFor(splitMap(1));
    const game = new Game({ engine, seed: 1, startPlaceId: "p-a" });
    if (!game.startRunTo("p-b").ok) throw new Error("no run");
    const next = game.nextRun();
    expect(next.ok).toBe(false);
    if (!next.ok) expect(next.message.length).toBeGreaterThan(0);
    expect(game.getRunPhase()).toBe("ready");
    expect(game.getDestination()).toBeUndefined();
  });
});

describe("FrameSummary.message", () => {
  it("shows the engine's no-way text mid-run and keeps the run going", () => {
    const real = engineFor(buildMap(layout, palette));
    let noWay: NoWayResult | undefined;
    const engine = new Proxy(real, {
      get(target, prop) {
        if (prop === "getLastNoWayResult") return () => noWay;
        const value = Reflect.get(target, prop, target) as unknown;
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const game = new Game({ engine, seed: 1 });
    if (!game.start().ok) throw new Error("no run");
    expect(game.frame(DT, DT, NO_CONTROLS).message).toBeUndefined();

    noWay = { reason: "separate-parts", message: "There is no way from here." };
    const summary = game.frame(DT, 2 * DT, NO_CONTROLS);
    expect(summary.message).toBe("There is no way from here.");
    expect(summary.phase).toBe("driving");
  });
});

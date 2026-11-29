import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { MapFile } from "@kit/index.js";

import { layout } from "../src/city-layout";
import { Game } from "../src/game";
import { NO_CONTROLS } from "../src/input/controls";
import type { Controls } from "../src/input/controls";
import { buildMap } from "../src/map-builder";
import { palette } from "../src/palette";

const DT = 16.67;
const GAS: Controls = { throttle: true, brake: false, left: false, right: false };

function engineFor(map: MapFile): Engine {
  const engine = new Engine();
  const loaded = engine.loadMap(JSON.stringify(map));
  if ("errors" in loaded) throw new Error(loaded.errors[0]?.message);
  return engine;
}

/** Road a-b with places Alpha and Beta, a second road c-d with place Gamma. */
function splitMap(): MapFile {
  const base = buildMap(layout, palette);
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
    places: [
      { id: "p-a", name: "Alpha", category: "x", x: 0, y: 0 },
      { id: "p-b", name: "Beta", category: "x", x: 500, y: 0 },
      { id: "p-c", name: "Gamma", category: "x", x: 0, y: 500 },
    ],
    blockedAreas: [],
    props: [],
    style: base.style,
  };
}

function cityGame(): { game: Game; engine: Engine } {
  const engine = engineFor(buildMap(layout, palette));
  const game = new Game({ engine, seed: 5 });
  if (!game.start().ok) throw new Error("no run");
  return { game, engine };
}

describe("Game.chooseDestination", () => {
  it("a place selection starts a new run from where the car stands", () => {
    const { game, engine } = cityGame();
    let t = 0;
    for (let i = 0; i < 30; i++) game.frame(DT, (t += DT), GAS);
    const before = game.getCar();
    expect(game.frame(0, t, NO_CONTROLS).elapsedMs).toBeGreaterThan(0);
    const other = engine.getPlaces().find((p) => p.id !== game.getDestination()!.id && p.id !== "depot")!;

    const answer = game.chooseDestination({ kind: "place", placeId: other.id });

    expect(answer.ok).toBe(true);
    if (answer.ok) {
      expect(answer.destination!.id).toBe(other.id);
      expect(answer.routeLengthUnits).toBeGreaterThan(0);
    }
    expect(game.getRunPhase()).toBe("driving");
    expect(game.getDestination()!.id).toBe(other.id);
    const summary = game.frame(0, t, NO_CONTROLS);
    expect(summary.elapsedMs).toBe(0);
    expect(summary.distanceUnits).toBe(0);
    expect(game.getCar().x).toBe(before.x);
    expect(game.getCar().y).toBe(before.y);
    expect(game.getCar().speed).toBe(0);
    expect(game.getResult()).toBeUndefined();
    expect(engine.getRoute()).toBeDefined();
  });

  it("a point selection snapped to a road starts a run without a place", () => {
    const { game, engine } = cityGame();
    const car = game.getCar();
    const far = engine
      .getPlaces()
      .find((p) => Math.hypot(p.x - car.x, p.y - car.y) > 200 && p.id !== game.getDestination()!.id)!;

    const answer = game.chooseDestination({ kind: "point", point: { x: far.x + 1, y: far.y + 1 } });

    expect(answer.ok).toBe(true);
    if (answer.ok) expect(answer.destination).toBeUndefined();
    expect(game.getRunPhase()).toBe("driving");
    expect(game.getDestination()).toBeUndefined();
    expect(engine.getRoute()).toBeDefined();
  });

  it("a no-way selection keeps the old run unchanged", () => {
    const engine = engineFor(splitMap());
    const game = new Game({ engine, seed: 1, startPlaceId: "p-a" });
    if (!game.startRunTo("p-b").ok) throw new Error("no run");
    let t = 0;
    for (let i = 0; i < 20; i++) game.frame(DT, (t += DT), GAS);
    const elapsed = game.frame(0, t, NO_CONTROLS).elapsedMs;
    expect(elapsed).toBeGreaterThan(0);
    const carBefore = { ...game.getCar() };

    const answer = game.chooseDestination({ kind: "place", placeId: "p-c" });

    expect(answer.ok).toBe(false);
    if (!answer.ok) expect(answer.message.length).toBeGreaterThan(0);
    expect(game.getRunPhase()).toBe("driving");
    expect(game.getDestination()!.id).toBe("p-b");
    expect(engine.getRoute()).toBeDefined();
    expect(engine.getLastNoWayResult()).toBeUndefined();
    const after = game.frame(0, t, NO_CONTROLS);
    expect(after.elapsedMs).toBe(elapsed);
    expect(after.rerouted).toBe(false);
    expect(game.getCar()).toEqual(carBefore);
    const more = game.frame(DT, (t += DT), GAS);
    expect(more.elapsedMs).toBeGreaterThan(elapsed);
  });

  it("a selection the engine rejects keeps the old run unchanged", () => {
    const { game, engine } = cityGame();
    const dest = game.getDestination()!;

    const answer = game.chooseDestination({ kind: "point", point: { x: Number.NaN, y: 0 } });

    expect(answer.ok).toBe(false);
    if (!answer.ok) expect(answer.message.length).toBeGreaterThan(0);
    expect(game.getRunPhase()).toBe("driving");
    expect(game.getDestination()!.id).toBe(dest.id);
    expect(engine.getRoute()).toBeDefined();
  });
});

describe("Game.setOverlayOpen", () => {
  it("stops the car and the timer while open and resumes on close", () => {
    const { game } = cityGame();
    let t = 0;
    for (let i = 0; i < 20; i++) game.frame(DT, (t += DT), GAS);
    game.setOverlayOpen(true);
    const car = { ...game.getCar() };
    const elapsed = game.frame(0, t, NO_CONTROLS).elapsedMs;

    let last = game.frame(DT, (t += DT), GAS);
    for (let i = 0; i < 20; i++) last = game.frame(DT, (t += DT), GAS);

    expect(last.phase).toBe("paused");
    expect(game.getCar().x).toBe(car.x);
    expect(game.getCar().y).toBe(car.y);
    expect(last.elapsedMs).toBe(elapsed);

    game.setOverlayOpen(false);
    expect(game.getRunPhase()).toBe("driving");
    for (let i = 0; i < 20; i++) last = game.frame(DT, (t += DT), GAS);
    expect(last.elapsedMs).toBeGreaterThan(elapsed);
    expect(Math.hypot(game.getCar().x - car.x, game.getCar().y - car.y)).toBeGreaterThan(0);
  });

  it("a pick while open then close leaves the game driving", () => {
    const { game, engine } = cityGame();
    game.setOverlayOpen(true);
    const other = engine.getPlaces().find((p) => p.id !== game.getDestination()!.id && p.id !== "depot")!;
    expect(game.chooseDestination({ kind: "place", placeId: other.id }).ok).toBe(true);
    expect(game.getRunPhase()).toBe("driving");
    game.setOverlayOpen(false);
    expect(game.getRunPhase()).toBe("driving");
  });

  it("leaves a ready run ready and does not resume it", () => {
    const engine = engineFor(splitMap());
    const game = new Game({ engine, seed: 1, startPlaceId: "p-c" });
    expect(game.start().ok).toBe(false);
    game.setOverlayOpen(true);
    expect(game.getRunPhase()).toBe("ready");
    game.setOverlayOpen(false);
    expect(game.getRunPhase()).toBe("ready");
  });
});

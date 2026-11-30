// Test_Probe: only behind `?test`, read-only snapshot, only the listed members.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Game } from "../src/game.js";
import { createTestProbe, installTestProbe } from "../src/test-probe.js";
import type { ProbeDeps } from "../src/test-probe.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function deps(game: Game, overrides: Partial<ProbeDeps> = {}): ProbeDeps {
  return { game, getCamera: () => undefined, nowMs: () => 1000, ...overrides };
}

function started(): Game {
  const game = new Game({ mapText: clinicText });
  expect(game.start(0).ok).toBe(true);
  return game;
}

describe("installTestProbe", () => {
  it("sets nothing without the test query", () => {
    for (const search of ["", "?", "?seed=1", "?tested", "?x=test"]) {
      const target: { __roomFinder?: unknown } = {};
      expect(installTestProbe(target, deps(started()), search)).toBe(false);
      expect("__roomFinder" in target).toBe(false);
    }
  });

  it("sets the probe with ?test", () => {
    const target: { __roomFinder?: unknown } = {};
    expect(installTestProbe(target, deps(started()), "?test")).toBe(true);
    expect(target.__roomFinder).toBeDefined();
    const other: { __roomFinder?: unknown } = {};
    expect(installTestProbe(other, deps(started()), "?a=1&test")).toBe(true);
  });
});

describe("createTestProbe", () => {
  it("exposes only the snapshot, setPosition and getPlaces", () => {
    const probe = createTestProbe(deps(started()));
    expect(Object.keys(probe).sort()).toEqual(["getPlaces", "getSnapshot", "setPosition"]);
    expect(Object.isFrozen(probe)).toBe(true);
  });

  it("snapshot has exactly the listed fields", () => {
    const snap = createTestProbe(deps(started())).getSnapshot();
    expect(Object.keys(snap).sort()).toEqual(
      ["camera", "destination", "position", "rerouteCount", "routeLength", "steps"].sort(),
    );
    expect(snap.position).not.toBeNull();
    expect(snap.routeLength).toBeNull();
    expect(snap.steps).toEqual([]);
    expect(snap.camera).toBeNull();
  });

  it("snapshot is a frozen copy: mutating it does not change the game", () => {
    const game = started();
    game.chooseDestination("office-billing");
    const probe = createTestProbe(deps(game));
    const snap = probe.getSnapshot();
    expect(Object.isFrozen(snap)).toBe(true);
    expect(Object.isFrozen(snap.steps)).toBe(true);
    expect(snap.steps.length).toBeGreaterThan(0);
    const stepsBefore = [...snap.steps];
    const engine = game.getEngine()!;
    const positionBefore = { ...engine.getPosition()! };
    expect(() => {
      (snap as { rerouteCount: number }).rerouteCount = 99;
    }).toThrow();
    expect(() => (snap.steps as string[]).push("x")).toThrow();
    expect(() => {
      (snap.position as { x: number }).x = -5;
    }).toThrow();
    const again = probe.getSnapshot();
    expect(again).not.toBe(snap);
    expect(again.steps).toEqual(stepsBefore);
    expect(engine.getPosition()).toEqual(positionBefore);
    expect(game.getSteps().map((s) => s.text)).toEqual(stepsBefore);
    expect(again.destination.id).toBe("office-billing");
    expect(again.routeLength).toBeGreaterThan(0);
  });

  it("returns the camera as a frozen copy", () => {
    const camera = { centerX: 1, centerY: 2, zoom: 3, rotationDegrees: 0, viewportWidth: 10, viewportHeight: 20 };
    const probe = createTestProbe(deps(started(), { getCamera: () => camera }));
    const snap = probe.getSnapshot();
    expect(snap.camera).toEqual(camera);
    expect(snap.camera).not.toBe(camera);
    expect(() => {
      (snap.camera as { zoom: number }).zoom = 9;
    }).toThrow();
    expect(camera.zoom).toBe(3);
  });

  it("getPlaces lists every Room as frozen copies", () => {
    const game = started();
    const places = createTestProbe(deps(game)).getPlaces();
    expect(places.length).toBe(game.getRooms().length);
    expect(Object.isFrozen(places)).toBe(true);
    expect(Object.keys(places[0]!).sort()).toEqual(["id", "name", "x", "y"]);
    expect(() => {
      (places[0] as { x: number }).x = 0;
    }).toThrow();
  });

  it("setPosition feeds the engine with the clock value it was given", () => {
    const game = started();
    const seen: number[] = [];
    const engine = game.getEngine()!;
    const original = engine.feedPosition.bind(engine);
    engine.feedPosition = (position, nowMs) => {
      seen.push(nowMs);
      return original(position, nowMs);
    };
    const probe = createTestProbe(deps(game, { nowMs: () => 4242 }));
    const target = game.getRooms().find((r) => r.id === "office-billing")!;
    probe.setPosition(target.x, target.y);
    expect(seen).toEqual([4242]);
    const position = engine.getPosition()!;
    expect(position.x).toBe(target.x);
    expect(position.y).toBe(target.y);
    expect(game.getStartRoomId()).toBeUndefined();
  });

  it("setPosition never throws on bad numbers and keeps the position", () => {
    const game = started();
    const probe = createTestProbe(deps(game));
    const before = { ...game.getEngine()!.getPosition()! };
    expect(() => probe.setPosition(Number.NaN, 5)).not.toThrow();
    expect(game.getEngine()!.getPosition()).toEqual(before);
  });
});

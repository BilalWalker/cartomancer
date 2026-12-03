import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Game } from "../src/game.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function started(text = clinicText): Game {
  const game = new Game({ mapText: text });
  expect(game.start(0).ok).toBe(true);
  return game;
}

function nameOf(game: Game, id: string): string {
  return game.getRooms().find((r) => r.id === id)!.name;
}

describe("default Start_Spot", () => {
  it("feeds the entrance position at start so the view has something to draw", () => {
    const game = started();
    const entrance = game.getRooms().find((r) => r.id === "entrance")!;
    expect(game.getStartRoomId()).toBe("entrance");
    expect(game.getEngine()!.getPosition()).toMatchObject({ x: entrance.x, y: entrance.y });
    expect(game.getDestinationRoomId()).toBeUndefined();
    expect(game.getSteps()).toEqual([]);
  });
});

describe("chooseDestination", () => {
  it("sets the destination, finds a route and builds Steps ending at the Room", () => {
    const game = started();
    const outcome = game.chooseDestination("waiting-north");
    expect(outcome.routeFound).toBe(true);
    expect(outcome.message).toBe(voice.destinationSetTo(nameOf(game, "waiting-north")));
    expect(outcome.steps.length).toBeGreaterThan(0);
    expect(outcome.steps.at(-1)!.text).toMatch(
      new RegExp(`^(Walk \\d+ m\\. )?${nameOf(game, "waiting-north")} (is ahead|is on your (left|right))\\. You are there\\.$`),
    );
    expect(game.getEngine()!.getRoute()).toBeDefined();
    expect(game.getSteps()).toBe(outcome.steps);
    expect(game.getLastUsedChooser()).toBe("destination");
  });

  it("says already there and does not call setDestination for the same Room", () => {
    const game = started();
    game.chooseDestination("waiting-north");
    const outcome = game.chooseDestination("entrance");
    expect(outcome.message).toBe(voice.alreadyThere(nameOf(game, "entrance")));
    expect(outcome.routeFound).toBe(false);
    expect(outcome.steps).toEqual([]);
    expect(game.getEngine()!.getRoute()).toBeUndefined();
  });

  it("does not call setDestination for the same Room even on a fresh game", () => {
    const game = started();
    const engine = game.getEngine()!;
    let calls = 0;
    const original = engine.setDestination.bind(engine);
    engine.setDestination = (d) => {
      calls += 1;
      return original(d);
    };
    game.chooseDestination("entrance");
    expect(calls).toBe(0);
  });

  it("refuses an unknown Room with the unknown-place line and keeps the older Steps", () => {
    const game = started();
    const before = game.chooseDestination("waiting-north").steps;
    const outcome = game.chooseDestination("no-such-room");
    expect(outcome.message).toBe(voice.unknownPlace("no-such-room"));
    expect(outcome.steps).toBe(before);
    expect(game.getDestinationRoomId()).toBe("waiting-north");
  });
});

describe("chooseStart", () => {
  it("sets and feeds the position at the Room and keeps the destination", () => {
    const game = started();
    game.chooseDestination("waiting-north");
    const outcome = game.chooseStart("reception", 5);
    const reception = game.getRooms().find((r) => r.id === "reception")!;
    expect(game.getEngine()!.getPosition()).toMatchObject({ x: reception.x, y: reception.y });
    expect(game.getStartRoomId()).toBe("reception");
    expect(game.getDestinationRoomId()).toBe("waiting-north");
    expect(outcome.routeFound).toBe(true);
    expect(outcome.message).toBe(voice.startSetTo(nameOf(game, "reception")));
    expect(game.getLastUsedChooser()).toBe("start");
  });

  it("with no destination yet, sets only the position and shows no Steps", () => {
    const game = started();
    const outcome = game.chooseStart("reception", 5);
    expect(outcome.steps).toEqual([]);
    expect(outcome.routeFound).toBe(false);
    expect(game.getEngine()!.getRoute()).toBeUndefined();
  });

  it("choosing the destination Room as start says already there with no Steps", () => {
    const game = started();
    game.chooseDestination("waiting-north");
    const outcome = game.chooseStart("waiting-north", 5);
    expect(outcome.message).toBe(voice.alreadyThere(nameOf(game, "waiting-north")));
    expect(outcome.steps).toEqual([]);
    expect(game.getEngine()!.getRoute()).toBeUndefined();
  });
});

describe("applySelection", () => {
  it("applies a Room tap to the destination by default", () => {
    const game = started();
    const outcome = game.applySelection({ kind: "place", placeId: "waiting-north" }, 1);
    expect(game.getDestinationRoomId()).toBe("waiting-north");
    expect(game.getStartRoomId()).toBe("entrance");
    expect(outcome.routeFound).toBe(true);
  });

  it("applies a Room tap to the start when that Chooser was used last", () => {
    const game = started();
    game.chooseStart("reception", 1);
    game.applySelection({ kind: "place", placeId: "waiting-north" }, 2);
    expect(game.getStartRoomId()).toBe("waiting-north");
    expect(game.getDestinationRoomId()).toBeUndefined();
  });

  it("snaps a tapped spot for the destination and announces the point used", () => {
    const game = started();
    const outcome = game.applySelection({ kind: "point", point: { x: 25, y: 8 } }, 1);
    expect(outcome.routeFound).toBe(true);
    expect(outcome.message).toBe(voice.destinationSnapped(25, 10));
    expect(game.getDestinationRoomId()).toBeUndefined();
    const last = outcome.steps.at(-1)!;
    expect(last.text).toBe(
      voice.stepArrival(voice.tappedSpotName(), "ahead", `${Math.round(last.distanceWorldUnits)} m`),
    );
    expect(last.text).toMatch(/^Walk \d+ m\. /);
  });

  it("snaps a tapped spot for the start, feeds it, and announces the point used", () => {
    const game = started();
    game.chooseStart("reception", 1);
    const outcome = game.applySelection({ kind: "point", point: { x: 25, y: 8 } }, 2);
    expect(outcome.message).toBe(voice.startSnapped(25, 10));
    expect(game.getStartRoomId()).toBeUndefined();
    expect(game.getEngine()!.getPosition()).toMatchObject({ x: 25, y: 10 });
  });
});

describe("no way", () => {
  function islandText(): string {
    const copy = JSON.parse(clinicText) as {
      nodes: unknown[];
      roads: unknown[];
      places: unknown[];
    };
    copy.nodes.push({ id: "island-a", x: 20, y: 20 }, { id: "island-b", x: 60, y: 20 });
    copy.roads.push({
      id: "island-road",
      fromNodeId: "island-a",
      toNodeId: "island-b",
      width: 6,
      kind: "corridor",
    });
    copy.places.push({ id: "island-room", name: "Island Room", category: "exam", x: 40, y: 20 });
    return JSON.stringify(copy);
  }

  it("tells the reason through the voice with no route and no Steps", () => {
    const game = started(islandText());
    const outcome = game.chooseDestination("island-room");
    const result = game.getEngine()!.getLastNoWayResult()!;
    expect(result).toBeDefined();
    expect(outcome.message).toBe(voice.noWay(result.reason, result.message));
    expect(outcome.message).toContain(result.message);
    expect(outcome.routeFound).toBe(false);
    expect(outcome.steps).toEqual([]);
    expect(game.getEngine()!.getRoute()).toBeUndefined();
  });

  it("a failed route clears the older Steps", () => {
    const game = started(islandText());
    const good = game.chooseDestination("waiting-north");
    expect(good.steps.length).toBeGreaterThan(0);
    const bad = game.chooseDestination("island-room");
    expect(bad.steps).toEqual([]);
    expect(game.getSteps()).toEqual([]);
  });

  it("a start move that makes the route fail clears the older Steps", () => {
    const game = started(islandText());
    game.chooseDestination("waiting-north");
    const bad = game.chooseStart("island-room", 3);
    expect(bad.routeFound).toBe(false);
    expect(game.getSteps()).toEqual([]);
    expect(bad.message).toContain(game.getEngine()!.getLastNoWayResult()!.message);
  });
});

// Moving, rerouting and the route link in `Game`, with the real clinic map.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Game } from "../src/game.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");
const ORIGIN = "https://example.test/room-finder/";

function started(): Game {
  const game = new Game({ mapText: clinicText });
  expect(game.start(0).ok).toBe(true);
  return game;
}

function nameOf(game: Game, id: string): string {
  return game.getRooms().find((r) => r.id === id)!.name;
}

describe("Game.step", () => {
  it("feeds one new position with the heading of the move and the given time", () => {
    const game = started();
    const engine = game.getEngine()!;
    // The visitor stands at the Entrance centre (30, 42.75); the step starts
    // from the corridor end (30, 40) the centre snaps to, and is one metre long.
    expect(engine.getPosition()).toMatchObject({ x: 30, y: 42.75 });
    const outcome = game.step("forward", 500);
    const after = engine.getPosition()!;
    expect(Math.hypot(after.x - 30, after.y - 40)).toBeCloseTo(1, 6);
    expect(after.headingDegrees).toBeCloseTo(270, 6);
    // The visitor is no longer at the entrance Room: the page must redraw.
    expect(outcome.changed).toBe(true);
    expect(outcome.message).toBe("");
    expect(game.getStartRoomId()).toBeUndefined();
  });

  it("stays quiet on later steps while on the route", () => {
    const game = started();
    game.chooseDestination("office-billing");
    game.step("forward", 100);
    // 16 steps of 1 m in all: the route goes 6 m north, then 12 m to the junction at (30, 22).
    for (let i = 0; i < 15; i += 1) {
      const outcome = game.step("forward", 200 + i * 100);
      expect(outcome.changed).toBe(false);
      expect(outcome.message).toBe("");
    }
    expect(game.getEngine()!.getRerouteCount()).toBe(0);
  });

  it("does nothing before a map is loaded", () => {
    const game = new Game({ mapText: "not json" });
    game.start(0);
    expect(game.step("forward", 0)).toMatchObject({ changed: false, message: "" });
    expect(game.frame(0)).toMatchObject({ changed: false, message: "" });
  });
});

describe("rerouting", () => {
  it("says the reroute line once and replaces the Steps when the visitor leaves the route", () => {
    const game = started();
    game.chooseDestination("office-billing");
    const oldSteps = game.getSteps();
    const engine = game.getEngine()!;
    // A spot on the corridor north of the junction (30, 22), 6 m off the route west along the middle corridor.
    engine.feedPosition({ x: 30, y: 16, headingDegrees: 90 }, 1000);
    const lines: string[] = [];
    let latest = oldSteps;
    for (let i = 0; i < 6; i += 1) {
      const outcome = game.frame(1100 + i * 600);
      if (outcome.message !== "") lines.push(outcome.message);
      if (outcome.changed) latest = outcome.steps;
    }
    expect(lines).toEqual([voice.rerouteNotice()]);
    expect(engine.getRerouteCount()).toBe(1);
    expect(latest.length).toBeGreaterThan(0);
    expect(latest).not.toEqual(oldSteps);
    expect(game.getSteps()).toBe(latest);
  });
});

describe("move me here", () => {
  it("feeds the snapped point directly while on, and then plans from there", () => {
    const game = started();
    game.chooseDestination("office-billing");
    game.setPlaceMode(true);
    const outcome = game.applySelection({ kind: "point", point: { x: 25, y: 8 } }, 700);
    expect(game.getEngine()!.getPosition()).toMatchObject({ x: 25, y: 10 });
    expect(outcome.message).toBe(voice.startSnapped(25, 10));
    expect(outcome.routeFound).toBe(true);
    expect(game.getStartRoomId()).toBeUndefined();
    expect(game.getDestinationRoomId()).toBe("office-billing");
  });

  it("a Room tap while on places the visitor at that Room", () => {
    const game = started();
    game.setPlaceMode(true);
    const outcome = game.applySelection({ kind: "place", placeId: "reception" }, 700);
    expect(game.getStartRoomId()).toBe("reception");
    expect(outcome.message).toBe(voice.startSetTo(nameOf(game, "reception")));
  });

  it("a tap far from the floor lands on the nearest corridor point and says which", () => {
    const game = started();
    game.setPlaceMode(true);
    const outcome = game.applySelection({ kind: "point", point: { x: 5000, y: 5000 } }, 700);
    expect(game.getEngine()!.getPosition()).toMatchObject({ x: 54, y: 34 });
    expect(outcome.message).toBe(voice.startSnapped(54, 34));
  });

  it("when off, a tap chooses a destination as before", () => {
    const game = started();
    game.setPlaceMode(true);
    game.setPlaceMode(false);
    game.applySelection({ kind: "place", placeId: "waiting-north" }, 700);
    expect(game.getDestinationRoomId()).toBe("waiting-north");
    expect(game.getStartRoomId()).toBe("entrance");
  });
});

describe("Route_Link", () => {
  it("opens a link with both Rooms: position, destination, route and Steps", () => {
    const game = started();
    const outcome = game.applyRouteLink("#from=reception&to=waiting-north", 0);
    expect(game.getStartRoomId()).toBe("reception");
    expect(game.getDestinationRoomId()).toBe("waiting-north");
    expect(outcome.routeFound).toBe(true);
    expect(outcome.steps.at(-1)!.text).toMatch(
      new RegExp(`^(Walk \\d+ m\\. )?${nameOf(game, "waiting-north")} (is ahead|is on your (left|right))\\. You are there\\.$`),
    );
    expect(game.getEngine()!.getRoute()).toBeDefined();
  });

  it("an unknown destination id is told and dropped, with no route", () => {
    const game = started();
    const outcome = game.applyRouteLink("#from=reception&to=no-such-room", 0);
    expect(outcome.message).toContain(voice.unknownPlace("no-such-room"));
    expect(outcome.routeFound).toBe(false);
    expect(game.getDestinationRoomId()).toBeUndefined();
    expect(game.getEngine()!.getRoute()).toBeUndefined();
    expect(game.getStartRoomId()).toBe("reception");
  });

  it("an unknown start id is told and dropped; the destination still gets a route", () => {
    const game = started();
    const outcome = game.applyRouteLink("#from=nowhere&to=waiting-north", 0);
    expect(outcome.message).toContain(voice.unknownPlace("nowhere"));
    expect(game.getStartRoomId()).toBe("entrance");
    expect(game.getDestinationRoomId()).toBe("waiting-north");
    expect(outcome.routeFound).toBe(true);
  });

  it("two unknown ids change nothing", () => {
    const game = started();
    game.chooseDestination("exam-1");
    const outcome = game.applyRouteLink("#from=a&to=b", 0);
    expect(outcome.message).toBe(`${voice.unknownPlace("a")} ${voice.unknownPlace("b")}`);
    expect(game.getDestinationRoomId()).toBe("exam-1");
    expect(outcome.routeFound).toBe(true);
  });

  it("a malformed fragment gives the plain incomplete-link line", () => {
    const game = started();
    expect(game.applyRouteLink("#nonsense", 0).message).toBe(voice.routeLinkIncomplete());
  });

  it("the current link names the chosen start and destination, and round-trips", () => {
    const game = started();
    expect(game.currentRouteLink(ORIGIN)).toBeUndefined();
    game.chooseStart("reception", 0);
    game.chooseDestination("exam-3");
    const link = game.currentRouteLink(ORIGIN)!;
    expect(link).toBe(`${ORIGIN}#from=reception&to=exam-3`);
    const other = started();
    other.applyRouteLink(link.slice(link.indexOf("#")), 0);
    expect(other.getStartRoomId()).toBe("reception");
    expect(other.getDestinationRoomId()).toBe("exam-3");
  });

  it("has no link when the start is a tapped spot", () => {
    const game = started();
    game.chooseDestination("exam-3");
    game.setLastUsedChooser("start");
    game.applySelection({ kind: "point", point: { x: 25, y: 8 } }, 0);
    expect(game.currentRouteLink(ORIGIN)).toBeUndefined();
  });
});

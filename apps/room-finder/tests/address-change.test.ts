// The page follows a new Route_Link in the address without a reload
// (Requirement 16), with the real clinic map.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createAddressFollower } from "../src/link/address-follower.js";
import type { ChoiceOutcome } from "../src/game.js";
import { Game } from "../src/game.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function setup() {
  const game = new Game({ mapText: clinicText });
  expect(game.start(0).ok).toBe(true);
  const shown: ChoiceOutcome[] = [];
  const follower = createAddressFollower({ game, nowMs: () => 0, show: (o) => shown.push(o) });
  return { game, shown, follower };
}

describe("address changes without a reload", () => {
  it("applies a new Route_Link as on load (16.1)", () => {
    const changed = setup();
    changed.follower.onHashChange("#from=reception&to=exam-3");
    const loaded = setup();
    loaded.follower.applyOnLoad("#from=reception&to=exam-3");
    expect(changed.game.getStartRoomId()).toBe("reception");
    expect(changed.game.getDestinationRoomId()).toBe("exam-3");
    expect(changed.game.getSteps().length).toBeGreaterThan(0);
    expect(changed.shown).toEqual(loaded.shown);
  });

  it("tells a place not on the floor and drops that half (16.2)", () => {
    const { game, shown, follower } = setup();
    follower.onHashChange("#from=reception&to=no-such-room");
    expect(shown).toHaveLength(1);
    expect(shown[0]!.message).toContain(voice.unknownPlace("no-such-room"));
    expect(game.getStartRoomId()).toBe("reception");
    expect(game.getDestinationRoomId()).toBeUndefined();
    expect(shown[0]!.routeFound).toBe(false);
  });

  it("still tells a place not on the floor when the route is trivial (16.2)", () => {
    const { shown, follower } = setup();
    follower.onHashChange("#from=nowhere-0&to=entrance");
    expect(shown[0]!.message).toContain(voice.unknownPlace("nowhere-0"));
    expect(shown[0]!.message).toContain(voice.alreadyThere("Entrance"));
  });

  it("keeps the current choice when the address has no Route_Link part (16.3)", () => {
    const { game, shown, follower } = setup();
    follower.onHashChange("#from=reception&to=exam-3");
    shown.length = 0;
    follower.onHashChange("");
    follower.onHashChange("#top");
    expect(shown).toEqual([]);
    expect(game.getStartRoomId()).toBe("reception");
    expect(game.getDestinationRoomId()).toBe("exam-3");
    expect(game.getSteps().length).toBeGreaterThan(0);
  });

  it("does not apply again a link the page itself wrote (16.4)", () => {
    const { game, shown, follower } = setup();
    game.chooseDestination("exam-1");
    follower.noteWritten("https://example.test/#from=entrance&to=exam-1");
    // A later echo of that same address must change nothing.
    follower.onHashChange("#from=entrance&to=exam-1");
    expect(shown).toEqual([]);
    // A different address still applies.
    follower.onHashChange("#from=reception&to=exam-3");
    expect(shown).toHaveLength(1);
    expect(game.getDestinationRoomId()).toBe("exam-3");
  });

  it("applies on load only when the address has a fragment", () => {
    const { shown, follower } = setup();
    follower.applyOnLoad("");
    expect(shown).toEqual([]);
    follower.applyOnLoad("#nonsense");
    expect(shown[0]!.message).toBe(voice.routeLinkIncomplete());
  });
});

// Every pair of Rooms gives at least one Step, also when both Rooms stand
// at the same point of a corridor and the route between them has no length.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Game } from "../src/game.js";
import { buildSteps } from "../src/steps/step-builder.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

describe("Steps between any two Rooms", () => {
  it("ends with the arrival Step for every pair of the clinic", () => {
    const ids = new Game({ mapText: clinicText }).getRooms().map((room) => room.id);
    const without: string[] = [];
    for (const from of ids) {
      for (const to of ids) {
        if (from === to) continue;
        const game = new Game({ mapText: clinicText });
        expect(game.start(0).ok).toBe(true);
        if (from !== game.getStartRoomId()) game.chooseStart(from, 1000);
        const outcome = game.chooseDestination(to);
        if (!outcome.routeFound) continue;
        const name = game.getRooms().find((room) => room.id === to)!.name;
        const last = outcome.steps.at(-1)?.text ?? "";
        if (!last.startsWith(name) || !last.endsWith("You are there.")) without.push(`${from} to ${to}`);
      }
    }
    expect(without).toEqual([]);
  });
});

describe("two Rooms at the same point of a corridor", () => {
  it("gives the arrival Step and says the destination is set", () => {
    const map = JSON.parse(clinicText) as { places: Array<{ id: string; x: number; y: number }> };
    const first = map.places[1]!;
    const second = map.places[2]!;
    second.x = first.x;
    second.y = first.y;
    const game = new Game({ mapText: JSON.stringify(map) });
    expect(game.start(0).ok).toBe(true);
    game.chooseStart(first.id, 1000);
    const outcome = game.chooseDestination(second.id);
    const name = game.getRooms().find((room) => room.id === second.id)!.name;
    expect(outcome.routeFound).toBe(true);
    expect(outcome.steps.map((step) => step.text)).toEqual([voice.stepArrival(name, "ahead")]);
  });
});

describe("buildSteps on a found route without parts", () => {
  it("gives the arrival Step alone, with no distance", () => {
    const route = { parts: [], length: 0 } as unknown as Parameters<typeof buildSteps>[0];
    expect(buildSteps(route, "Lab", { x: 3, y: 4 })).toEqual([
      { distanceWorldUnits: 0, text: voice.stepArrival("Lab", "ahead") },
    ]);
  });
});

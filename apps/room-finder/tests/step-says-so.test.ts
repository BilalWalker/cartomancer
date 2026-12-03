// A press of a step button that does not move the visitor says so. The
// sequence below was seen on the page: after "Step left" several times at a
// junction the visitor had turned on the spot without a word, and "Step
// forward" then walked a way nobody expected, so the walker looked stuck.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { Game } from "../src/game.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function start() {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  let t = 100;
  const at = () => game.getEngine()!.getPosition()!;
  const press = (direction: "forward" | "back" | "left" | "right") => {
    const before = at();
    const outcome = game.step(direction, (t += 100));
    const after = at();
    return { outcome, moved: before.x !== after.x || before.y !== after.y, before, after };
  };
  return { game, press, at };
}

describe("a step that does not move the visitor", () => {
  it("replays the stuck sequence: every press moves the visitor or says why not", () => {
    const s = start();
    s.game.chooseDestination("reception");
    type Direction = "forward" | "back" | "left" | "right";
    const presses: Direction[] = [
      ...Array<Direction>(6).fill("forward"),
      ...Array<Direction>(5).fill("left"),
      ...Array<Direction>(3).fill("forward"),
    ];
    let silent = 0;
    let turnedOnSpot = 0;
    for (const direction of presses) {
      const result = s.press(direction);
      if (!result.moved && result.outcome.message === "") silent += 1;
      if (!result.moved && (direction === "left" || direction === "right")) {
        turnedOnSpot += 1;
        expect(result.outcome.message).toBe(voice.turnedOnSpot(direction));
        expect(result.outcome.changed).toBe(true);
        expect(result.after.headingDegrees).not.toBe(result.before.headingDegrees);
      }
    }
    expect(silent).toBe(0);
    // Two of the five left presses found no side corridor.
    expect(turnedOnSpot).toBe(2);
  });

  it("says that the corridor ends when forward has nowhere to go", () => {
    const s = start();
    // From the Entrance the corridor runs north; turn round and walk to its end.
    s.game.chooseDestination("reception");
    let last = s.press("back");
    for (let i = 0; i < 6 && last.moved; i += 1) last = s.press("back");
    expect(last.moved).toBe(false);
    expect(last.outcome.message).toBe(voice.cannotStep("back"));
    expect(last.after).toEqual(last.before);
  });

  it("says nothing extra for a step that moves", () => {
    const s = start();
    s.game.chooseDestination("reception");
    const result = s.press("forward");
    expect(result.moved).toBe(true);
    expect(result.outcome.message).toBe("");
  });

  it("names the side in the line", () => {
    expect(voice.turnedOnSpot("left")).toContain("on your left");
    expect(voice.turnedOnSpot("right")).toContain("on your right");
    expect(voice.stepHelp()).toContain("turn on the spot");
  });
});

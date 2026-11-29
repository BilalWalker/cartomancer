// Feature: city-run, Property 15: Autopilot arrives
// **Validates: Requirements 1.6, 5.7**
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { autopilotControls } from "../src/autopilot";
import { DEPOT_ID, layout } from "../src/city-layout";
import { Game } from "../src/game";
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

const targets = layout.places.filter((p) => p.id !== DEPOT_ID);

describe("Property 15: the autopilot arrives at every place from the depot", () => {
  it("has places to check", () => {
    expect(targets.length).toBeGreaterThan(0);
  });

  it.each(targets.map((p) => [p.id, p.name]))("arrives at %s (%s) within 300 s", (id) => {
    const engine = makeEngine();
    const game = new Game({ engine, seed: 1 });
    const started = game.startRunTo(id);
    if (!started.ok) throw new Error(started.message);

    let t = 0;
    let frames = 0;
    while (game.getRunPhase() === "driving" && frames < CAP_FRAMES) {
      const controls = autopilotControls(game.getCar(), engine.getRemainingRoute());
      t += DT;
      frames += 1;
      game.frame(DT, t, controls);
    }
    expect(game.getRunPhase()).toBe("arrived");
  });
});

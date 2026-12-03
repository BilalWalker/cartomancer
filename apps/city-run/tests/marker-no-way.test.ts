// A run to the player's own marker shows the kit's no-way sentence in the
// same way as a run to a named place, when a new route finds no way.
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { NoWayResult } from "@kit/index.js";

import { Game } from "../src/game.js";
import { NO_CONTROLS } from "../src/input/controls.js";
import { buildPlan } from "../src/maps/build-plan.js";
import { planMapText } from "../src/maps/plan-files.js";
import { twinPlan } from "../src/maps/twin-plan.js";

const DT = 1000 / 60;

function gameWithNoWay(): { game: Game; say: (result: NoWayResult | undefined) => void } {
  const real = new Engine();
  expect(real.loadMap(planMapText(twinPlan))).not.toHaveProperty("errors");
  let noWay: NoWayResult | undefined;
  const engine = new Proxy(real, {
    get(target, prop) {
      if (prop === "getLastNoWayResult") return () => noWay;
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const game = new Game({ engine, seed: 3 });
  expect(game.start().ok).toBe(true);
  return { game, say: (result) => (noWay = result) };
}

describe("no way to the player's marker in the middle of a run", () => {
  it("passes the kit's sentence and its reason on, and keeps the run going", () => {
    const { game, say } = gameWithNoWay();
    const { layout } = buildPlan(twinPlan);
    const spot = layout.nodes.find((n) => n.id.startsWith("e-ring~") && n.x > 2300)!;
    expect(game.chooseDestination({ kind: "point", point: { x: spot.x, y: spot.y } }).ok).toBe(true);
    expect(game.frame(DT, DT, NO_CONTROLS).message).toBeUndefined();

    say({ reason: "separate-parts", message: "There is no way from here." });
    const summary = game.frame(DT, 2 * DT, NO_CONTROLS);
    expect(summary.message).toBe("There is no way from here.");
    expect(summary.messageReason).toBe("separate-parts");
    expect(summary.phase).toBe("driving");
  });
});

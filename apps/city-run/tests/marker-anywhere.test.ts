import { describe, expect, it, vi } from "vitest";
import { Engine } from "@kit/index.js";

import { Game } from "../src/game.js";
import { NO_CONTROLS } from "../src/input/controls.js";
import { buildPlan } from "../src/maps/build-plan.js";
import { planMapText } from "../src/maps/plan-files.js";
import { twinPlan } from "../src/maps/twin-plan.js";
import { Views } from "../src/views.js";
import { hudDestination, markerName } from "../src/voice.js";

describe("a marker anywhere on the map", () => {
  it("asks the kit's full map to accept a spot anywhere", () => {
    let options: Record<string, unknown> = {};
    const handle = { resize: vi.fn(), destroy: vi.fn() };
    const views = new Views({
      engine: { getMap: () => undefined, getPosition: () => undefined } as never,
      mountTiltedView: vi.fn(() => handle) as never,
      mountMinimap: vi.fn(() => handle) as never,
      mountFullMap: vi.fn((_c: unknown, _e: unknown, given: Record<string, unknown>) => {
        options = given;
        return handle;
      }) as never,
      hud: { showNotice: vi.fn(), showError: vi.fn() },
      canvases: { main: {} as HTMLCanvasElement, mini: {} as HTMLCanvasElement },
      onSelect: vi.fn(),
      liveRegion: {} as HTMLElement,
    });
    views.openFullMap({} as HTMLCanvasElement);
    expect(options.selectAnywhere).toBe(true);
  });

  it("starts a run to a marked spot and calls it the player's marker", () => {
    const engine = new Engine();
    expect(engine.loadMap(planMapText(twinPlan))).not.toHaveProperty("errors");
    const game = new Game({ engine, seed: 3 });
    expect(game.start().ok).toBe(true);
    // A road node on the far shore: what the full map delivers for a spot marked near it.
    const { layout } = buildPlan(twinPlan);
    const spot = layout.nodes.find((n) => n.id.startsWith("e-ring~") && n.x > 2300)!;
    const answer = game.chooseDestination({ kind: "point", point: { x: spot.x, y: spot.y } });
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    expect(answer.destination).toBeUndefined();
    expect(answer.routeLengthUnits).toBeGreaterThan(1000);
    const summary = game.frame(0, 0, NO_CONTROLS);
    expect(summary.destinationName).toBe(markerName());
    expect(hudDestination(markerName())).toBe("To: your marker");
  });

  it("names a place by its own name, not as a marker", () => {
    const engine = new Engine();
    engine.loadMap(planMapText(twinPlan));
    const game = new Game({ engine, seed: 3 });
    game.start();
    expect(game.chooseDestination({ kind: "place", placeId: "midway" }).ok).toBe(true);
    expect(game.frame(0, 0, NO_CONTROLS).destinationName).toBe("Midway");
  });
});

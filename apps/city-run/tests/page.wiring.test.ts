import { describe, expect, it } from "vitest";
import { autopilotControls } from "../src/autopilot.js";
import { ELEMENT_IDS } from "../src/ui/ids.js";
import { setup } from "./helpers/page-stubs.js";
import type { Setup } from "./helpers/page-stubs.js";

function openOverlay(s: Setup): void {
  s.keyEvent("keydown", "KeyM");
}

function driveToArrival(s: Setup): void {
  s.page.setControlsOverride((car) => autopilotControls(car, s.engine.getRoute()));
  for (let i = 0; i < 40000 && s.el(ELEMENT_IDS.result).hidden; i++) s.step();
}

describe("createPage: map error", () => {
  it("shows the message, starts no run and still builds the controls", () => {
    const s = setup("this is not a map");
    expect(s.text(ELEMENT_IDS.hudMessage).length).toBeGreaterThan(0);
    expect(s.el(ELEMENT_IDS.hudMessage).attrs.get("data-kind")).toBe("error");
    expect(s.page.getGame()).toBeUndefined();
    expect(s.mounts.mountTiltedView).not.toHaveBeenCalled();
    expect(s.el(ELEMENT_IDS.touchControlsSlot).children[0]!.children).toHaveLength(4);
    s.page.start();
    expect(() => s.step(3)).not.toThrow();
    expect(() => s.keyEvent("keydown", "KeyM")).not.toThrow();
    expect(s.page.isOverlayOpen()).toBe(false);
    s.page.dispose();
  });
});

describe("createPage: driving", () => {
  it("shows a destination, mounts the views once, builds touch controls, and drives", () => {
    const s = setup();
    s.page.start();
    s.step();
    expect(s.text(ELEMENT_IDS.hudDestination)).toMatch(/^To: \S/);
    expect(s.mounts.mountTiltedView).toHaveBeenCalledTimes(1);
    expect(s.mounts.mountMinimap).toHaveBeenCalledTimes(1);
    expect(s.options.tilted[0]).toMatchObject({ playerMarker: "vehicle" });
    expect(s.options.mini[0]).toMatchObject({ playerMarker: "vehicle" });
    const buttons = s.el(ELEMENT_IDS.touchControlsSlot).children[0]!.children;
    expect(buttons).toHaveLength(4);

    const start = s.page.getGame()!.getCar();
    const event = s.keyEvent("keydown", "ArrowUp");
    expect(event.prevented).toBe(true);
    s.step(60);
    expect(s.distanceFrom(start.x, start.y)).toBeGreaterThan(1);
  });

  it("releases held touch buttons when the window loses focus", () => {
    const s = setup();
    s.page.getTouchState().press("gas", 1);
    expect(s.page.getTouchState().read().throttle).toBe(true);
    s.win.fire("blur");
    expect(s.page.getTouchState().read().throttle).toBe(false);
  });

  it("calls resize on every mounted view when the window resizes", () => {
    const s = setup();
    openOverlay(s);
    s.win.fire("resize");
    expect(s.handles.tilted[0]!.resize).toHaveBeenCalledTimes(1);
    expect(s.handles.mini[0]!.resize).toHaveBeenCalledTimes(1);
    expect(s.handles.full[0]!.resize).toHaveBeenCalledTimes(1);
  });
});

describe("createPage: map overlay", () => {
  it("M opens and pauses, driving keys are ignored, Escape closes and resumes", () => {
    const s = setup();
    s.page.start();
    s.step();
    openOverlay(s);
    expect(s.page.isOverlayOpen()).toBe(true);
    expect(s.el(ELEMENT_IDS.mapOverlay).hidden).toBe(false);
    expect(s.mounts.mountFullMap).toHaveBeenCalledTimes(1);
    expect(s.options.full[0]).toMatchObject({ playerMarker: "vehicle" });
    expect(s.page.getGame()!.getRunPhase()).toBe("paused");

    const before = s.page.getGame()!.getCar();
    const event = s.keyEvent("keydown", "ArrowUp");
    expect(event.prevented).toBe(false);
    s.step(60);
    const after = s.page.getGame()!.getCar();
    expect([after.x, after.y]).toEqual([before.x, before.y]);

    const escape = s.keyEvent("keydown", "Escape");
    expect(escape.prevented).toBe(true);
    expect(s.page.isOverlayOpen()).toBe(false);
    expect(s.el(ELEMENT_IDS.mapOverlay).hidden).toBe(true);
    expect(s.handles.full[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(s.page.getGame()!.getRunPhase()).toBe("driving");
  });

  it("a place pick starts a new run and closes the overlay after the handler returns", () => {
    const s = setup();
    s.page.start();
    s.step(30);
    openOverlay(s);
    const onSelect = s.options.full[0]!.onSelect as (x: unknown) => void;
    onSelect({ kind: "place", placeId: "clock-hall" });
    expect(s.page.isOverlayOpen()).toBe(true);
    s.flush();
    expect(s.page.isOverlayOpen()).toBe(false);
    expect(s.handles.full[0]!.destroy).toHaveBeenCalledTimes(1);
    const game = s.page.getGame()!;
    expect(game.getDestination()?.id).toBe("clock-hall");
    expect(game.getRunPhase()).toBe("driving");
    expect(game.frame(0, s.now(), { throttle: false, brake: false, left: false, right: false }).elapsedMs).toBe(0);
  });

  it("a failing pick shows a notice and keeps the overlay open", () => {
    const s = setup();
    s.page.start();
    s.step();
    openOverlay(s);
    const before = s.page.getGame()!.getDestination()?.id;
    (s.options.full[0]!.onSelect as (x: unknown) => void)({ kind: "point", point: { x: Number.NaN, y: Number.NaN } });
    s.flush();
    expect(s.page.isOverlayOpen()).toBe(true);
    expect(s.text(ELEMENT_IDS.hudMessage).length).toBeGreaterThan(0);
    expect(s.page.getGame()!.getDestination()?.id).toBe(before);
  });
});

describe("createPage: arrival", () => {
  it("shows the result once, then Enter and the button each start a new run", () => {
    const s = setup();
    s.page.start();
    driveToArrival(s);
    const result = s.el(ELEMENT_IDS.result);
    expect(result.hidden).toBe(false);
    expect(s.text(ELEMENT_IDS.resultTime)).toMatch(/^Time: /);
    expect(s.text(ELEMENT_IDS.resultDistance)).toMatch(/^Distance: /);
    expect(s.text(ELEMENT_IDS.resultScore)).toMatch(/^Score: \d+/);
    expect(s.doc.activeElement).toBe(s.el(ELEMENT_IDS.nextRun));

    // Shown once per arrival: later frames do not take the focus again.
    s.doc.activeElement = s.body;
    s.step(10);
    expect(s.doc.activeElement).toBe(s.body);

    const first = s.page.getGame()!.getDestination()?.id;
    const enter = s.keyEvent("keydown", "Enter");
    expect(enter.prevented).toBe(true);
    expect(result.hidden).toBe(true);
    expect(s.page.getGame()!.getRunPhase()).toBe("driving");
    expect(s.page.getGame()!.getDestination()?.id).not.toBe(first);

    driveToArrival(s);
    expect(result.hidden).toBe(false);
    const second = s.page.getGame()!.getDestination()?.id;
    s.el(ELEMENT_IDS.nextRun).fire("click");
    expect(result.hidden).toBe(true);
    expect(s.page.getGame()!.getDestination()?.id).not.toBe(second);
  });

  it("leaves Enter to the focused button", () => {
    const s = setup();
    s.page.start();
    driveToArrival(s);
    const enter = s.keyEvent("keydown", "Enter");
    expect(enter.prevented).toBe(false);
    expect(s.el(ELEMENT_IDS.result).hidden).toBe(false);
  });
});

describe("createPage: dispose", () => {
  it("removes every listener, stops the loop and destroys the views", () => {
    const s = setup();
    s.page.start();
    s.step();
    openOverlay(s);
    s.page.dispose();
    expect(s.page.isRunning()).toBe(false);
    expect(s.win.count()).toBe(0);
    for (const element of s.doc.els.values()) expect(element.count()).toBe(0);
    expect(s.handles.tilted[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(s.handles.mini[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(s.handles.full[0]!.destroy).toHaveBeenCalledTimes(1);
  });
});

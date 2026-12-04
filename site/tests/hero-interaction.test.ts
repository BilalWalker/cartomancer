import { describe, expect, it, vi } from "vitest";
import { Engine, createCamera, isViewError, projectTilted, unprojectTilted } from "@kit/index.js";
import type { FullMapMountOptions } from "@kit/index.js";
import { noWay } from "../../apps/city-run/src/voice.js";
import { HERO_VIEW_OPTIONS } from "../../apps/city-run/src/views.js";
import { HOLD_MS } from "../src/core/guidance-hold.js";
import { mountHero } from "../src/dom/hero.js";
import type { ErrorSlot, HeroDeps, MountFullMapFn } from "../src/dom/hero.js";
import { LAKE_ENGINE_MESSAGE } from "../src/dom/hero-interaction.js";
import type { InputLike } from "../src/dom/hero-interaction.js";
import { bend } from "../../apps/city-run/src/city-layout.js";

// The middle of City Run's lake: (150, 450) on its grid plan, moved with the town's bend.
const LAKE_POINT = bend(150, 450);

const TILT = HERO_VIEW_OPTIONS.tiltAngleDegrees;
const WIDTH = 800;
const HEIGHT = 480;

function slot(): ErrorSlot {
  return { textContent: "", hidden: true };
}

/** A canvas that records its listeners and lets a test fire events. */
function fakeCanvas() {
  const listeners = new Map<string, Array<(event: InputLike) => void>>();
  return {
    clientWidth: WIDTH,
    clientHeight: HEIGHT,
    addEventListener(type: string, listener: (event: InputLike) => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    removeEventListener(type: string, listener: (event: InputLike) => void) {
      listeners.set(type, (listeners.get(type) ?? []).filter((l) => l !== listener));
    },
    fire(type: string, event: InputLike = {}) {
      for (const l of listeners.get(type) ?? []) l(event);
    },
    count(type: string): number {
      return (listeners.get(type) ?? []).length;
    },
  };
}

interface FakeView {
  options: FullMapMountOptions;
  pans: Array<[number, number]>;
  follow: number;
  destroy: number;
  /** World point under the camera centre, to drive the fake `select`. */
  camera: { centerX: number; centerY: number; zoom: number } | undefined;
}

function setup() {
  const view: FakeView = { options: {}, pans: [], follow: 0, destroy: 0, camera: undefined };
  const mount = ((_canvas: unknown, _engine: unknown, options: FullMapMountOptions) => {
    view.options = options;
    return {
      pan: (dx: number, dy: number) => {
        view.pans.push([dx, dy]);
        return undefined;
      },
      follow: () => {
        view.follow += 1;
        return undefined;
      },
      destroy: () => {
        view.destroy += 1;
      },
      // Acts like the kit: a probe reaches `onSelect` with the ground point under the pixel.
      select: (screen: { x: number; y: number }) => {
        if (view.camera === undefined) return { message: "no camera", field: "selection" };
        const camera = createCamera({ ...view.camera, viewportWidth: WIDTH, viewportHeight: HEIGHT });
        if (isViewError(camera)) return camera;
        const world = unprojectTilted(screen, TILT, camera);
        if (isViewError(world)) return world;
        options.onSelect?.({ kind: "point", point: world });
        return { selection: { kind: "point", point: world }, handled: true };
      },
    };
  }) as unknown as MountFullMapFn;
  const canvas = fakeCanvas();
  const engine = new Engine();
  const guidanceLine = slot();
  const announceRegion = { textContent: "" as string | null };
  const clickHint = { hidden: false };
  const deps: HeroDeps = {
    engine,
    canvas: canvas as unknown as HeroDeps["canvas"],
    errorSlot: slot(),
    guidanceLine,
    clickHint,
    announceRegion,
    mount,
  };
  const hero = mountHero(deps);
  /** Runs a frame; `view.options` is read at call time because a remount replaces it. */
  const frame = (nowMs: number, dtMs = 16): void => hero.frame(nowMs, dtMs);
  return { view, canvas, engine, guidanceLine, clickHint, announceRegion, hero, frame };
}

function routeEnd(engine: Engine): string {
  const parts = engine.getRoute()?.parts ?? [];
  const end = parts[parts.length - 1]?.end;
  return end ? `${end.x},${end.y}` : "none";
}

describe("hero selection paths", () => {
  it("keeps the Click_Hint while the vehicle drives on its own and hides it when the visitor sets a destination", () => {
    const { view, engine, clickHint, frame } = setup();
    frame(1000);
    // The simulation has set a destination of its own; the hint stays.
    expect(engine.getRoute()).toBeDefined();
    expect(clickHint.hidden).toBe(false);
    const target = engine.getPlaces().find((p) => !(routeEnd(engine) === `${p.x},${p.y}`));
    view.options.onSelect?.({ kind: "place", placeId: target!.id });
    expect(clickHint.hidden).toBe(true);
  });

  it("sets a clicked place as the destination and updates the Guidance_Line in the same call", () => {
    const { view, engine, guidanceLine, frame } = setup();
    frame(1000);
    const target = engine.getPlaces().find((p) => !(routeEnd(engine) === `${p.x},${p.y}`));
    expect(target).toBeDefined();
    const spy = vi.spyOn(engine, "setDestination");
    view.options.onSelect?.({ kind: "place", placeId: target!.id });
    expect(spy).toHaveBeenCalledWith({ placeId: target!.id });
    expect(engine.getRoute()).toBeDefined();
    expect(guidanceLine.textContent).toBe(engine.getGuidanceSentence());
    expect(guidanceLine.textContent).toContain(target!.name);
  });

  it("sets the clicked road point as the destination", () => {
    const { view, engine, guidanceLine, frame } = setup();
    frame(1000);
    const map = engine.getMap()!;
    const node = map.nodes[3]!;
    const spy = vi.spyOn(engine, "setDestination");
    view.options.onSelect?.({ kind: "point", point: { x: node.x, y: node.y } });
    expect(spy).toHaveBeenCalledWith({ point: { x: node.x, y: node.y } });
    expect(engine.getRoute()).toBeDefined();
    expect(guidanceLine.textContent).toBe(engine.getGuidanceSentence());
  });

  it("shows the lake line at once on a lake click and does not navigate", () => {
    const { view, engine, guidanceLine, frame } = setup();
    frame(1000);
    const before = routeEnd(engine);
    const spy = vi.spyOn(engine, "setDestination");
    view.options.onSelect?.({ kind: "point", point: LAKE_POINT });
    expect(spy).not.toHaveBeenCalled();
    expect(guidanceLine.textContent).toBe(noWay("lake", LAKE_ENGINE_MESSAGE));
    expect(guidanceLine.textContent).toContain("The lake disagrees.");
    expect(routeEnd(engine)).toBe(before);
  });

  it("shows the no-way line, keeps the earlier destination and route, and holds the line for 3 seconds", () => {
    const { view, engine, guidanceLine, frame } = setup();
    frame(1000);
    const before = routeEnd(engine);
    const sentenceBefore = engine.getGuidanceSentence();
    const message = "There is no way to the destination because the parts of the map are separate.";
    const spy = vi
      .spyOn(engine, "setDestination")
      .mockImplementationOnce(() => ({ reason: "separate-parts", message }));
    const target = engine.getPlaces()[0]!;
    view.options.onSelect?.({ kind: "place", placeId: target.id });
    expect(spy).toHaveBeenCalledTimes(2); // the click, then the earlier destination put back
    expect(guidanceLine.textContent).toBe(noWay("other", message));
    expect(routeEnd(engine)).toBe(before);
    expect(engine.getGuidanceSentence()).toBe(sentenceBefore);
    // The kit reports a changed sentence while the line is held: the held line stays.
    view.options.onGuidance?.("Some other sentence.");
    frame(1000 + HOLD_MS - 1);
    expect(guidanceLine.textContent).toBe(noWay("other", message));
    // After 3 seconds the engine's latest sentence returns.
    frame(1000 + HOLD_MS);
    expect(guidanceLine.textContent).toBe("Some other sentence.");
  });

  it("ends the held line when the next destination is set before 3 seconds", () => {
    const { view, engine, guidanceLine, frame } = setup();
    frame(1000);
    vi.spyOn(engine, "setDestination").mockImplementationOnce(() => ({ reason: "separate-parts", message: "No." }));
    view.options.onSelect?.({ kind: "place", placeId: engine.getPlaces()[0]!.id });
    expect(guidanceLine.textContent).toBe(noWay("other", "No."));
    frame(1500);
    view.options.onSelect?.({ kind: "place", placeId: engine.getPlaces()[1]!.id });
    expect(guidanceLine.textContent).toBe(engine.getGuidanceSentence());
  });
});

describe("hero announcements", () => {
  it("announces the focused place name through the throttle, at most once per 2 seconds", () => {
    const { view, announceRegion, frame } = setup();
    frame(10_000);
    const region = view.options.liveRegion!;
    region.textContent = "Focused place: Bank. Press Enter to go there.";
    expect(announceRegion.textContent).toBe("Focused place: Bank. Press Enter to go there.");
    // A change 1 second later is held back, not lost.
    frame(11_000);
    region.textContent = "Focused place: Clock Hall. Press Enter to go there.";
    expect(announceRegion.textContent).toBe("Focused place: Bank. Press Enter to go there.");
    frame(12_001);
    expect(announceRegion.textContent).toBe("Focused place: Clock Hall. Press Enter to go there.");
  });

  it("announces a changed Guidance_Line text once and not an unchanged one", () => {
    const { view, announceRegion, frame } = setup();
    frame(20_000);
    view.options.onSelect?.({ kind: "point", point: LAKE_POINT });
    const lake = announceRegion.textContent;
    expect(lake).toContain("The lake disagrees.");
    const write = vi.fn();
    Object.defineProperty(announceRegion, "textContent", { get: () => lake, set: write, configurable: true });
    view.options.onSelect?.({ kind: "point", point: LAKE_POINT });
    expect(write).not.toHaveBeenCalled();
  });

  it("does not repeat the kit's own guidance sentence in the live region", () => {
    const { view, engine, announceRegion, frame } = setup();
    frame(30_000);
    const before = announceRegion.textContent;
    view.options.liveRegion!.textContent = engine.getGuidanceSentence();
    expect(announceRegion.textContent).toBe(before);
  });
});

describe("hero camera return fed by input", () => {
  it("starts after 2 s idle for a mouse drag and a camera key", () => {
    for (const act of [
      (c: ReturnType<typeof fakeCanvas>) => {
        c.fire("pointerdown", { clientX: 100, clientY: 100 });
        c.fire("pointermove", { clientX: 140, clientY: 100 });
        c.fire("pointerup");
      },
      (c: ReturnType<typeof fakeCanvas>) => c.fire("keydown", { key: "+" }),
    ]) {
      const { view, canvas, frame, hero } = setup();
      frame(1000);
      act(canvas);
      frame(2999);
      expect(hero.isFollowing()).toBe(false);
      frame(3016); // no probe answers here, so the return ends at once and framing resumes
      expect(hero.isFollowing()).toBe(true);
      expect(view.follow).toBe(0); // the kit's follow() is never used
    }
  });

  it("treats a press that moves 5 px or less as a click: no camera input", () => {
    const { view, canvas, frame, hero } = setup();
    frame(1000);
    // The opening frame moved the view from the fall-back camera before this click.
    view.pans.length = 0;
    canvas.fire("pointerdown", { clientX: 100, clientY: 100 });
    canvas.fire("pointermove", { clientX: 103, clientY: 104 });
    canvas.fire("pointerup");
    canvas.fire("keydown", { key: "Tab" });
    frame(5000);
    expect(hero.isFollowing()).toBe(true);
    expect(view.pans).toEqual([]);
  });

  it("a new gesture stops the return and restarts the 2 s wait", () => {
    const { canvas, frame, hero } = setup();
    frame(1000);
    canvas.fire("keydown", { key: "+" });
    frame(2900);
    canvas.fire("keydown", { key: "-" });
    frame(4800);
    expect(hero.isFollowing()).toBe(false);
    frame(4916);
    expect(hero.isFollowing()).toBe(true);
  });

  it("glides with pan calls toward the vehicle when the view answers the probes", () => {
    const { view, canvas, engine, frame } = setup();
    frame(1000);
    // Put the camera 30 world units east of the vehicle: the vehicle is left of the centre.
    const car = engine.getPosition()!;
    const start = createCamera({
      centerX: car.x + 30,
      centerY: car.y,
      zoom: 2,
      viewportWidth: WIDTH,
      viewportHeight: HEIGHT,
    });
    if (isViewError(start)) throw new Error("bad camera");
    view.camera = { centerX: start.centerX, centerY: start.centerY, zoom: start.zoom };
    const setDestination = vi.spyOn(engine, "setDestination");
    // The opening frame moved the view from the fall-back camera before the camera was set above.
    view.pans.length = 0;
    canvas.fire("keydown", { key: "+" });
    frame(3016);
    expect(setDestination).not.toHaveBeenCalled();
    expect(view.pans.length).toBeGreaterThan(0);
    const [dx] = view.pans[0]!;
    expect(dx).toBeGreaterThan(0);
    expect(view.follow).toBe(0);
    // The probes agree with the kit's projection: the vehicle sits left of the centre pixel.
    const camera = createCamera({ ...view.camera, viewportWidth: WIDTH, viewportHeight: HEIGHT });
    if (isViewError(camera)) throw new Error("bad camera");
    const screen = projectTilted({ x: car.x, y: car.y }, 0, TILT, camera);
    if (isViewError(screen)) throw new Error("bad projection");
    expect(screen.x).toBeLessThan(WIDTH / 2);
  });

  it("removes its input listeners when the Hero is destroyed", () => {
    const { canvas, hero } = setup();
    expect(canvas.count("pointerdown")).toBe(1);
    expect(canvas.count("wheel")).toBe(0);
    expect(canvas.count("touchmove")).toBe(0);
    hero.destroy();
    expect(canvas.count("pointerdown")).toBe(0);
    hero.remount();
    expect(canvas.count("pointerdown")).toBe(1);
    expect(canvas.count("wheel")).toBe(0);
    expect(canvas.count("touchmove")).toBe(0);
  });
});

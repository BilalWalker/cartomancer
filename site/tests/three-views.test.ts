import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Engine } from "@kit/index.js";
import { createHeroEngine } from "../src/core/hero-engine.js";
import { pageVoice } from "../src/core/page-voice.js";
import { createFrameLoop } from "../src/dom/frame-loop.js";
import { gateHero } from "../src/dom/hero-gating.js";
import { mountHero } from "../src/dom/hero.js";
import type { MountFullMapFn } from "../src/dom/hero.js";
import { createSimOwnership } from "../src/dom/sim-ownership.js";
import { createThreeViews, mountThreeViews, VIEW_ORDER } from "../src/dom/three-views.js";
import type { MessageSlot, ThreeViewsMounts } from "../src/dom/three-views.js";
import type { VisibilityGate } from "../src/dom/visibility-gate.js";

const cityText = readFileSync(fileURLToPath(new URL("../../apps/city-run/maps/city.map.json", import.meta.url)), "utf8");

/** The City Run map plus a separate island (a road and a place) that no road of the town reaches. */
function mapWithIsland(): string {
  const map = JSON.parse(cityText) as Record<string, unknown[]>;
  map.nodes?.push({ id: "iso-a", x: 5000, y: 5000 }, { id: "iso-b", x: 5100, y: 5000 });
  map.roads?.push({ id: "iso-road", fromNodeId: "iso-a", toNodeId: "iso-b", width: 6, kind: "side" });
  map.places?.push({ id: "island", name: "Island", category: "place", x: 5050, y: 5000 });
  return JSON.stringify(map);
}

function slot(): MessageSlot {
  return { textContent: "", hidden: true };
}

function fakeGate(initial = false): VisibilityGate & { set(visible: boolean): void } {
  const listeners = new Set<(v: boolean) => void>();
  let visible = initial;
  return {
    isVisible: () => visible,
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    destroy() {
      listeners.clear();
    },
    set(next) {
      if (next === visible) return;
      visible = next;
      for (const cb of [...listeners]) cb(next);
    },
  };
}

interface MountCall {
  view: "minimap" | "flat" | "tilted";
  engine: unknown;
  options: Record<string, unknown>;
  destroyed: boolean;
  onSelect?: (selection: { kind: "place"; placeId: string } | { kind: "point"; point: { x: number; y: number } }) => void;
}

function fakeMounts(calls: MountCall[]): ThreeViewsMounts {
  const make = (view: MountCall["view"]) =>
    ((_canvas: unknown, engine: unknown, options: Record<string, unknown>) => {
      const call: MountCall = { view, engine, options, destroyed: false, onSelect: options.onSelect as MountCall["onSelect"] };
      calls.push(call);
      return {
        destroy() {
          call.destroyed = true;
        },
      };
    }) as never;
  return { minimap: make("minimap"), fullMap: make("flat"), tilted: make("tilted") };
}

const noopMount = (() => ({ follow: () => undefined, destroy: () => undefined })) as unknown as MountFullMapFn;

interface Rig {
  engine: Engine;
  hero: ReturnType<typeof mountHero>;
  gate: ReturnType<typeof fakeGate>;
  heroGate: ReturnType<typeof fakeGate>;
  calls: MountCall[];
  noWay: MessageSlot;
  error: MessageSlot;
  views: ReturnType<typeof createThreeViews>;
  frames: number[];
  /** One animation frame, like main.ts does it. */
  tick(advanceMs?: number): void;
  loopRunning(): boolean;
}

function rig(mapText = cityText): Rig {
  const engine = createHeroEngine();
  const hero = mountHero({
    engine,
    canvas: {} as never,
    errorSlot: slot(),
    mount: noopMount,
    mapText,
    rng: () => 0,
  });
  const frames: number[] = [];
  let clock = 1000;
  let pending: (() => void) | undefined;
  let views: ReturnType<typeof createThreeViews> | undefined;
  const loop = createFrameLoop({
    requestFrame: (cb) => {
      pending = cb;
      return 1;
    },
    cancelFrame: () => {
      pending = undefined;
    },
    now: () => clock,
    onFrame: (dtMs, nowMs) => {
      frames.push(nowMs);
      if (ownership.heroActive()) hero.frame(nowMs, dtMs);
      else hero.simulate(nowMs, dtMs);
      views?.frame();
    },
  });
  const ownership = createSimOwnership(loop);
  const heroGate = fakeGate(true);
  gateHero(hero, ownership.hero, heroGate, true);
  const gate = fakeGate(false);
  const calls: MountCall[] = [];
  const noWay = slot();
  const error = slot();
  views = createThreeViews({
    engine,
    canvases: { mini: {} as never, flat: {} as never, tilted: {} as never },
    gate,
    loop: ownership.views,
    hero,
    noWaySlot: noWay,
    errorSlot: error,
    mounts: fakeMounts(calls),
  });
  return {
    engine,
    hero,
    gate,
    heroGate,
    calls,
    noWay,
    error,
    views,
    frames,
    tick(advanceMs = 16) {
      clock += advanceMs;
      const cb = pending;
      pending = undefined;
      cb?.();
    },
    loopRunning: () => loop.isRunning(),
  };
}

const distanceLeft = (engine: Engine): number => engine.getGuidance().distanceLeftWorldUnits ?? Number.NaN;

describe("three views mounts", () => {
  it("mounts minimap, flat full map and tilted view, in that order, on the same engine", () => {
    const r = rig();
    expect(r.calls).toHaveLength(0);
    r.gate.set(true);
    expect(r.calls.map((c) => c.view)).toEqual(["minimap", "flat", "tilted"]);
    for (const call of r.calls) expect(call.engine).toBe(r.engine);
    expect(r.calls[1]?.options.tilted).toBe(false);
    // Only the tilted view has raised blocks to give to the graphics card.
    expect(r.calls[2]?.options.renderer).toBe("webgl");
    expect(r.calls[0]?.options.renderer).toBeUndefined();
    expect(r.calls[1]?.options.renderer).toBeUndefined();
    expect(r.views.isMounted()).toBe(true);
  });

  it("orders the views minimap, flat, tilted", () => {
    expect(VIEW_ORDER).toEqual(["minimap", "flat", "tilted"]);
  });

  it("reports a kit ViewError in the error slot and still mounts the other views", () => {
    const calls: MountCall[] = [];
    const mounts = fakeMounts(calls);
    const error = slot();
    const gate = fakeGate(true);
    createThreeViews({
      engine: createHeroEngine(),
      canvases: { mini: {} as never, flat: {} as never, tilted: {} as never },
      gate,
      loop: { start() {}, stop() {} },
      hero: { adoptDestination() {} },
      noWaySlot: slot(),
      errorSlot: error,
      mounts: { ...mounts, minimap: (() => ({ kind: "view-error", message: "bad zoom" })) as never },
    });
    expect(calls.map((c) => c.view)).toEqual(["flat", "tilted"]);
    expect(error.hidden).toBe(false);
    expect(error.textContent).toContain("bad zoom");
  });
});

describe("three views gate", () => {
  it("destroys all three handles on a loss and mounts again on a return", () => {
    const r = rig();
    r.gate.set(true);
    r.gate.set(false);
    expect(r.calls.every((c) => c.destroyed)).toBe(true);
    expect(r.views.isMounted()).toBe(false);
    r.gate.set(true);
    expect(r.calls).toHaveLength(6);
    expect(r.calls.slice(3).every((c) => !c.destroyed)).toBe(true);
    expect(r.calls.slice(3).map((c) => c.engine)).toEqual([r.engine, r.engine, r.engine]);
  });

  it("with the Hero off screen but the Section visible, the vehicle still moves and the loop runs", () => {
    const r = rig();
    r.gate.set(true);
    r.heroGate.set(false);
    expect(r.loopRunning()).toBe(true);
    const before = distanceLeft(r.engine);
    for (let i = 0; i < 40; i += 1) r.tick();
    expect(distanceLeft(r.engine)).toBeLessThan(before);
  });

  it("with both hidden no frame and no simulation step runs, and it resumes from the held state", () => {
    const r = rig();
    r.gate.set(true);
    for (let i = 0; i < 30; i += 1) r.tick();
    r.heroGate.set(false);
    r.gate.set(false);
    expect(r.loopRunning()).toBe(false);
    const frames = r.frames.length;
    const left = distanceLeft(r.engine);
    const route = r.engine.getRoute();
    for (let i = 0; i < 50; i += 1) r.tick(1000);
    expect(r.frames.length).toBe(frames);
    expect(r.hero.getCamera()).toBeUndefined();
    r.gate.set(true);
    expect(r.engine.getRoute()).toEqual(route);
    expect(distanceLeft(r.engine)).toBe(left);
    r.tick(60_000);
    expect(r.frames.length).toBe(frames + 1);
    r.tick();
    expect(distanceLeft(r.engine)).toBeLessThanOrEqual(left);
  });

  it("stops the loop only when the Hero is hidden too", () => {
    const r = rig();
    r.gate.set(true);
    r.gate.set(false);
    expect(r.loopRunning()).toBe(true);
    r.heroGate.set(false);
    expect(r.loopRunning()).toBe(false);
  });

  it("a hidden Hero's own view stays destroyed while the three views run", () => {
    const r = rig();
    r.gate.set(true);
    r.heroGate.set(false);
    r.tick();
    r.tick();
    // frame() is a no-op for a destroyed Hero; only simulate ran.
    const left = distanceLeft(r.engine);
    r.hero.frame(5_000_000, 5000);
    expect(distanceLeft(r.engine)).toBe(left);
  });
});

describe("three views no-way message", () => {
  it("shows the message and no route when no way exists, then clears it on a way", () => {
    const r = rig(mapWithIsland());
    r.gate.set(true);
    const flat = r.calls[1];
    flat?.onSelect?.({ kind: "place", placeId: "island" });
    expect(r.engine.getRoute()).toBeUndefined();
    expect(r.noWay.hidden).toBe(false);
    expect(r.noWay.textContent).toBe(pageVoice.threeViewNoWay());
    flat?.onSelect?.({ kind: "place", placeId: "clock-hall" });
    expect(r.engine.getRoute()).toBeDefined();
    expect(r.noWay.hidden).toBe(true);
    expect(r.noWay.textContent).toBe("");
  });

  it("clears the message on the next frame once the engine has a route again", () => {
    const r = rig(mapWithIsland());
    r.gate.set(true);
    r.calls[1]?.onSelect?.({ kind: "place", placeId: "island" });
    expect(r.noWay.hidden).toBe(false);
    r.engine.setDestination({ placeId: "clock-hall" });
    r.tick();
    expect(r.noWay.hidden).toBe(true);
  });

  it("hands a destination with a way to the Hero, so the vehicle drives to it", () => {
    const r = rig();
    r.gate.set(true);
    r.calls[1]?.onSelect?.({ kind: "place", placeId: "clock-hall" });
    expect(r.engine.getRoute()).toBeDefined();
    expect(r.hero.simulate).toBeTypeOf("function");
    const before = distanceLeft(r.engine);
    for (let i = 0; i < 30; i += 1) r.tick();
    expect(distanceLeft(r.engine)).toBeLessThan(before);
  });
});

/** Just enough of a Document to build the Section. */
class FakeNode {
  children: FakeNode[] = [];
  attributes: Record<string, string> = {};
  id = "";
  className = "";
  hidden = false;
  tabIndex = -1;
  private text = "";
  constructor(readonly tag: string) {}
  get textContent(): string {
    return this.children.length === 0 ? this.text : this.children.map((c) => c.textContent).join("");
  }
  set textContent(value: string) {
    this.text = value;
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  append(...nodes: FakeNode[]): void {
    this.children.push(...nodes);
  }
  find(predicate: (n: FakeNode) => boolean): FakeNode[] {
    return [this, ...this.children.flatMap((c) => c.find(predicate))].filter(predicate);
  }
}

const fakeDoc = {
  createElement: (tag: string) => new FakeNode(tag),
  createTextNode: (text: string) => {
    const node = new FakeNode("#text");
    node.textContent = text;
    return node;
  },
} as unknown as Document;

describe("three views labels", () => {
  it("labels each canvas with its Page_Voice name and sentence as real text, in order", () => {
    const section = new FakeNode("section");
    mountThreeViews(fakeDoc, section as unknown as HTMLElement, {
      engine: createHeroEngine(),
      gate: fakeGate(false),
      loop: { start() {}, stop() {} },
      hero: { adoptDestination() {} },
      mounts: fakeMounts([]),
    });
    expect(section.children[0]?.tag).toBe("h2");
    expect(section.children[0]?.textContent).toBe(pageVoice.threeViewsHeading());
    const figures = section.find((n) => n.tag === "figure");
    expect(figures).toHaveLength(3);
    VIEW_ORDER.forEach((view, index) => {
      const figure = figures[index] as FakeNode;
      const canvas = figure.find((n) => n.tag === "canvas")[0] as FakeNode;
      const byId = (id: string | undefined) => figure.find((n) => n.id === id)[0];
      expect(byId(canvas.attributes["aria-labelledby"])?.textContent).toBe(pageVoice.threeViewName(view));
      expect(byId(canvas.attributes["aria-describedby"])?.textContent).toBe(pageVoice.threeViewSentence(view));
      expect(figure.find((n) => n.tag === "figcaption")[0]?.textContent).toBe(
        pageVoice.threeViewName(view) + " " + pageVoice.threeViewSentence(view),
      );
    });
  });

  it("gives the page's pictures to all three views, and no images option without them", () => {
    const images = { "city-ground": { image: {} as never, width: 3200, height: 2400 } };
    for (const given of [images, undefined]) {
      const calls: MountCall[] = [];
      createThreeViews({
        engine: createHeroEngine(),
        canvases: { mini: {} as never, flat: {} as never, tilted: {} as never },
        gate: fakeGate(true),
        loop: { start() {}, stop() {} },
        hero: { adoptDestination() {} },
        noWaySlot: slot(),
        errorSlot: slot(),
        mounts: fakeMounts(calls),
        ...(given === undefined ? {} : { images: given }),
      });
      expect(calls).toHaveLength(3);
      for (const call of calls) {
        const options = call.options as { images?: unknown };
        if (given === undefined) expect("images" in options).toBe(false);
        else expect(options.images).toBe(given);
      }
    }
  });
});

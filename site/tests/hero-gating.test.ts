import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { createFrameLoop } from "../src/dom/frame-loop.js";
import { gateHero, watchHeroResize } from "../src/dom/hero-gating.js";
import { mountHero } from "../src/dom/hero.js";
import type { ErrorSlot, HeroDeps, MountFullMapFn } from "../src/dom/hero.js";
import type { VisibilityGate } from "../src/dom/visibility-gate.js";

const STEP_MS = 16;

function slot(): ErrorSlot {
  return { textContent: "", hidden: true };
}

function fakeGate(): VisibilityGate & { set(visible: boolean): void } {
  const listeners = new Set<(v: boolean) => void>();
  let visible = true;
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

interface Rig {
  engine: Engine;
  gate: ReturnType<typeof fakeGate>;
  mounts: { count: number; destroyed: number; follow: number; resize: number };
  frames: Array<{ dtMs: number; nowMs: number }>;
  hero: ReturnType<typeof mountHero>;
  /** Runs one animation frame; the fake clock moves by `advanceMs` first. */
  tick(advanceMs?: number): void;
  loopRunning(): boolean;
}

function rig(opts: { reducedMotion?: boolean; initiallyVisible?: boolean } = {}): Rig {
  const mounts = { count: 0, destroyed: 0, follow: 0, resize: 0 };
  const mount = (() => {
    mounts.count += 1;
    return {
      follow: () => {
        mounts.follow += 1;
        return undefined;
      },
      resize: () => {
        mounts.resize += 1;
        return undefined;
      },
      destroy: () => {
        mounts.destroyed += 1;
      },
    };
  }) as unknown as MountFullMapFn;
  const engine = new Engine();
  const deps: HeroDeps = {
    engine,
    canvas: {} as HeroDeps["canvas"],
    errorSlot: slot(),
    mount,
    reducedMotion: opts.reducedMotion,
  };
  const hero = mountHero(deps);
  const frames: Rig["frames"] = [];
  let clock = 1000;
  let pending: (() => void) | undefined;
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
      frames.push({ dtMs, nowMs });
      hero.frame(nowMs, dtMs);
    },
  });
  const gate = fakeGate();
  gateHero(hero, loop, gate, opts.initiallyVisible ?? true);
  return {
    engine,
    gate,
    mounts,
    frames,
    hero,
    tick(advanceMs = STEP_MS) {
      clock += advanceMs;
      const cb = pending;
      pending = undefined;
      cb?.();
    },
    loopRunning: () => loop.isRunning(),
  };
}

describe("hero gating", () => {
  it("draws no frame and advances no step while hidden", () => {
    const r = rig();
    for (let i = 0; i < 5; i += 1) r.tick();
    r.gate.set(false);
    expect(r.mounts.destroyed).toBe(1);
    expect(r.loopRunning()).toBe(false);
    const framesBefore = r.frames.length;
    const at = r.engine.getGuidance().distanceLeftWorldUnits;
    expect(at).toBeGreaterThan(0);
    for (let i = 0; i < 100; i += 1) r.tick(1000);
    expect(r.frames.length).toBe(framesBefore);
    expect(r.engine.getGuidance().distanceLeftWorldUnits).toBe(at);
    // Even a stray frame call does nothing while the view is destroyed.
    r.hero.frame(999999, 5000);
    expect(r.engine.getGuidance().distanceLeftWorldUnits).toBe(at);
  });

  it("remounts on the same canvas (framing, never the kit's follow()), and the first frame adds no hidden time", () => {
    const r = rig();
    for (let i = 0; i < 30; i += 1) r.tick();
    r.gate.set(false);
    r.tick(60_000);
    r.gate.set(true);
    expect(r.mounts.count).toBe(2);
    expect(r.mounts.follow).toBe(0);
    expect(r.loopRunning()).toBe(true);
    const before = r.frames.length;
    r.tick(60_000);
    expect(r.frames.length).toBe(before + 1);
    expect(r.frames[before]?.dtMs).toBe(0);
    r.tick();
    expect(r.frames[before + 1]?.dtMs).toBeLessThanOrEqual(STEP_MS);
  });

  it("keeps the route and causes no reroute across a pause", () => {
    const r = rig();
    for (let i = 0; i < 60; i += 1) r.tick();
    const route = r.engine.getRoute();
    const rerouted = r.engine.getRerouteCount();
    r.gate.set(false);
    r.tick(120_000);
    r.gate.set(true);
    r.tick(120_000);
    r.tick();
    expect(r.engine.getRerouteCount()).toBe(rerouted);
    expect(r.engine.getRoute()).toEqual(route);
  });

  it("a tab loaded hidden draws nothing, then draws its first frame when shown", () => {
    const r = rig({ initiallyVisible: false });
    expect(r.loopRunning()).toBe(false);
    r.tick(5000);
    expect(r.frames).toHaveLength(0);
    r.gate.set(false); // the gate itself starts out hidden, like the tab
    r.gate.set(true);
    r.tick();
    expect(r.frames).toHaveLength(1);
    expect(r.mounts.count).toBe(2);
  });

  it("works with the reduced-motion still frame", () => {
    const r = rig({ reducedMotion: true });
    expect(r.hero.isStill()).toBe(true);
    r.gate.set(false);
    r.gate.set(true);
    r.tick();
    r.tick();
    expect(r.hero.isStill()).toBe(true);
    expect(r.engine.getRoute()).toBeUndefined();
    r.hero.play();
    expect(r.hero.isStill()).toBe(false);
    expect(r.engine.getRoute()).toBeDefined();
  });
});

describe("hero resize", () => {
  it("resizes the view and keeps the vehicle and the route", () => {
    const r = rig();
    for (let i = 0; i < 40; i += 1) r.tick();
    const route = r.engine.getRoute();
    const left = r.engine.getGuidance().distanceLeftWorldUnits;
    expect(left).toBeGreaterThan(0);
    let notify: () => void = () => undefined;
    let disconnected = false;
    const stop = watchHeroResize({} as Element, r.hero, (cb) => {
      notify = cb;
      return {
        observe() {},
        disconnect() {
          disconnected = true;
        },
      };
    });
    notify();
    expect(r.mounts.resize).toBe(1);
    expect(r.mounts.count).toBe(1);
    expect(r.engine.getRoute()).toEqual(route);
    expect(r.engine.getGuidance().distanceLeftWorldUnits).toBe(left);
    stop();
    expect(disconnected).toBe(true);
  });

  it("does nothing while the view is destroyed", () => {
    const r = rig();
    r.gate.set(false);
    r.hero.resize();
    expect(r.mounts.resize).toBe(0);
  });
});

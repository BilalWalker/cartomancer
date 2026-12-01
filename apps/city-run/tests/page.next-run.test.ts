import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { autopilotControls } from "../src/autopilot.js";
import { createPage } from "../src/page.js";
import type { PageDeps } from "../src/page.js";
import { ELEMENT_IDS } from "../src/ui/ids.js";
import { nextRunFailed, runStart } from "../src/voice.js";

const CITY = readFileSync(fileURLToPath(new URL("../maps/city.map.json", import.meta.url)), "utf8");

type Listener = (event: object) => void;

class El {
  textContent: string | null = "";
  hidden = false;
  readonly attrs = new Map<string, string>();
  readonly listeners = new Map<string, Set<Listener>>();
  inside: unknown[] = [];
  constructor(private readonly doc: { activeElement: unknown }) {}
  focus(): void {
    this.doc.activeElement = this;
  }
  appendChild(): void {}
  getBoundingClientRect(): { width: number; height: number } {
    return { width: 800, height: 600 };
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }
  contains(node: unknown): boolean {
    return this.inside.includes(node);
  }
  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }
  fire(type: string, event: object = {}): void {
    for (const l of [...(this.listeners.get(type) ?? [])]) l(event);
  }
}

function setup() {
  const doc = { activeElement: null as unknown, els: new Map<string, El>() };
  doc.activeElement = new El(doc);
  for (const id of Object.values(ELEMENT_IDS)) doc.els.set(id, new El(doc));
  const el = (id: string): El => doc.els.get(id)!;
  el(ELEMENT_IDS.mapOverlay).hidden = true;
  el(ELEMENT_IDS.result).hidden = true;
  const win = new El(doc);
  let now = 1000;
  let pending: (() => void) | undefined;
  const handle = () => ({
    resize: () => {},
    destroy: () => {},
    zoomAt: () => undefined,
    follow: () => undefined,
    fit: () => undefined,
    pan: () => undefined,
  });
  const engine = new Engine();
  const deps: PageDeps = {
    engine,
    cityText: CITY,
    seed: 12345,
    doc: {
      getElementById: (id: string) => doc.els.get(id) ?? null,
      get activeElement() {
        return doc.activeElement;
      },
      createElement: () => new El(doc),
    },
    win: win as unknown as PageDeps["win"],
    requestFrame: (cb) => {
      pending = cb;
      return 1;
    },
    cancelFrame: () => {
      pending = undefined;
    },
    now: () => now,
    mounts: { mountTiltedView: handle, mountMinimap: handle, mountFullMap: handle } as never,
    queueTask: (task) => task(),
  };
  const page = createPage(deps);
  const step = (): void => {
    now += 16;
    const cb = pending;
    pending = undefined;
    cb?.();
  };
  const enter = () => {
    const event = { code: "Enter", prevented: false, preventDefault() { event.prevented = true; } };
    win.fire("keydown", event);
    return event;
  };
  return { page, el, doc, step, enter, engine };
}

describe("createPage: failed next run", () => {
  it("keeps the panel armed, shows the error and starts a run on the next press", () => {
    const s = setup();
    s.page.start();
    s.page.setControlsOverride((car) => autopilotControls(car, s.engine.getRoute()));
    for (let i = 0; i < 40000 && s.el(ELEMENT_IDS.result).hidden; i++) s.step();
    expect(s.el(ELEMENT_IDS.result).hidden).toBe(false);

    const game = s.page.getGame()!;
    const real = game.nextRun.bind(game);
    let calls = 0;
    game.nextRun = () => {
      calls++;
      return calls === 1 ? { ok: false, message: "No other place has a way." } : real();
    };

    // First press (Enter, focus elsewhere): fails.
    s.doc.activeElement = new El(s.doc);
    expect(s.enter().prevented).toBe(true);
    expect(calls).toBe(1);
    expect(s.el(ELEMENT_IDS.hudMessage).textContent).toBe(nextRunFailed("No other place has a way."));
    expect(s.el(ELEMENT_IDS.hudMessage).attrs.get("data-kind")).toBe("error");
    expect(s.el(ELEMENT_IDS.result).hidden).toBe(false);
    expect(s.doc.activeElement).toBe(s.el(ELEMENT_IDS.nextRun));
    expect(game.getRunPhase()).toBe("arrived");

    // Second press (button click): succeeds.
    s.el(ELEMENT_IDS.nextRun).fire("click");
    expect(calls).toBe(2);
    expect(s.el(ELEMENT_IDS.result).hidden).toBe(true);
    expect(game.getRunPhase()).toBe("driving");
    expect(s.el(ELEMENT_IDS.hudMessage).textContent).toBe(runStart(game.getDestination()!.name));
    expect(s.el(ELEMENT_IDS.hudMessage).attrs.has("data-kind")).toBe(false);

    // A click then Enter after the success still calls nextRun only once.
    s.el(ELEMENT_IDS.nextRun).fire("click");
    s.enter();
    expect(calls).toBe(2);
  });
});

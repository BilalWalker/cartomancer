import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { FullMap, bindInput, isViewError } from "@kit/index.js";
import type { BindableCanvas, BindableEvent, Position } from "@kit/index.js";
import { createHeroEngine } from "../src/core/hero-engine.js";

const siteRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const mapText = readFileSync(siteRoot("../../apps/city-run/maps/city.map.json"), "utf8");

function loadedEngine(engine = createHeroEngine()) {
  const loaded = engine.loadMap(mapText);
  if ("errors" in loaded) throw new Error("City Run map did not load");
  return engine;
}

describe("Hero engine distance unit", () => {
  it("writes the turn distance with ' m', read from the engine's own text", () => {
    const engine = loadedEngine();
    const places = engine.getPlaces();
    const map = engine.getMap()!;
    const start = map.nodes[0];
    const position: Position = { x: start.x, y: start.y, headingDegrees: 0 };
    const turnText = /^Turn (left|right|back) in \d+ m$/;
    let found: string | undefined;
    for (const place of places) {
      engine.feedPosition(position, 0);
      engine.setDestination({ placeId: place.id });
      const sentence = engine.getGuidanceSentence();
      if (turnText.test(sentence)) {
        found = sentence;
        const guidance = engine.getGuidance();
        expect(sentence.endsWith(` ${Math.round(guidance.distanceToTurnWorldUnits ?? 0)} m`)).toBe(true);
        break;
      }
    }
    expect(found).toBeDefined();
  });

  it("the same route without the label has no unit (so the label comes from the Hero engine)", () => {
    const hero = loadedEngine();
    const start = hero.getMap()!.nodes[0];
    const position: Position = { x: start.x, y: start.y, headingDegrees: 0 };
    for (const place of hero.getPlaces()) {
      hero.feedPosition(position, 0);
      hero.setDestination({ placeId: place.id });
      if (!/^Turn .* in \d+ m$/.test(hero.getGuidanceSentence())) continue;
      const bare = loadedEngine(new (hero.constructor as new () => typeof hero)());
      bare.feedPosition(position, 0);
      bare.setDestination({ placeId: place.id });
      expect(bare.getGuidanceSentence()).toMatch(/^Turn .* in \d+$/);
      return;
    }
    throw new Error("no place gave a turn sentence");
  });
});

function fakeCanvas() {
  const listeners = new Map<string, ((event: BindableEvent) => void)[]>();
  const canvas: BindableCanvas = {
    addEventListener(type, listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    style: {},
  };
  const key = (name: string) => {
    const preventDefault = vi.fn();
    for (const l of listeners.get("keydown") ?? []) l({ key: name, preventDefault });
    return preventDefault;
  };
  return { canvas, key, keydownListeners: () => listeners.get("keydown")?.length ?? 0 };
}

function mountedKit() {
  const engine = loadedEngine();
  const view = FullMap.create(engine.getMap()!, { engine, tilted: true });
  if (isViewError(view)) throw new Error(view.message);
  const fake = fakeCanvas();
  bindInput(fake.canvas, view);
  return { engine, view, ...fake };
}

describe("Hero keys through the kit's input binding", () => {
  it("] and [ move the place focus, Enter sets the destination", () => {
    const { engine, view, key } = mountedKit();
    const ids = engine.getPlaces().map((p) => p.id).sort();
    expect(view.getFocusedPlaceId()).toBeUndefined();
    key("]");
    expect(view.getFocusedPlaceId()).toBe(ids[0]);
    key("]");
    expect(view.getFocusedPlaceId()).toBe(ids[1]);
    key("[");
    expect(view.getFocusedPlaceId()).toBe(ids[0]);
    const start = engine.getMap()!.nodes[0];
    engine.feedPosition({ x: start.x, y: start.y, headingDegrees: 0 }, 0);
    const set = vi.spyOn(engine, "setDestination");
    expect(key("Enter")).toHaveBeenCalled();
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0][0]).toEqual({ placeId: ids[0] });
  });

  it("Tab is not handled: it is never consumed, so focus can leave the canvas", () => {
    const { key, view } = mountedKit();
    expect(key("Tab")).not.toHaveBeenCalled();
    expect(view.getFocusedPlaceId()).toBeUndefined();
  });
});

describe("no Tab handling in site code", () => {
  it("no site source file mentions Tab keys or prevents default for them", () => {
    const files = [
      "../src/dom/hero-interaction.ts",
      "../src/dom/main.ts",
      "../src/dom/hero.ts",
      "../src/dom/play-button.ts",
      "../src/styles.css",
    ];
    for (const file of files) {
      const text = readFileSync(siteRoot(file), "utf8");
      expect(text, file).not.toMatch(/["']Tab["']/);
      expect(text, file).not.toMatch(/tabindex\s*=\s*["']?[1-9]/i);
    }
  });
});

// Limit: the Default_Suite has no DOM, so a real focus move on Tab is not exercised here. The tests
// show that neither the kit's key binding nor any site file consumes Tab; a browser check can
// confirm the focus move itself.

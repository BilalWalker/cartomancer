import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { DEFAULT_START_PLACE } from "../../apps/city-run/src/game.js";
import { pageVoice } from "../src/core/page-voice.js";
import { mountHero } from "../src/dom/hero.js";
import type { ErrorSlot, HeroDeps, MountFullMapFn } from "../src/dom/hero.js";
import { wirePlayButton } from "../src/dom/play-button.js";
import type { PlayButtonLike } from "../src/dom/play-button.js";

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

function fakeMount(): { mount: MountFullMapFn; follows: () => number } {
  let follow = 0;
  const mount = (() => ({
    follow: () => {
      follow += 1;
      return undefined;
    },
    destroy: () => undefined,
  })) as unknown as MountFullMapFn;
  return { mount, follows: () => follow };
}

function slot(): ErrorSlot {
  return { textContent: "", hidden: true };
}

function stillHero(reducedMotion: boolean) {
  const engine = new Engine();
  const { mount, follows } = fakeMount();
  const deps: HeroDeps = {
    engine,
    canvas: {} as HeroDeps["canvas"],
    errorSlot: slot(),
    guidanceLine: slot(),
    mount,
    reducedMotion,
  };
  const hero = mountHero(deps);
  let feeds = 0;
  const original = engine.feedPosition.bind(engine);
  engine.feedPosition = (position, timestampMs) => {
    feeds += 1;
    return original(position, timestampMs);
  };
  return { engine, hero, feeds: () => feeds, follows };
}

function runFrames(hero: { frame(n: number, d: number): void }, count: number, start = 1000): void {
  for (let i = 0; i < count; i += 1) hero.frame(start + i * 16, 16);
}

describe("reduced motion still frame", () => {
  it("shows the vehicle on the depot with no destination and feeds nothing from frames", () => {
    const { engine, hero, feeds } = stillHero(true);
    expect(hero.isStill()).toBe(true);
    const depot = engine.getPlaces().find((p) => p.id === DEFAULT_START_PLACE);
    expect(engine.getPosition()).toMatchObject({ x: depot?.x, y: depot?.y });
    expect(engine.getRoute()).toBeUndefined();
    runFrames(hero, 120);
    expect(feeds()).toBe(0);
    expect(engine.getPosition()).toMatchObject({ x: depot?.x, y: depot?.y });
    expect(engine.getRoute()).toBeUndefined();
  });

  it("drives from the first frame when reduced motion is not set", () => {
    const { hero, feeds } = stillHero(false);
    expect(hero.isStill()).toBe(false);
    runFrames(hero, 5);
    expect(feeds()).toBe(5);
  });

  it("sets the first destination and feeds one position per frame after play", () => {
    const { engine, hero, feeds, follows } = stillHero(true);
    const before = follows();
    hero.play();
    expect(hero.isStill()).toBe(false);
    // Play asks for the framed view; the kit's own follow() (which centres the Vehicle) is not used.
    expect(follows()).toBe(before);
    expect(engine.getRoute()).toBeDefined();
    runFrames(hero, 60);
    expect(feeds()).toBe(60);
    const depot = engine.getPlaces().find((p) => p.id === DEFAULT_START_PLACE);
    const position = engine.getPosition();
    expect(position && depot && (position.x !== depot.x || position.y !== depot.y)).toBe(true);
  });

  it("ignores a second play", () => {
    const { hero, follows } = stillHero(true);
    hero.play();
    const count = follows();
    hero.play();
    expect(follows()).toBe(count);
  });
});

function fakeButton() {
  const listeners: Record<string, Array<(event: { key: string; preventDefault(): void }) => void>> = {};
  const button = {
    hidden: false,
    addEventListener(type: string, listener: (event: { key: string; preventDefault(): void }) => void) {
      (listeners[type] ??= []).push(listener);
    },
  } as unknown as PlayButtonLike & { hidden: boolean };
  const send = (type: string, key = ""): { prevented: boolean } => {
    const state = { prevented: false };
    for (const listener of listeners[type] ?? []) listener({ key, preventDefault: () => (state.prevented = true) });
    return state;
  };
  return { button, send };
}

describe("Play button", () => {
  it("starts on a pointer click and hides itself", () => {
    const { button, send } = fakeButton();
    let plays = 0;
    wirePlayButton(button, () => (plays += 1));
    send("click");
    expect(plays).toBe(1);
    expect(button.hidden).toBe(true);
  });

  it("starts on Enter and on Space", () => {
    for (const key of ["Enter", " "]) {
      const { button, send } = fakeButton();
      let plays = 0;
      wirePlayButton(button, () => (plays += 1));
      expect(send("keydown", key).prevented).toBe(true);
      expect(plays).toBe(1);
    }
  });

  it("does not start on other keys", () => {
    const { button, send } = fakeButton();
    let plays = 0;
    wirePlayButton(button, () => (plays += 1));
    send("keydown", "a");
    expect(plays).toBe(0);
    expect(button.hidden).toBe(false);
  });

  it("is a real button with its label from the Page_Voice", () => {
    const source = read("../src/dom/play-button.ts");
    expect(source).toContain('createElement("button")');
    expect(read("../src/dom/main.ts")).toContain("pageVoice.heroPlayLabel()");
    expect(pageVoice.heroPlayLabel().length).toBeGreaterThan(0);
  });
});

describe("reading the setting", () => {
  it("reads prefers-reduced-motion once, in main.ts only", () => {
    const main = read("../src/dom/main.ts");
    expect(main.match(/prefers-reduced-motion/g)).toHaveLength(1);
    expect(main.match(/matchMedia\(/g)).toHaveLength(1);
  });
});

describe("page chrome CSS", () => {
  it("holds no animation, transition or keyframes, in or out of a media query", () => {
    const css = read("../src/styles.css");
    expect(css).not.toMatch(/animation/i);
    expect(css).not.toMatch(/transition/i);
    expect(css).not.toMatch(/@keyframes/i);
  });
});

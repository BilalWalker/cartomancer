import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Engine } from "@kit/index.js";
import { noWay, viewNotice } from "../../apps/city-run/src/voice.js";
import { createHeroEngine } from "../src/core/hero-engine.js";
import { ANNOUNCE_INTERVAL_MS } from "../src/core/announce-throttle.js";
import { pageVoice } from "../src/core/page-voice.js";
import { CLOSED_ROAD_ID, CLOSURE_PLACE_ID } from "../src/core/street-closure.js";
import { createBlockTheRoad } from "../src/dom/block-the-road.js";
import type { StreetHero } from "../src/dom/block-the-road.js";
import { createFrameLoop } from "../src/dom/frame-loop.js";
import { mountHero } from "../src/dom/hero.js";
import type { ErrorSlot, HeroHandle, MountFullMapFn } from "../src/dom/hero.js";

const cityText = readFileSync(fileURLToPath(new URL("../../apps/city-run/maps/city.map.json", import.meta.url)), "utf8");
const noopMount = (() => ({ follow: () => undefined, destroy: () => undefined })) as unknown as MountFullMapFn;

class FakeText {
  textContent: string | null = "";
  hidden = true;
}

class FakeButton {
  textContent: string | null = null;
  attributes: Record<string, string> = {};
  private handlers: Array<() => void> = [];
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  addEventListener(_type: "click", listener: () => void): void {
    this.handlers.push(listener);
  }
  click(): void {
    for (const handler of this.handlers) handler();
  }
}

function slot(): ErrorSlot {
  return { textContent: "", hidden: true };
}

/** A tiny map whose only road from the depot to place "b" is the closed road. */
function tinyMap(options: { detour: boolean }): string {
  const nodes = [
    { id: "n-1-2", x: 100, y: 250 },
    { id: "n-1-3", x: 100, y: 350 },
    ...(options.detour
      ? [
          { id: "n-0", x: 100, y: 150 },
          { id: "n-far", x: 100, y: 450 },
        ]
      : []),
  ];
  const roads = [
    { id: CLOSED_ROAD_ID, fromNodeId: "n-1-2", toNodeId: "n-1-3", width: 6, kind: "side" },
    ...(options.detour
      ? [
          { id: "r-up", fromNodeId: "n-0", toNodeId: "n-1-2", width: 6, kind: "side" },
          { id: "r-far", fromNodeId: "n-1-3", toNodeId: "n-far", width: 6, kind: "side" },
        ]
      : []),
  ];
  const place = (id: string, x: number, y: number) => ({ id, name: id, category: "place", x, y });
  const places = [
    place("depot", 100, 250),
    place("b", 100, options.detour ? 450 : 350),
    ...(options.detour ? [place("a", 100, 150)] : []),
    place(CLOSURE_PLACE_ID, 108, options.detour ? 242 : 342),
  ];
  return JSON.stringify({
    formatVersion: 1,
    nodes,
    roads,
    places,
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

interface Rig {
  engine: Engine;
  hero: HeroHandle;
  button: FakeButton;
  line: FakeText;
  region: FakeText;
  block: ReturnType<typeof createBlockTheRoad>;
  clock: { ms: number };
}

function rig(originalText: string, rng: () => number = () => 0): Rig {
  const engine = createHeroEngine();
  const hero = mountHero({
    engine,
    canvas: {} as never,
    errorSlot: slot(),
    guidanceLine: slot(),
    mount: noopMount,
    mapText: originalText,
    rng,
  });
  const button = new FakeButton();
  const line = new FakeText();
  const region = new FakeText();
  const clock = { ms: 0 };
  const block = createBlockTheRoad({
    engine,
    hero,
    originalText,
    button,
    line,
    announceRegion: region,
    now: () => clock.ms,
  });
  return { engine, hero, button, line, region, block, clock };
}

function usesClosedRoad(engine: Engine): boolean {
  return (engine.getRoute()?.parts ?? []).some((part) => part.roadId === CLOSED_ROAD_ID);
}

function routeEnd(engine: Engine): string {
  const parts = engine.getRoute()?.parts ?? [];
  const end = parts[parts.length - 1]?.end;
  return end ? `${end.x},${end.y}` : "none";
}

/**
 * A rig whose first route (from the depot) goes over the closed road, out
 * of forty candidates. Building a candidate loads the whole city, so the
 * candidate that fits the City Run map as it is now is tried first. When
 * the map changes and it fits no longer, the scan of all forty finds one
 * that does, and that one is tried first from then on.
 */
let fittingCandidate = 30;
function cityRigUsingClosedRoad(): Rig {
  const first = rig(cityText, () => fittingCandidate / 40);
  if (usesClosedRoad(first.engine)) return first;
  for (let k = 0; k < 40; k++) {
    const candidate = rig(cityText, () => k / 40);
    if (usesClosedRoad(candidate.engine)) {
      fittingCandidate = k;
      return candidate;
    }
  }
  throw new Error("no first route of the City Run map uses the closed road");
}

function fakeLoop(onFrame: (dtMs: number, nowMs: number) => void) {
  let pending: (() => void) | undefined;
  let clock = 1000;
  const loop = createFrameLoop({
    requestFrame: (cb) => {
      pending = cb;
      return 1;
    },
    cancelFrame: () => {
      pending = undefined;
    },
    now: () => clock,
    onFrame,
  });
  loop.start();
  return {
    tick(): void {
      clock += 16;
      pending?.();
    },
  };
}

function mapOf(engine: Engine): string {
  return JSON.stringify(engine.getMap());
}

describe("Block the road: button", () => {
  it("names the place beside the street, read from the engine, and says what the next press does", () => {
    const r = rig(cityText);
    const name = r.engine.getPlaces().find((p) => p.id === CLOSURE_PLACE_ID)?.name as string;
    expect(name).toBe("Clock Hall");
    expect(r.button.textContent).toBe(pageVoice.closeButtonLabel(name));
    expect(r.button.attributes["aria-pressed"]).toBe("false");
    r.button.click();
    expect(r.button.textContent).toBe(pageVoice.openButtonLabel(name));
    expect(r.button.attributes["aria-pressed"]).toBe("true");
    r.button.click();
    expect(r.button.textContent).toBe(pageVoice.closeButtonLabel(name));
    expect(r.button.attributes["aria-pressed"]).toBe("false");
  });
});

describe("Block the road: lines and their sources", () => {
  it("shows viewNotice of the engine's own notice when the street is closed", () => {
    const r = rig(cityText);
    r.button.click();
    const entry = r.engine.getBlockedRoads().find((blocked) => blocked.roadId === CLOSED_ROAD_ID);
    const message = entry?.notices[0]?.message as string;
    expect(message.length).toBeGreaterThan(0);
    expect(r.line.textContent).toBe(viewNotice(message));
    expect(r.line.hidden).toBe(false);
    expect(r.region.textContent).toBe(viewNotice(message));
  });

  it("shows the Page_Voice open line when the street is opened", () => {
    const r = rig(cityText);
    r.button.click();
    r.clock.ms += ANNOUNCE_INTERVAL_MS;
    r.button.click();
    expect(r.line.textContent).toBe(pageVoice.streetOpen());
    expect(r.region.textContent).toBe(pageVoice.streetOpen());
  });

  it("holds an announcement back for 2 seconds and writes it on flush", () => {
    const r = rig(cityText);
    r.button.click();
    const closedText = r.region.textContent;
    r.clock.ms += 100;
    r.button.click();
    expect(r.line.textContent).toBe(pageVoice.streetOpen());
    expect(r.region.textContent).toBe(closedText);
    r.block.flush(r.clock.ms + ANNOUNCE_INTERVAL_MS);
    expect(r.region.textContent).toBe(pageVoice.streetOpen());
  });

  it("shows the load error and keeps the button state when the map cannot be loaded", () => {
    const hero: StreetHero = { reloadMap: () => ({ ok: false, message: "load failed" }) };
    const button = new FakeButton();
    const line = new FakeText();
    const engine = createHeroEngine();
    engine.loadMap(cityText);
    createBlockTheRoad({
      engine,
      hero,
      originalText: cityText,
      button,
      line,
      announceRegion: new FakeText(),
      now: () => 0,
    });
    button.click();
    expect(line.textContent).toBe("load failed");
    expect(button.attributes["aria-pressed"]).toBe("false");
  });
});

describe("Block the road: replanning", () => {
  it("sets a route that avoids the closed road at once, to the same destination, on a fake clock", () => {
    const r = cityRigUsingClosedRoad();
    const end = routeEnd(r.engine);
    const start = r.engine.getPosition();
    r.button.click();
    // No frame has run: the map is loaded and the route is set inside the press.
    expect(r.engine.getBlockedRoads().some((blocked) => blocked.roadId === CLOSED_ROAD_ID)).toBe(true);
    expect(r.engine.getRoute()).toBeDefined();
    expect(usesClosedRoad(r.engine)).toBe(false);
    expect(routeEnd(r.engine)).toBe(end);
    expect(r.engine.getPosition()).toMatchObject({ x: start?.x, y: start?.y });
    // The route starts on the road beside the vehicle (the kit snaps the start to a road).
    const first = r.engine.getRoute()?.parts[0]?.start;
    expect(Math.hypot((first?.x as number) - (start?.x as number), (first?.y as number) - (start?.y as number))).toBeLessThan(20);
    // 500 ms of frames: the route still avoids the road and still goes to the same place.
    const loop = fakeLoop((dt, now) => r.hero.frame(now, dt));
    for (let i = 0; i < 30; i++) {
      loop.tick();
      expect(usesClosedRoad(r.engine)).toBe(false);
    }
    expect(routeEnd(r.engine)).toBe(end);
  });

  it("goes back to the original map after repeated closing and opening", () => {
    const r = rig(cityText);
    const original = mapOf(r.engine);
    for (let i = 0; i < 6; i++) {
      r.button.click();
      expect(r.block.isClosed()).toBe(i % 2 === 0);
      expect(r.engine.getBlockedRoads().some((b) => b.roadId === CLOSED_ROAD_ID)).toBe(i % 2 === 0);
    }
    expect(mapOf(r.engine)).toBe(original);
    expect(r.engine.getRoute()).toBeDefined();
  });
});

describe("Block the road: no way", () => {
  it("shows the no-way line and picks another place with a route when the destination is cut off", () => {
    const text = tinyMap({ detour: true });
    const r = rig(text);
    expect(routeEnd(r.engine)).toBe("100,450");
    r.button.click();
    // The press set a new destination that has a route, and that route avoids the closed road.
    expect(r.engine.getRoute()).toBeDefined();
    expect(usesClosedRoad(r.engine)).toBe(false);
    expect(routeEnd(r.engine)).not.toBe("100,450");
    const message = (r.engine.setDestination({ placeId: "b" }) as { message: string }).message;
    expect(r.line.textContent).toBe(noWay("other", message));
  });

  it("shows the no-way line, draws no route and keeps the button usable when no place can be reached", () => {
    const text = tinyMap({ detour: false });
    const r = rig(text);
    expect(r.engine.getRoute()).toBeDefined();
    r.button.click();
    expect(r.engine.getRoute()).toBeUndefined();
    const message = (r.engine.setDestination({ placeId: CLOSURE_PLACE_ID }) as { message: string }).message;
    expect(r.line.textContent).toBe(noWay("other", message));
    expect(r.button.attributes["aria-pressed"]).toBe("true");
    // Frames keep feeding the position and draw no route.
    const loop = fakeLoop((dt, now) => r.hero.frame(now, dt));
    for (let i = 0; i < 5; i++) loop.tick();
    expect(r.engine.getRoute()).toBeUndefined();
    // Opening the street gives a route again.
    r.clock.ms += ANNOUNCE_INTERVAL_MS;
    r.button.click();
    expect(r.line.textContent).toBe(pageVoice.streetOpen());
    expect(r.button.attributes["aria-pressed"]).toBe("false");
    expect(r.engine.getRoute()).toBeDefined();
    expect(mapOf(r.engine)).toBe(mapOf(rig(text).engine));
  });

  it("shows the no-way line from a hero answer without a route (fake hero)", () => {
    const hero: StreetHero = { reloadMap: () => ({ ok: true, outcome: "stuck", message: "engine says no" }) };
    const button = new FakeButton();
    const line = new FakeText();
    const engine = createHeroEngine();
    engine.loadMap(cityText);
    createBlockTheRoad({ engine, hero, originalText: cityText, button, line, announceRegion: new FakeText(), now: () => 0 });
    button.click();
    expect(line.textContent).toBe(noWay("other", "engine says no"));
  });
});

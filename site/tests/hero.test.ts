import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { HERO_VIEW_OPTIONS } from "../../apps/city-run/src/views.js";
import { mapLoadError, viewError } from "../../apps/city-run/src/voice.js";
import { HERO_MAP_TEXT, mountHero } from "../src/dom/hero.js";
import type { ErrorSlot, HeroDeps, MountFullMapFn } from "../src/dom/hero.js";

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

interface Calls {
  options: unknown[];
  follow: number;
  destroy: number;
}

function fakeMount(result?: { message: string }): { mount: MountFullMapFn; calls: Calls } {
  const calls: Calls = { options: [], follow: 0, destroy: 0 };
  const mount = ((_canvas: unknown, _engine: unknown, options: unknown) => {
    calls.options.push(options);
    if (result) return { kind: "view-error", ...result };
    return {
      follow: () => {
        calls.follow += 1;
        return undefined;
      },
      destroy: () => {
        calls.destroy += 1;
      },
    };
  }) as unknown as MountFullMapFn;
  return { mount, calls };
}

function slot(): ErrorSlot {
  return { textContent: "", hidden: true };
}

function deps(over: Partial<HeroDeps>): HeroDeps {
  return { engine: new Engine(), canvas: {} as HeroDeps["canvas"], errorSlot: slot(), ...over };
}

describe("hero map text", () => {
  it("is the file City Run loads, through the same raw import", () => {
    expect(HERO_MAP_TEXT).toBe(read("../../apps/city-run/maps/city.map.json"));
    // City Run fetches each map when it is shown; the town's is this file.
    expect(read("../../apps/city-run/src/map-source.ts")).toContain('import("../maps/city.map.json?raw")');
    expect(read("../src/dom/hero.ts")).toContain('from "../../../apps/city-run/maps/city.map.json?raw"');
  });
});

describe("mountHero pictures", () => {
  it("gives the page's pictures to the kit view, on the first mount and after a remount", () => {
    const { mount, calls } = fakeMount();
    const images = { "city-ground": { image: {} as never, width: 3200, height: 2400 } };
    const hero = mountHero(deps({ mount, images }));
    hero.destroy();
    hero.remount();
    expect(calls.options).toHaveLength(2);
    for (const options of calls.options) expect((options as { images?: unknown }).images).toBe(images);
  });

  it("passes no images option when the page has none", () => {
    const { mount, calls } = fakeMount();
    mountHero(deps({ mount }));
    expect("images" in (calls.options[0] as object)).toBe(false);
  });
});

describe("mountHero", () => {
  it("mounts the tilted full map with City Run's view options and never calls the kit's follow()", () => {
    const { mount, calls } = fakeMount();
    const engine = new Engine();
    mountHero(deps({ engine, mount }));
    expect(calls.options).toHaveLength(1);
    const options = calls.options[0] as Record<string, unknown>;
    expect(options).toMatchObject({ tilted: true, ...HERO_VIEW_OPTIONS });
    expect(options.blockDetail).toEqual(HERO_VIEW_OPTIONS.blockDetail);
    expect(options.blockDetail).not.toBe(HERO_VIEW_OPTIONS.blockDetail);
    // The buildings go to the graphics card; the kit falls back to 2D where it cannot.
    expect(options.renderer).toBe("webgl");
    // follow() would centre the Vehicle; the Hero frames it low with pan calls instead.
    expect(calls.follow).toBe(0);
    expect(engine.getPlaces().length).toBeGreaterThan(1);
  });

  it("shows City Run's map-load line and mounts nothing when the map does not load", () => {
    const { mount, calls } = fakeMount();
    const errorSlot = slot();
    const hero = mountHero(deps({ mount, errorSlot, mapText: "not a map" }));
    expect(calls.options).toHaveLength(0);
    expect(errorSlot.hidden).toBe(false);
    expect(errorSlot.textContent).toContain(mapLoadError("").slice(0, 30));
    expect(errorSlot.textContent).toMatch(/^Dispatch lost the city map\./);
    hero.remount();
    expect(calls.options).toHaveLength(0);
  });

  it("shows City Run's view-error line when the view is refused, and does not throw", () => {
    const { mount, calls } = fakeMount({ message: "The canvas has no size." });
    const errorSlot = slot();
    mountHero(deps({ mount, errorSlot }));
    expect(calls.options).toHaveLength(1);
    expect(calls.follow).toBe(0);
    expect(errorSlot.hidden).toBe(false);
    expect(errorSlot.textContent).toBe(viewError("The canvas has no size."));
  });

  it("destroys on a loss and mounts again on a return, without follow()", () => {
    const { mount, calls } = fakeMount();
    const errorSlot = slot();
    const hero = mountHero(deps({ mount, errorSlot }));
    hero.remount();
    expect(calls.options).toHaveLength(1);
    hero.destroy();
    expect(calls.destroy).toBe(1);
    hero.remount();
    expect(calls.options).toHaveLength(2);
    expect(calls.follow).toBe(0);
    expect(errorSlot.hidden).toBe(true);
  });
});

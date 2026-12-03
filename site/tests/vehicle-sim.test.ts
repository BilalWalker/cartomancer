import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { Engine } from "@kit/index.js";
import { loadCity } from "../../apps/city-run/src/load-city.js";
import { createFrameLoop } from "../src/dom/frame-loop.js";
import { mountHero } from "../src/dom/hero.js";
import type { ErrorSlot, HeroDeps, MountFullMapFn } from "../src/dom/hero.js";
import { pageVoice } from "../src/core/page-voice.js";

const siteRoot = fileURLToPath(new URL("..", import.meta.url));
const cityText = readFileSync(fileURLToPath(new URL("../../apps/city-run/maps/city.map.json", import.meta.url)), "utf8");

const noopMount = (() => ({ follow: () => undefined, destroy: () => undefined })) as unknown as MountFullMapFn;

function slot(): ErrorSlot {
  return { textContent: "", hidden: true };
}

function mapText(places: Array<[string, number, number]>, roads: Array<[string, string]>, nodes: Array<[string, number]>): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes: nodes.map(([id, x]) => ({ id, x, y: 0 })),
    roads: roads.map(([a, b], i) => ({ id: `r${i}`, fromNodeId: a, toNodeId: b, width: 6, kind: "main" })),
    places: places.map(([id, x, y]) => ({ id, name: id, category: "place", x, y })),
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

function hero(text: string | undefined, guidanceLine: ErrorSlot, engine = new Engine()) {
  const deps: HeroDeps = {
    engine,
    canvas: {} as HeroDeps["canvas"],
    errorSlot: slot(),
    guidanceLine,
    mount: noopMount,
    ...(text === undefined ? {} : { mapText: text }),
  };
  return { engine, handle: mountHero(deps) };
}

/** A fake frame loop: each `tick` is one frame, 16 ms of fake clock apart. */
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

describe("hero vehicle simulation", () => {
  it("feeds the engine position once per frame, with the frame's timestamp", () => {
    const line = slot();
    const engine = new Engine();
    const { handle } = hero(undefined, line, engine);
    const spy = vi.spyOn(engine, "feedPosition");
    spy.mockClear();
    const stamps: number[] = [];
    const loop = fakeLoop((dt, now) => {
      stamps.push(now);
      handle.frame(now, dt);
    });
    for (let i = 1; i <= 10; i++) {
      loop.tick();
      expect(spy).toHaveBeenCalledTimes(i);
    }
    expect(spy.mock.calls.map((call) => call[1])).toEqual(stamps);
    expect(line.hidden).toBe(true);
  });

  // One drive over three arrivals, checked in steps: the same engine and
  // the same simulation go on from one step to the next, so the drive is
  // the one a single test would make, and no step is a long one.
  const drive = (() => {
    let started:
      | { engine: Engine; loop: ReturnType<typeof fakeLoop>; seen: string[]; arrivedOnFrames: number[]; frames: number }
      | undefined;
    const endOf = (engine: Engine): string => {
      const parts = engine.getRoute()?.parts ?? [];
      const end = parts[parts.length - 1]?.end;
      return end ? `${end.x},${end.y}` : "none";
    };
    const start = () => {
      if (started !== undefined) return started;
      const engine = new Engine();
      const { handle } = hero(undefined, slot(), engine);
      // Before any frame: the first destination is set at mount.
      expect(engine.getRoute()).toBeDefined();
      const seen = [endOf(engine)];
      started = { engine, loop: fakeLoop((dt, now) => handle.frame(now, dt)), seen, arrivedOnFrames: [], frames: 0 };
      return started;
    };
    return {
      start,
      /** Runs frames until `count` destinations were seen in all (the first one included). */
      until(count: number): string[] {
        const d = start();
        // Checked on every frame; the frames it failed on are kept and compared
        // once, because an expectation per frame costs more than the frame.
        while (d.frames < 60000 && d.seen.length < count) {
          d.loop.tick();
          d.frames += 1;
          if (d.engine.getGuidance().arrived !== false) d.arrivedOnFrames.push(d.frames);
          const end = endOf(d.engine);
          if (end !== d.seen[d.seen.length - 1]) d.seen.push(end);
        }
        expect(d.arrivedOnFrames).toEqual([]);
        expect(d.seen.length).toBeGreaterThanOrEqual(count);
        for (let i = 1; i < d.seen.length; i++) expect(d.seen[i]).not.toBe(d.seen[i - 1]);
        return d.seen;
      },
    };
  })();

  it("sets a first destination before any frame", () => {
    const d = drive.start();
    expect(d.seen).toHaveLength(1);
    expect(d.seen[0]).not.toBe("none");
  });

  for (const [arrival, count] of [
    ["first", 2],
    ["second", 3],
    ["third", 4],
  ] as Array<[string, number]>) {
    it(`sets a new, different destination on the ${arrival} arrival`, () => {
      expect(drive.until(count).length).toBeGreaterThanOrEqual(count);
    });
  }

  it("shows the no-destination line, keeps the vehicle still and keeps feeding", () => {
    const text = mapText(
      [["one", 0, 0], ["two", 500, 0]],
      [["a", "b"], ["c", "d"]],
      [["a", 0], ["b", 100], ["c", 500], ["d", 600]],
    );
    const line = slot();
    const engine = new Engine();
    const { handle } = hero(text, line, engine);
    expect(line.textContent).toBe(pageVoice.noDestination());
    const spy = vi.spyOn(engine, "feedPosition");
    const loop = fakeLoop((dt, now) => handle.frame(now, dt));
    for (let i = 0; i < 30; i++) loop.tick();
    expect(spy).toHaveBeenCalledTimes(30);
    for (const call of spy.mock.calls) expect(call[0]).toMatchObject({ x: 0, y: 0 });
    expect(engine.getRoute()).toBeUndefined();
  });

  it("shows the nowhere-to-drive line and sets no destination with fewer than two places", () => {
    const text = mapText([["only", 0, 0]], [["a", "b"]], [["a", 0], ["b", 100]]);
    const line = slot();
    const engine = new Engine();
    const set = vi.spyOn(engine, "setDestination");
    const { handle } = hero(text, line, engine);
    const loop = fakeLoop((dt, now) => handle.frame(now, dt));
    for (let i = 0; i < 10; i++) loop.tick();
    expect(line.textContent).toBe(pageVoice.nowhereToDrive());
    expect(set).not.toHaveBeenCalled();
  });

  it("loads the City Run map for the scenarios above", () => {
    expect(loadCity(new Engine(), cityText).ok).toBe(true);
  });
});

describe("no clock reads in site/src", () => {
  const allowed = new Set(["src/dom/frame-loop.ts", "src/dom/main.ts"]);
  const clockRead = /performance\s*\.\s*now|Date\s*\.\s*now|new\s+Date\b/;

  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
  }

  it("keeps clock reads in frame-loop.ts and main.ts only", () => {
    for (const file of walk(join(siteRoot, "src"))) {
      const name = relative(siteRoot, file).split(sep).join("/");
      if (allowed.has(name)) continue;
      expect(clockRead.test(readFileSync(file, "utf8")), `site/${name} reads the clock`).toBe(false);
    }
  });
});

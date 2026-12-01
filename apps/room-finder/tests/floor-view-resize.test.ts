// Early-look finding F2: a hidden canvas has size 0, the kit refuses a resize
// at that size, and the page kept the error after the view had recovered.
// These tests drive the floor view with a fake mount whose resize answers
// like the kit does.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { asImageHandle } from "@kit/index.js";
import type { ImageEntry, ViewError, mountFullMap } from "@kit/index.js";
import { describe, expect, it } from "vitest";

import { mountFloorView } from "../src/floor-view.js";
import { Game } from "../src/game.js";
import { clearPageError, SHELL_IDS, showPageError, type ShellElement } from "../src/page-shell.js";
import { pictureMissing, viewError, viewNotice } from "../src/voice.js";

const clinicText = readFileSync(
  fileURLToPath(new URL("../maps/clinic.map.json", import.meta.url)),
  "utf8",
);
const pictureEntry: ImageEntry = { image: asImageHandle({ id: "p" }), width: 800, height: 600 };
const ZERO_SIZE: ViewError = {
  message: 'The size "cssWidth" must be a number from 1 to 16384 CSS pixels.',
  field: "cssWidth",
};

function setup(options: { pictureFails?: boolean } = {}) {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  const state = { sized: true, kitRefuses: false, resizes: 0, onResize: (): void => {} };
  const shown: string[] = [];
  let cleared = 0;
  const handle = {
    fit: (): undefined => undefined,
    resize: (): ViewError | undefined => {
      state.resizes += 1;
      return state.kitRefuses ? ZERO_SIZE : undefined;
    },
  };
  const mount = (() => handle) as unknown as typeof mountFullMap;
  return {
    state,
    shown,
    cleared: () => cleared,
    ready: mountFloorView({
      engine: game.getEngine()!,
      canvas: {} as HTMLCanvasElement,
      liveRegion: {} as HTMLElement,
      loadPicture: options.pictureFails
        ? () => Promise.reject(new Error("gone"))
        : () => Promise.resolve(pictureEntry),
      show: (text) => shown.push(text),
      clear: () => void (cleared += 1),
      hasSize: () => state.sized,
      watchResize: (callback) => void (state.onResize = callback),
      mount,
    }),
  };
}

describe("floor view resize while hidden", () => {
  it("skips the resize while the canvas has no size and shows no error", async () => {
    const s = setup();
    await s.ready;
    s.state.sized = false;
    s.state.onResize();
    expect(s.state.resizes).toBe(0);
    expect(s.shown).toEqual([]);
  });

  it("resizes again once the size is back, with nothing to clear", async () => {
    const s = setup();
    await s.ready;
    s.state.sized = false;
    s.state.onResize();
    s.state.sized = true;
    s.state.onResize();
    expect(s.state.resizes).toBe(1);
    expect(s.shown).toEqual([]);
    expect(s.cleared()).toBe(0);
  });

  it("takes its own resize error away when a later resize works", async () => {
    const s = setup();
    await s.ready;
    s.state.kitRefuses = true;
    s.state.onResize();
    expect(s.shown).toEqual([viewError(ZERO_SIZE.message)]);
    expect(s.cleared()).toBe(0);
    s.state.kitRefuses = false;
    s.state.onResize();
    expect(s.cleared()).toBe(1);
    s.state.onResize();
    expect(s.cleared()).toBe(1);
  });

  it("leaves a missing-picture message alone when a resize works", async () => {
    const s = setup({ pictureFails: true });
    await s.ready;
    s.state.onResize();
    expect(s.shown).toEqual([pictureMissing()]);
    expect(s.cleared()).toBe(0);
  });
});

// The text of the kit's viewNotReady error, which fit() returns while the
// canvas has a CSS width or height of 0.
const NOT_READY: ViewError = {
  message:
    "The view is not ready: the canvas has a CSS width or height of 0, so fit has nothing to act on yet. It starts when the canvas gets a size.",
  field: "canvas",
};

describe("a view that waits for a size is not an error", () => {
  function waitingSetup(options: { pictureFails?: boolean; fitResult?: ViewError } = {}) {
    const game = new Game({ mapText: clinicText });
    game.start(0);
    const state = { sized: false, onResize: (): void => {} };
    const shown: string[] = [];
    let cleared = 0;
    const handle = {
      fit: (): ViewError | undefined => options.fitResult ?? (state.sized ? undefined : NOT_READY),
      resize: (): undefined => undefined,
    };
    const mount = (() => handle) as unknown as typeof mountFullMap;
    const ready = mountFloorView({
      engine: game.getEngine()!,
      canvas: {} as HTMLCanvasElement,
      liveRegion: {} as HTMLElement,
      loadPicture: options.pictureFails
        ? () => Promise.reject(new Error("gone"))
        : () => Promise.resolve(pictureEntry),
      show: (text) => shown.push(text),
      clear: () => void (cleared += 1),
      hasSize: () => state.sized,
      watchResize: (callback) => void (state.onResize = callback),
      mount,
    });
    return { state, shown, cleared: () => cleared, ready };
  }

  it("shows nothing for the fit answer of a canvas with no size, then nothing when it is shown", async () => {
    const s = waitingSetup();
    await s.ready;
    expect(s.shown).toEqual([]);
    s.state.sized = true;
    s.state.onResize();
    expect(s.shown).toEqual([]);
    expect(s.cleared()).toBe(0);
  });

  it("still shows a fit error of a canvas that has a size", async () => {
    const real: ViewError = { message: "The map has no usable extent.", field: "map" };
    const s = waitingSetup({ fitResult: real });
    s.state.sized = true;
    await s.ready;
    expect(s.shown).toEqual([viewNotice(real.message)]);
  });

  it("clears a note that was shown when the view draws, and keeps the missing-picture line", async () => {
    const real: ViewError = { message: "The map has no usable extent.", field: "map" };
    const s = waitingSetup({ fitResult: real, pictureFails: true });
    s.state.sized = true;
    await s.ready;
    expect(s.shown).toEqual([pictureMissing(), viewNotice(real.message)]);
    s.state.onResize();
    expect(s.cleared()).toBe(1);
    expect(s.shown.at(-1)).toBe(pictureMissing());
  });
});

describe("kit notices while hidden", () => {
  function noticeSetup() {
    const game = new Game({ mapText: clinicText });
    game.start(0);
    const state = { sized: true };
    const shown: string[] = [];
    let onNotice: (notice: { message: string }) => void = () => {};
    const mount = ((_canvas: unknown, _engine: unknown, options: Record<string, unknown>) => {
      onNotice = options["onNotice"] as typeof onNotice;
      return { fit: () => undefined, resize: () => undefined };
    }) as unknown as typeof mountFullMap;
    const ready = mountFloorView({
      engine: game.getEngine()!,
      canvas: {} as HTMLCanvasElement,
      liveRegion: {} as HTMLElement,
      loadPicture: () => Promise.resolve(pictureEntry),
      show: (text) => shown.push(text),
      hasSize: () => state.sized,
      watchResize: () => undefined,
      mount,
    });
    return { state, shown, ready, notice: (message: string) => onNotice({ message }) };
  }

  it("shows no notice while the canvas has no size", async () => {
    const s = noticeSetup();
    await s.ready;
    s.state.sized = false;
    s.notice('The size "cssWidth" must be a number from 1 to 16384 CSS pixels.');
    expect(s.shown).toEqual([]);
  });

  it("still shows a notice while the canvas has a size", async () => {
    const s = noticeSetup();
    await s.ready;
    s.notice("Zoom was kept inside its limit.");
    expect(s.shown).toEqual([viewNotice("Zoom was kept inside its limit.")]);
  });
});

describe("page error clearing", () => {
  it("hides the alert and empties it", () => {
    const el: ShellElement = { textContent: "", hidden: true };
    const doc = {
      title: "",
      getElementById: (id: string) => (id === SHELL_IDS.error ? el : null),
    };
    showPageError(doc, "A problem.");
    expect(el.hidden).toBe(false);
    clearPageError(doc);
    expect(el.textContent).toBe("");
    expect(el.hidden).toBe(true);
  });
});

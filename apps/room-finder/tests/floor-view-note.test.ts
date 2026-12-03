// A note of the view (a zoom limit, for example) is not an error. It goes to
// the quiet status line, not to the alert box, where it stayed for the rest
// of the visit and pushed the page down.
import { asImageHandle } from "@kit/index.js";
import type { ImageEntry, mountFullMap } from "@kit/index.js";
import { describe, expect, it } from "vitest";

import { mountFloorView } from "../src/floor-view.js";
import { viewError, viewNotice } from "../src/voice.js";

const pictureEntry: ImageEntry = { image: asImageHandle({ id: "p" }), width: 1200, height: 900 };

function setup(resizeResult?: { message: string }) {
  const shown: string[] = [];
  const notes: string[] = [];
  let cleared = 0;
  let onNotice: (notice: { message: string }) => void = () => {};
  let onResize: () => void = () => {};
  const mount = ((_canvas: unknown, _engine: unknown, options: Record<string, unknown>) => {
    onNotice = options["onNotice"] as typeof onNotice;
    return { fit: () => undefined, resize: () => resizeResult };
  }) as unknown as typeof mountFullMap;
  const ready = mountFloorView({
    engine: {} as never,
    canvas: {} as HTMLCanvasElement,
    liveRegion: {} as HTMLElement,
    loadPicture: () => Promise.resolve(pictureEntry),
    show: (text) => shown.push(text),
    note: (text) => notes.push(text),
    clear: () => void (cleared += 1),
    watchResize: (callback) => void (onResize = callback),
    mount,
  });
  return { shown, notes, ready, cleared: () => cleared, notice: (m: string) => onNotice({ message: m }), resize: () => onResize() };
}

describe("view notes", () => {
  it("go to the status line and leave the alert box empty", async () => {
    const s = setup();
    await s.ready;
    s.notice("The highest zoom is reached, so the map is not zoomed in further.");
    expect(s.notes).toEqual([viewNotice("The highest zoom is reached, so the map is not zoomed in further.")]);
    expect(s.shown).toEqual([]);
    // Nothing was put in the alert box, so a resize has nothing to take away.
    s.resize();
    expect(s.cleared()).toBe(0);
  });

  it("leave a view error in the alert box", async () => {
    const s = setup({ message: "The size is wrong." });
    await s.ready;
    s.resize();
    expect(s.shown).toEqual([viewError("The size is wrong.")]);
    expect(s.notes).toEqual([]);
  });
});

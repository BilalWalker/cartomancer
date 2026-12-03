// The Picture tool's row with stand-in elements: a chosen picture goes under
// the map fitted to the work area at half strength, the width and strength
// change it as one History step each, a map that names a picture keeps its
// width and strength when that picture is chosen, a file that is not a
// picture or cannot be read is said, and Remove takes it away.

import { describe, expect, it } from "vitest";
import type { ImageLookup } from "@kit/index.js";
import { DEFAULT_PICTURE_OPACITY } from "../src/model/background-picture.js";
import type { Document } from "../src/model/types.js";
import { mountPicturePanel } from "../src/ui/picture-panel.js";
import type { LoadedPicture, PictureFileLike } from "../src/ui/picture-panel.js";
import { picture as say } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

type Listener = (...args: never[]) => void;

interface Fake {
  fire(type: string): void;
  addEventListener(type: string, l: Listener): void;
  removeEventListener(): void;
  setAttribute(): void;
}

function element<T extends object>(extra: T): T & Fake {
  const listeners = new Map<string, Listener[]>();
  return Object.assign(extra, {
    addEventListener(type: string, l: Listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), l]);
    },
    removeEventListener() {},
    setAttribute() {},
    fire(type: string) {
      for (const l of listeners.get(type) ?? []) (l as () => void)();
    },
  });
}

function setup(start: Document = emptyDocument(), sizes: Record<string, { width: number; height: number }> = {}) {
  const history: Document[] = [start];
  let lookup: ImageLookup | undefined;
  let clicked = 0;
  const fileField = element({
    files: null as ArrayLike<PictureFileLike> | null,
    value: "",
    click: () => void clicked++,
  });
  const parts = {
    row: element({ hidden: true }),
    chooseButton: element({ disabled: false }),
    fileField,
    widthField: element({ value: "", disabled: false }),
    strengthField: element({ value: "", disabled: false }),
    removeButton: element({ disabled: false }),
    message: { textContent: "" as string | null, hidden: true },
  };
  const panel = mountPicturePanel({
    ...parts,
    present: () => history[history.length - 1]!,
    commit: (doc) => {
      history.push(doc);
      panel.show(doc);
    },
    loadPicture: async (file): Promise<LoadedPicture> => {
      const size = sizes[file.name];
      if (size === undefined) throw new Error("unreadable");
      return { image: { name: file.name }, ...size };
    },
    picturesChanged: (l) => {
      lookup = l;
    },
  });
  panel.show(start);
  const choose = async (name: string, type = "image/png"): Promise<void> => {
    fileField.files = [{ name, type }];
    fileField.fire("change");
    await panel.settled();
  };
  return { panel, parts, history, choose, now: () => history[history.length - 1]!, lookup: () => lookup, clicks: () => clicked };
}

describe("Picture tool row", () => {
  it("shows the row only while the Picture tool is active", () => {
    const t = setup();
    t.panel.syncTool("picture");
    expect(t.parts.row.hidden).toBe(false);
    t.panel.syncTool("road");
    expect(t.parts.row.hidden).toBe(true);
  });

  it("asks for a picture while the map has none, with width, strength and remove switched off", () => {
    const t = setup();
    expect(t.parts.message.textContent).toBe(say.none);
    expect(t.parts.widthField.disabled).toBe(true);
    expect(t.parts.strengthField.disabled).toBe(true);
    expect(t.parts.removeButton.disabled).toBe(true);
    t.parts.chooseButton.fire("click");
    expect(t.clicks()).toBe(1);
  });

  it("puts a chosen picture under the map, fitted and at half strength, as one History step", async () => {
    const t = setup(emptyDocument(), { "Ground floor.png": { width: 1600, height: 900 } });
    await t.choose("Ground floor.png");
    expect(t.history).toHaveLength(2);
    expect(t.now().backgroundPicture).toEqual({ ref: "Ground-floor.png", scale: 0.5, opacity: DEFAULT_PICTURE_OPACITY });
    expect(t.parts.widthField.value).toBe("800");
    expect(t.parts.strengthField.value).toBe("50");
    expect(t.parts.removeButton.disabled).toBe(false);
    expect(t.parts.message.textContent).toBe(say.shown("Ground-floor.png"));
    const lookup = t.lookup() as (ref: string) => unknown;
    expect(lookup("Ground-floor.png")).toMatchObject({ width: 1600, height: 900 });
  });

  it("changes the width and the strength, one History step each, and refuses a width that is not above 0", async () => {
    const t = setup(emptyDocument(), { "plan.png": { width: 400, height: 300 } });
    await t.choose("plan.png");
    t.parts.widthField.value = "200";
    t.parts.widthField.fire("change");
    expect(t.now().backgroundPicture?.scale).toBe(0.5);
    t.parts.strengthField.value = "80";
    t.parts.strengthField.fire("change");
    expect(t.now().backgroundPicture?.opacity).toBe(0.8);
    expect(t.history).toHaveLength(4);
    for (const bad of ["0", "-5", "abc", "", "0.0001", "1e-300", "1e300", "100001"]) {
      t.parts.widthField.value = bad;
      t.parts.widthField.fire("change");
      expect(t.parts.message.textContent).toBe(say.badWidth);
      expect(t.parts.widthField.value).toBe("200");
    }
    expect(t.history).toHaveLength(4);
  });

  it("keeps the width and strength a map gives the picture it names, and says the picture is missing until then", async () => {
    const named: Document = { ...emptyDocument(), backgroundPicture: { ref: "plan.png", scale: 0.25, opacity: 0.3 } };
    const t = setup(named, { "plan.png": { width: 400, height: 300 } });
    expect(t.parts.message.textContent).toBe(say.missing("plan.png"));
    expect(t.parts.widthField.disabled).toBe(true);
    expect(t.parts.strengthField.value).toBe("30");
    await t.choose("plan.png");
    expect(t.history).toHaveLength(1);
    expect(t.now().backgroundPicture).toEqual({ ref: "plan.png", scale: 0.25, opacity: 0.3 });
    expect(t.parts.widthField.value).toBe("100");
    expect(t.parts.message.textContent).toBe(say.shown("plan.png"));
  });

  it("replaces another picture, keeping its strength", async () => {
    const named: Document = { ...emptyDocument(), backgroundPicture: { ref: "old.png", scale: 0.25, opacity: 0.3 } };
    const t = setup(named, { "new.png": { width: 800, height: 600 } });
    await t.choose("new.png");
    expect(t.now().backgroundPicture).toEqual({ ref: "new.png", scale: 1, opacity: 0.3 });
  });

  it("says when a file is not a picture or cannot be read, and changes nothing", async () => {
    const t = setup(emptyDocument(), {});
    await t.choose("notes.txt", "text/plain");
    expect(t.parts.message.textContent).toBe(say.notAPicture);
    await t.choose("broken.png");
    expect(t.parts.message.textContent).toBe(say.notRead);
    expect(t.history).toHaveLength(1);
    expect(t.lookup()).toBeUndefined();
  });

  it("removes the picture as one History step and says so", async () => {
    const t = setup(emptyDocument(), { "plan.png": { width: 400, height: 300 } });
    await t.choose("plan.png");
    t.parts.removeButton.fire("click");
    expect(t.history).toHaveLength(3);
    expect(t.now().backgroundPicture).toBeUndefined();
    expect(t.parts.message.textContent).toBe(say.removed);
    expect(t.parts.removeButton.disabled).toBe(true);
  });
});

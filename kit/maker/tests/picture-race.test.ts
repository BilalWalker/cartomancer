import { describe, expect, it } from "vitest";

import { mountPicturePanel } from "../src/ui/picture-panel.js";
import type { LoadedPicture, PictureFileLike } from "../src/ui/picture-panel.js";
import type { Document } from "../src/model/types.js";
import { picture as say } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

// A large picture takes seconds to read. A person who then chooses another
// file once got the first one all the same, when its reading ended last.

type Listener = (...args: never[]) => void;

function element<T extends object>(extra: T) {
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

function setup() {
  const history: Document[] = [emptyDocument()];
  /** One way to end the reading of each file, by its name. */
  const pending = new Map<string, { done: (p: LoadedPicture) => void; fail: () => void }>();
  const fileField = element({ files: null as ArrayLike<PictureFileLike> | null, value: "", click: () => undefined });
  const message = { textContent: "" as string | null, hidden: true };
  const panel = mountPicturePanel({
    row: element({ hidden: true }),
    chooseButton: element({ disabled: false }),
    fileField,
    widthField: element({ value: "", disabled: false }),
    strengthField: element({ value: "", disabled: false }),
    removeButton: element({ disabled: false }),
    message,
    present: () => history[history.length - 1]!,
    commit: (doc) => {
      history.push(doc);
      panel.show(doc);
    },
    loadPicture: (file) => new Promise<LoadedPicture>((done, fail) => pending.set(file.name, { done, fail: () => fail(new Error("unreadable")) })),
    picturesChanged: () => undefined,
  });
  panel.show(history[0]!);
  const choose = (name: string): void => {
    fileField.files = [{ name, type: "image/png" }];
    fileField.fire("change");
  };
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  return { history, pending, message, choose, flush, now: () => history[history.length - 1]! };
}

describe("two pictures chosen one after the other", () => {
  it("the last one chosen is the picture, though the first is read last", async () => {
    const t = setup();
    t.choose("large.png");
    t.choose("small.png");
    t.pending.get("small.png")!.done({ image: {}, width: 400, height: 300 });
    await t.flush();
    expect(t.now().backgroundPicture?.ref).toBe("small.png");
    t.pending.get("large.png")!.done({ image: {}, width: 9000, height: 9000 });
    await t.flush();
    expect(t.now().backgroundPicture?.ref).toBe("small.png");
    expect(t.history).toHaveLength(2);
    expect(t.message.textContent).toBe(say.shown("small.png"));
  });

  it("a first file that cannot be read says nothing once another was chosen", async () => {
    const t = setup();
    t.choose("broken.png");
    t.choose("small.png");
    t.pending.get("small.png")!.done({ image: {}, width: 400, height: 300 });
    await t.flush();
    t.pending.get("broken.png")!.fail();
    await t.flush();
    expect(t.message.textContent).toBe(say.shown("small.png"));
    expect(t.history).toHaveLength(2);
  });

  it("the last one chosen is the picture when the first is read first", async () => {
    const t = setup();
    t.choose("first.png");
    t.choose("second.png");
    t.pending.get("first.png")!.done({ image: {}, width: 400, height: 300 });
    await t.flush();
    expect(t.now().backgroundPicture).toBeUndefined();
    t.pending.get("second.png")!.done({ image: {}, width: 400, height: 300 });
    await t.flush();
    expect(t.now().backgroundPicture?.ref).toBe("second.png");
    expect(t.history).toHaveLength(2);
  });
});

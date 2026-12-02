// The Autosave on the page, with stub elements, a fake storage and a fake Scheduler.

import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { AUTOSAVE_KEY, save } from "../src/model/autosave";
import type { AutosaveStorage } from "../src/model/autosave";
import type { Scheduler } from "../src/model/debounce";
import type { Document } from "../src/model/types";
import { AUTOSAVE_DELAY_MS, mountAutosavePanel, readKept } from "../src/ui/autosave-panel";
import type { OpenOutcome } from "../src/ui/autosave-panel";
import { autosaveText } from "../src/voice";
import { emptyDocument } from "./generators";

/** A Document with one node, so that it differs from the empty one. */
function smallDocument(): Document {
  return { ...emptyDocument(), nodes: [{ id: "n1", x: 5, y: 6 }] };
}

class FakeScheduler implements Scheduler {
  now = 0;
  private tasks: Array<{ at: number; fn: () => void; live: boolean }> = [];
  after(ms: number, fn: () => void): () => void {
    const task = { at: this.now + ms, fn, live: true };
    this.tasks.push(task);
    return () => {
      task.live = false;
    };
  }
  advance(ms: number): void {
    this.now += ms;
    for (const task of this.tasks) {
      if (task.live && task.at <= this.now) {
        task.live = false;
        task.fn();
      }
    }
  }
}

interface FakeStorage extends AutosaveStorage {
  map: Map<string, string>;
  writes: number;
  refuse: boolean;
}

function fakeStorage(initial?: string): FakeStorage {
  const map = new Map<string, string>();
  if (initial !== undefined) map.set(AUTOSAVE_KEY, initial);
  const s: FakeStorage = {
    map,
    writes: 0,
    refuse: false,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (s.refuse) throw new Error("quota");
      s.writes += 1;
      map.set(k, v);
    },
    removeItem: (k) => void map.delete(k),
  };
  return s;
}

type Listener = (event: never) => void;

class Stub {
  hidden = false;
  disabled = false;
  textContent: string | null = "";
  attrs = new Map<string, string>();
  focused = false;
  private listeners = new Map<string, Listener[]>();
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  addEventListener(type: string, fn: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  removeEventListener(): void {}
  focus(): void {
    this.focused = true;
  }
  fire(type: string, event: unknown = {}): void {
    for (const fn of this.listeners.get(type) ?? []) (fn as (e: unknown) => void)(event);
  }
}

function setup(opened: OpenOutcome, storage = fakeStorage()) {
  const scheduler = new FakeScheduler();
  const el = {
    openNote: new Stub(),
    ignore: new Stub(),
    saved: new Stub(),
    refused: new Stub(),
    startOverButton: new Stub(),
    box: new Stub(),
    question: new Stub(),
    yes: new Stub(),
    cancel: new Stub(),
    status: new Stub(),
  };
  let current: Document = smallDocument();
  const calls = { startOver: 0, ignore: 0 };
  const panel = mountAutosavePanel({
    scheduler,
    storage,
    now: () => 1_000 + scheduler.now,
    clock: (ms) => `t${ms}`,
    opened,
    openNote: el.openNote,
    ignoreButton: el.ignore,
    savedLine: el.saved,
    refusedLine: el.refused,
    startOverButton: el.startOverButton,
    startOverBox: el.box,
    startOverQuestion: el.question,
    startOverYes: el.yes,
    startOverCancel: el.cancel,
    statusLine: el.status,
    getDocument: () => current,
    startOver: () => void (calls.startOver += 1),
    ignore: () => void (calls.ignore += 1),
  });
  return {
    scheduler,
    storage,
    el,
    panel,
    calls,
    change(doc: Document): void {
      current = doc;
      panel.documentChanged(doc);
    },
  };
}

const none: OpenOutcome = { kind: "none" };

describe("autosave on the page", () => {
  it("writes 1000 ms after the last change, and each change restarts the wait", () => {
    const t = setup(none);
    expect(AUTOSAVE_DELAY_MS).toBe(1000);
    t.change(smallDocument());
    t.scheduler.advance(999);
    expect(t.storage.writes).toBe(0);
    expect(t.panel.status().pending).toBe(true);
    t.change(smallDocument());
    t.scheduler.advance(999);
    expect(t.storage.writes).toBe(0);
    t.scheduler.advance(1);
    expect(t.storage.writes).toBe(1);
    expect(t.panel.status()).toMatchObject({ pending: false, refused: false, savedAtMs: 1000 + 1998 + 1 + 0 });
    expect(t.el.saved.hidden).toBe(false);
    expect(t.el.saved.textContent).toBe(autosaveText.lastSaved("t2999"));
  });

  it("writes nothing when nothing changed, and hides the last saved line", () => {
    const t = setup(none);
    t.scheduler.advance(5000);
    expect(t.storage.writes).toBe(0);
    expect(t.el.saved.hidden).toBe(true);
    expect(t.el.openNote.hidden).toBe(true);
    expect(t.el.ignore.hidden).toBe(true);
    expect(t.panel.status()).toEqual({ available: true, savedAtMs: null, pending: false, refused: false, opened: "none" });
  });

  it("flush writes a waiting change at once", () => {
    const t = setup(none);
    t.change(smallDocument());
    t.panel.flush();
    expect(t.storage.writes).toBe(1);
    t.scheduler.advance(2000);
    expect(t.storage.writes).toBe(1);
    t.panel.flush();
    expect(t.storage.writes).toBe(1);
  });

  it("a kept map is announced with a way to ignore it", () => {
    const storage = fakeStorage();
    save(storage, smallDocument(), 42);
    const kept = readKept(storage, new Engine());
    expect(kept.kind).toBe("restored");
    const t = setup(kept, storage);
    expect(t.el.openNote.textContent).toBe(autosaveText.restored);
    expect(t.el.openNote.hidden).toBe(false);
    expect(t.el.ignore.hidden).toBe(false);
    expect(t.el.saved.textContent).toBe(autosaveText.lastSaved("t42"));
    t.el.ignore.fire("click");
    expect(t.calls.ignore).toBe(1);
    expect(t.el.openNote.hidden).toBe(true);
    expect(t.el.ignore.hidden).toBe(true);
    expect(t.el.status.textContent).toBe(autosaveText.ignored);
  });

  it("the way to ignore goes away at the first change", () => {
    const t = setup({ kind: "restored", doc: smallDocument(), savedAtMs: 1 });
    t.change(smallDocument());
    expect(t.el.ignore.hidden).toBe(true);
  });

  it("an unreadable copy is named, left in storage, and gives an empty start", () => {
    const storage = fakeStorage("{not json");
    const kept = readKept(storage, new Engine());
    expect(kept).toEqual({ kind: "unreadable", message: autosaveText.unreadable });
    const t = setup(kept, storage);
    expect(t.el.openNote.textContent).toBe(autosaveText.unreadable);
    expect(t.el.ignore.hidden).toBe(true);
    expect(storage.map.get(AUTOSAVE_KEY)).toBe("{not json");
    expect(storage.writes).toBe(0);
  });

  it("an unknown version is named", () => {
    const text = JSON.stringify({ kind: "cartomancer-maker-autosave", version: 99 });
    const kept = readKept(fakeStorage(text), new Engine());
    expect(kept).toEqual({ kind: "unknown-version", message: autosaveText.unknownVersion });
  });

  it("nothing kept reads as none", () => {
    expect(readKept(fakeStorage(), new Engine())).toEqual(none);
  });

  it("a refused write shows the not-kept note until a write works", () => {
    const storage = fakeStorage();
    storage.refuse = true;
    const t = setup(none, storage);
    t.change(emptyDocument());
    t.scheduler.advance(1000);
    expect(t.el.refused.textContent).toBe(autosaveText.refused);
    expect(t.el.refused.hidden).toBe(false);
    expect(t.panel.status()).toMatchObject({ refused: true, savedAtMs: null });
    expect(t.el.saved.hidden).toBe(true);
    storage.refuse = false;
    t.change(emptyDocument());
    t.scheduler.advance(1000);
    expect(t.el.refused.hidden).toBe(true);
    expect(t.panel.status().refused).toBe(false);
    expect(t.el.saved.hidden).toBe(false);
  });
});

describe("start over on the page", () => {
  it("asks first, naming what is lost, and focuses Cancel", () => {
    const t = setup(none);
    expect(t.el.box.hidden).toBe(true);
    t.el.startOverButton.fire("click");
    expect(t.el.box.hidden).toBe(false);
    expect(t.el.question.textContent).toContain("roads");
    expect(t.el.startOverButton.attrs.get("aria-expanded")).toBe("true");
    expect(t.el.cancel.focused).toBe(true);
    expect(t.calls.startOver).toBe(0);
  });

  it("does it once on yes", () => {
    const t = setup(none);
    t.el.startOverButton.fire("click");
    t.el.yes.fire("click");
    expect(t.calls.startOver).toBe(1);
    expect(t.el.box.hidden).toBe(true);
    expect(t.el.status.textContent).toBe(autosaveText.startedOver);
    t.el.yes.fire("click");
    expect(t.calls.startOver).toBe(1);
  });

  it("keeps the map on Cancel and on Escape", () => {
    const t = setup(none);
    t.el.startOverButton.fire("click");
    t.el.cancel.fire("click");
    expect(t.calls.startOver).toBe(0);
    expect(t.el.box.hidden).toBe(true);
    expect(t.el.status.textContent).toBe(autosaveText.startOverCancelled);
    t.el.startOverButton.fire("click");
    t.el.box.fire("keydown", { key: "Escape" });
    expect(t.el.box.hidden).toBe(true);
    expect(t.calls.startOver).toBe(0);
  });

  it("counts are said in singular and plural", () => {
    const one = autosaveText.startOverQuestion({ roads: 1, places: 0, areas: 2, props: 1 });
    expect(one).toContain("1 road,");
    expect(one).toContain("0 places");
    expect(one).toContain("2 blocked areas");
    expect(one).toContain("1 prop)");
  });
});

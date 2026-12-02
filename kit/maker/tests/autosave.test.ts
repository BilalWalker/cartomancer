import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { AUTOSAVE_KEY, AUTOSAVE_VERSION, load, save, startOver } from "../src/model/autosave";
import type { AutosaveStorage } from "../src/model/autosave";
import { History } from "../src/model/history";
import { autosaveText } from "../src/voice";
import { emptyDocument, smallDocument } from "./generators";

function fakeStorage(initial?: string, refuse = false): AutosaveStorage & { map: Map<string, string>; writes: number } {
  const map = new Map<string, string>();
  if (initial !== undefined) map.set(AUTOSAVE_KEY, initial);
  const s = {
    map,
    writes: 0,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (refuse) throw new Error("quota");
      s.writes += 1;
      map.set(k, v);
    },
    removeItem: (k: string) => void map.delete(k),
  };
  return s;
}

describe("autosave", () => {
  it("first run: nothing is kept", () => {
    expect(load(fakeStorage(), new Engine())).toEqual({ none: true });
  });

  it("keeps and restores a document with its size and time", () => {
    const storage = fakeStorage();
    const doc = { ...emptyDocument({ width: 1200, height: 900 }), nodes: [{ id: "n1", x: 5, y: 6 }] };
    expect(save(storage, doc, 1234)).toEqual({ ok: true });
    const r = load(storage, new Engine());
    expect(r).toEqual({ doc: { ...doc, counters: { ...doc.counters, node: 2 } }, savedAtMs: 1234 });
  });

  it("an unknown version is reported and stays in storage untouched", () => {
    const text = JSON.stringify({ kind: "cartomancer-maker-autosave", version: AUTOSAVE_VERSION + 1, mapText: "x" });
    const storage = fakeStorage(text);
    const r = load(storage, new Engine());
    expect(r).toEqual({ error: "unknown-version", message: autosaveText.unknownVersion });
    expect(storage.map.get(AUTOSAVE_KEY)).toBe(text);
    expect(storage.writes).toBe(0);
  });

  it("text that is not JSON is unreadable and stays", () => {
    const storage = fakeStorage("{not json");
    expect(load(storage, new Engine())).toEqual({ error: "unreadable", message: autosaveText.unreadable });
    expect(storage.map.get(AUTOSAVE_KEY)).toBe("{not json");
  });

  it("a refused write is returned in plain words and does not throw", () => {
    const r = save(fakeStorage(undefined, true), emptyDocument(), 1);
    expect(r).toEqual({ error: "storage-refused", message: autosaveText.refused });
  });

  it("start over is one undoable step with the same size", () => {
    const doc = { ...emptyDocument({ width: 1000, height: 700 }), nodes: [{ id: "n1", x: 1, y: 2 }] };
    const history = new History(doc);
    const blank = startOver(history);
    expect(blank.nodes).toEqual([]);
    expect(blank.size).toEqual({ width: 1000, height: 700 });
    expect(history.undoDepth).toBe(1);
    expect(history.undo()).toBe(doc);
  });
});

describe("Property 13: autosave round trip and bad text", () => {
  /** **Validates: Requirements 17.1, 17.2, 17.3** */
  it("load(save(doc)) equals doc and its size", () => {
    fc.assert(
      fc.property(smallDocument, fc.integer({ min: 0, max: 2 ** 40 }), (doc, now) => {
        const storage = fakeStorage();
        expect(save(storage, doc, now)).toEqual({ ok: true });
        const r = load(storage, new Engine());
        expect(r).toEqual({ doc, savedAtMs: now });
      }),
      { numRuns: 100 },
    );
  });

  it("any other text gives an error or none, never throws, and leaves storage alone", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json(), fc.constantFrom("null", "[]", "{}", "42", '"x"')), (text) => {
        const storage = fakeStorage(text);
        const r = load(storage, new Engine());
        expect("error" in r || "none" in r).toBe(true);
        expect(storage.map.get(AUTOSAVE_KEY)).toBe(text);
        expect(storage.writes).toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});

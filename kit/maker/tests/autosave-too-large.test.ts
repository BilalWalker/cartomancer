import { describe, expect, it } from "vitest";

import { AUTOSAVE_KEY, LARGE_AUTOSAVE_CHARS, save } from "../src/model/autosave.js";
import type { AutosaveStorage } from "../src/model/autosave.js";
import type { Document } from "../src/model/types.js";
import { autosaveText } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

// A browser keeps only a few megabytes for a page. A map of tens of
// thousands of buildings is more than that, so the browser refuses it.
// The note then names the reason (the size of the map), not only that
// nothing was kept.

/** Storage that keeps at most `room` characters, like a browser's quota. */
function storageWithRoom(room: number): AutosaveStorage & { kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => {
      if (value.length > room) throw new Error("QuotaExceededError");
      kept.set(key, value);
    },
    removeItem: (key) => void kept.delete(key),
  };
}

function manyBuildings(count: number): Document {
  const doc = emptyDocument({ width: 4000, height: 4000 });
  doc.props = [];
  for (let i = 0; i < count; i += 1) {
    doc.props.push({
      id: `x${i + 1}`,
      kind: "building",
      x: 10 + (i % 200) * 19.5,
      y: 10 + Math.floor(i / 200) * 19.5,
      width: 12.5,
      height: 14.5,
      rotationDegrees: 0,
      blockHeight: 9.5,
    });
  }
  return doc;
}

describe("a map too large for the browser to keep", () => {
  it("says that the map is too large, with its size, and to save a file", () => {
    const storage = storageWithRoom(LARGE_AUTOSAVE_CHARS);
    const result = save(storage, manyBuildings(20_000), 1);
    if (!("error" in result)) throw new Error("the write was not refused");
    expect(result.error).toBe("too-large");
    expect(result.message).toMatch(/^This map is too large for your browser to keep between visits \(about \d+(\.\d)? MB\)\./);
    expect(result.message).toMatch(/[Ss]ave a file/);
    expect(storage.kept.has(AUTOSAVE_KEY)).toBe(false);
  });

  it("keeps the plain not-kept sentence when a small map is refused", () => {
    const result = save(storageWithRoom(10), emptyDocument(), 1);
    expect(result).toEqual({ error: "storage-refused", message: autosaveText.refused });
  });

  it("keeps a large map when the browser has the room", () => {
    const storage = storageWithRoom(Number.MAX_SAFE_INTEGER);
    expect(save(storage, manyBuildings(20_000), 1)).toEqual({ ok: true });
    expect(storage.kept.get(AUTOSAVE_KEY)!.length).toBeGreaterThan(LARGE_AUTOSAVE_CHARS);
  });
});

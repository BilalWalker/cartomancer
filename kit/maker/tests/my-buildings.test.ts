// "My buildings" in the browser's storage: saved and read back, a damaged
// entry left out, a full or switched-off storage answered with false.

import { describe, expect, it } from "vitest";
import { PRESETS } from "../src/model/designs.js";
import { loadMyBuildings, MAX_MY_BUILDINGS, MY_BUILDINGS_KEY, saveMyBuildings, withDesign } from "../src/model/my-buildings.js";

function memory(): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, v),
    removeItem: (k) => void items.delete(k),
  };
}

describe("My buildings", () => {
  it("saves designs and reads them back in order", () => {
    const store = memory();
    const list = [{ ...PRESETS.stepped, name: "Steps" }, { ...PRESETS.podium, name: "Podium" }];
    expect(saveMyBuildings(store, list)).toBe(true);
    expect(loadMyBuildings(store)).toEqual(list);
  });

  it("leaves out a damaged entry and reads nothing from text that is not a list", () => {
    const store = memory();
    store.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ ...PRESETS.cube, name: "Good" }, { name: "Bad", width: -1 }, 7]));
    expect(loadMyBuildings(store).map((d) => d.name)).toEqual(["Good"]);
    store.setItem(MY_BUILDINGS_KEY, "not json");
    expect(loadMyBuildings(store)).toEqual([]);
    store.setItem(MY_BUILDINGS_KEY, "{}");
    expect(loadMyBuildings(store)).toEqual([]);
    expect(loadMyBuildings(memory())).toEqual([]);
  });

  it("answers false when the storage refuses, and reads nothing when it cannot be read", () => {
    const refusing = { getItem: () => { throw new Error("off"); }, setItem: () => { throw new Error("full"); }, removeItem: () => undefined };
    expect(saveMyBuildings(refusing, [PRESETS.cube])).toBe(false);
    expect(loadMyBuildings(refusing)).toEqual([]);
  });

  it("puts a design of the same name in place of the old one, and keeps at most the newest MAX_MY_BUILDINGS", () => {
    const a = { ...PRESETS.cube, name: "A" };
    const b = { ...PRESETS.cuboid, name: "B" };
    const a2 = { ...PRESETS.stepped, name: "A" };
    expect(withDesign(withDesign([a], b), a2)).toEqual([a2, b]);
    let list: typeof a[] = [];
    for (let i = 0; i < MAX_MY_BUILDINGS + 5; i++) list = withDesign(list, { ...PRESETS.cube, name: `D${i}` });
    expect(list).toHaveLength(MAX_MY_BUILDINGS);
    expect(list[0]!.name).toBe("D5");
  });
});

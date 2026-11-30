import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { loadCity } from "../src/load-city.js";
import { mapLoadError } from "../src/voice.js";

const mapPath = fileURLToPath(new URL("../maps/city.map.json", import.meta.url));
const cityText = readFileSync(mapPath, "utf8");

/** The engine's own first error message for `text`. */
function engineMessage(text: string): string {
  const result = new Engine().loadMap(text);
  if (!("errors" in result)) throw new Error("expected the engine to refuse this text");
  return result.errors[0]?.message ?? "";
}

describe("loadCity", () => {
  it("loads the real city map", () => {
    const engine = new Engine();
    expect(loadCity(engine, cityText)).toEqual({ ok: true });
    expect(engine.getMap()).toBeDefined();
    expect(engine.getMapVersion()).toBe(1);
  });

  it("gives a plain message for text that is not JSON and keeps no map", () => {
    const engine = new Engine();
    const result = loadCity(engine, "{ not json");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toBe(mapLoadError(engineMessage("{ not json")));
    expect(engine.getMap()).toBeUndefined();
  });

  it("gives a plain message for a wrong formatVersion and keeps no map", () => {
    const engine = new Engine();
    const broken = JSON.stringify({ ...JSON.parse(cityText), formatVersion: 999 });
    const result = loadCity(engine, broken);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(engineMessage(broken).length).toBeGreaterThan(0);
      expect(result.message).toBe(mapLoadError(engineMessage(broken)));
      expect(result.message).toContain("Reload the page");
    }
    expect(engine.getMap()).toBeUndefined();
    expect(engine.getMapVersion()).toBe(0);
  });

  it("keeps the first map when a second load fails", () => {
    const engine = new Engine();
    loadCity(engine, cityText);
    const before = engine.getMap();
    const result = loadCity(engine, "oops");
    expect(result.ok).toBe(false);
    expect(engine.getMapVersion()).toBe(1);
    expect(engine.getMap()).toEqual(before);
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { Game } from "../src/game.js";
import { mapLoadError } from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

describe("Game start with the real map", () => {
  it("loads and exposes the Rooms in file order", () => {
    const game = new Game({ mapText: clinicText });
    const result = game.start();
    expect(result.ok).toBe(true);
    const fileRooms = (JSON.parse(clinicText) as { places: { id: string }[] }).places.map((p) => p.id);
    expect(game.getRooms().map((r) => r.id)).toEqual(fileRooms);
    expect(game.getRooms().length).toBeGreaterThanOrEqual(16);
    expect(game.getEngine()).toBeDefined();
  });

  it("builds the default engine with the units label, not a metre claim", () => {
    const game = new Game({ mapText: clinicText });
    game.start();
    const engine = game.getEngine()!;
    const entrance = game.getRooms().find((r) => r.id === "entrance")!;
    engine.feedPosition({ x: entrance.x, y: entrance.y, headingDegrees: 0 }, 0);
    const other = game.getRooms().find((r) => r.id !== "entrance")!;
    engine.setDestination({ placeId: other.id });
    const sentence = engine.getGuidanceSentence();
    expect(sentence).toContain(" units");
    expect(sentence).not.toMatch(/\d m\b/);
  });

  it("uses a given engine", () => {
    const engine = new Engine();
    const game = new Game({ engine, mapText: clinicText });
    game.start();
    expect(game.getEngine()).toBe(engine);
  });
});

describe("Game start with a broken map", () => {
  const withVersion = JSON.stringify({
    ...(JSON.parse(clinicText) as Record<string, unknown>),
    formatVersion: 999,
  });
  const cases: [string, string][] = [
    ["bad JSON", "{ not json"],
    ["empty text", ""],
    ["wrong version", withVersion],
  ];

  for (const [name, text] of cases) {
    it(`reports a plain message and builds nothing for ${name}`, () => {
      const game = new Game({ mapText: text });
      const result = game.start();
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.message.length).toBeGreaterThan(0);
      expect(result.message.startsWith(mapLoadError("").split(".")[0]!)).toBe(true);
      expect(result.message).not.toMatch(/undefined|\[object/);
      expect(game.getRooms()).toEqual([]);
      expect(game.getEngine()).toBeUndefined();
    });
  }
});

import { describe, expect, it } from "vitest";
import { contrastRatio, STYLE_COLOR_KEYS, STYLE_LINE_KEYS } from "@kit/index.js";
import { linePairs, palette, textPairs } from "../src/palette.js";

const COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

describe("palette", () => {
  it("writes every colour as #rgb, #rrggbb or #rrggbbaa", () => {
    const all = [...Object.entries(palette.colors), ...Object.entries(palette.page)];
    expect(all.length).toBeGreaterThan(0);
    for (const [key, value] of all) {
      expect(value, key).toMatch(COLOR_PATTERN);
    }
  });

  it("uses only kit style keys for map colours and line styles", () => {
    for (const key of Object.keys(palette.colors)) {
      expect(STYLE_COLOR_KEYS, key).toContain(key);
    }
    for (const key of Object.keys(palette.lineStyles)) {
      expect(STYLE_LINE_KEYS, key).toContain(key);
    }
  });

  it("sets the corridor colour and line style", () => {
    expect(palette.colors["road.corridor"]).toBeDefined();
    expect(palette.lineStyles["road.corridor"]).toBeDefined();
  });

  it("keeps a contrast of at least 4.5 to 1 for every text pair", () => {
    expect(textPairs.length).toBeGreaterThan(0);
    for (const pair of textPairs) {
      expect(contrastRatio(pair.text, pair.background), `${pair.text} on ${pair.background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps a contrast of at least 3 to 1 for every line pair", () => {
    expect(linePairs.length).toBeGreaterThan(0);
    for (const pair of linePairs) {
      expect(contrastRatio(pair.line, pair.background), `${pair.line} on ${pair.background}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("draws the route line more than 1.5 times as wide as a corridor", () => {
    expect(palette.lineStyles.routeLine!.width).toBeGreaterThan(palette.lineStyles["road.corridor"]!.width * 1.5);
  });

  it("draws a blocked road with a non-empty dash", () => {
    expect(palette.lineStyles.blockedRoad!.dash?.length ?? 0).toBeGreaterThan(0);
  });
});

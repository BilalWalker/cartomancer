import { describe, expect, it } from "vitest";
import { STYLE_COLOR_KEYS, STYLE_LINE_KEYS } from "@kit/index.js";
import { hudPairs, palette } from "../src/palette.js";

const COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  let digits = hex.slice(1);
  if (digits.length === 3) digits = digits.split("").map((c) => c + c).join("");
  const r = parseInt(digits.slice(0, 2), 16);
  const g = parseInt(digits.slice(2, 4), 16);
  const b = parseInt(digits.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe("palette", () => {
  it("writes every colour as #rgb, #rrggbb or #rrggbbaa", () => {
    const all = [...Object.entries(palette.colors), ...Object.entries(palette.hud)];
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

  it("sets every kit colour key and line style key", () => {
    expect(Object.keys(palette.colors).sort()).toEqual([...STYLE_COLOR_KEYS].sort());
    expect(Object.keys(palette.lineStyles).sort()).toEqual([...STYLE_LINE_KEYS].sort());
  });

  it("keeps a contrast of at least 4.5 to 1 for every HUD text on its background", () => {
    expect(hudPairs.length).toBeGreaterThan(0);
    for (const pair of hudPairs) {
      const text = palette.hud[pair.text];
      const background = palette.hud[pair.background];
      expect(text, pair.text).toBeDefined();
      expect(background, pair.background).toBeDefined();
      expect(contrast(text!, background!), `${pair.text} on ${pair.background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps a contrast of at least 4.5 to 1 for map label text on its background", () => {
    expect(
      contrast(palette.colors.placeLabelText!, palette.colors.placeLabelBackground!),
    ).toBeGreaterThanOrEqual(4.5);
  });
});

import { describe, expect, it } from "vitest";
import { contrastRatio } from "@kit/index.js";
import { headerBand, linePairs, palette, textPairs } from "../src/core/palette.js";

const HEX = /^#[0-9a-f]{6}$/i;

function allColors(): string[] {
  return [...Object.values(palette.band), ...Object.values(palette.page)];
}

function luminance(hex: string): number {
  const channel = (offset: number): number => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

describe("site palette", () => {
  it("holds only valid hex colours", () => {
    for (const color of allColors()) expect(color, color).toMatch(HEX);
  });

  it("keeps every text pair at 4.5 to 1 or more", () => {
    expect(textPairs.length).toBeGreaterThan(0);
    for (const pair of textPairs) {
      expect(contrastRatio(pair.text, pair.background), `${pair.text} on ${pair.background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps every line pair at 3 to 1 or more", () => {
    expect(linePairs.length).toBeGreaterThan(0);
    for (const pair of linePairs) {
      expect(contrastRatio(pair.line, pair.background), `${pair.line} on ${pair.background}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("has a header band with relative luminance of 0.1 or less", () => {
    expect(luminance(headerBand)).toBeLessThanOrEqual(0.1);
  });

  it("uses every band text colour in a checked pair", () => {
    expect(textPairs.some((p) => p.text === palette.band.text && p.background === headerBand)).toBe(true);
  });
});

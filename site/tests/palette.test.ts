import { describe, expect, it } from "vitest";
import { contrastRatio } from "@kit/index.js";
import {
  blend,
  HERO_BAND_MIN_OPACITY,
  heroBandTextColors,
  heroBandWorstCase,
  headerBand,
  linePairs,
  palette,
  textPairs,
} from "../src/core/palette.js";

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

/** The hue of a colour, in degrees. */
function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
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

  it("keeps every text colour on the Hero_Band at 4.5 to 1 against the band at its lowest opacity over the lightest ground", () => {
    expect(heroBandTextColors.length).toBeGreaterThan(0);
    expect(HERO_BAND_MIN_OPACITY).toBeGreaterThan(0);
    expect(HERO_BAND_MIN_OPACITY).toBeLessThanOrEqual(1);
    const worst = blend(palette.band.heroBand, HERO_BAND_MIN_OPACITY, palette.band.lightestGround);
    expect(worst).toBe(heroBandWorstCase);
    for (const text of heroBandTextColors) {
      expect(contrastRatio(text, worst), `${text} on ${worst}`).toBeGreaterThanOrEqual(4.5);
    }
    // A lower opacity would let the ground through and must fail the check.
    const weaker = blend(palette.band.heroBand, 0.3, palette.band.lightestGround);
    expect(contrastRatio(palette.band.text, weaker)).toBeLessThan(4.5);
  });

  it("blends at the two ends of opacity", () => {
    expect(blend("#102030", 1, "#ffffff")).toBe("#102030");
    expect(blend("#102030", 0, "#ffffff")).toBe("#ffffff");
  });

  // Day dispatch (task 17.1): the page is light and the band stays dark (criterion 13.6), so the
  // accent has two values of one hue: a green on the light page, a lighter green on the dark
  // band. Before, one value served both, and the accent was also text on the band colour (the
  // header and the footer had it; they are now in the page colours).
  it("has one accent, for the solid button and for the marks of the page, checked as text on every ground it lies on", () => {
    expect(palette.page.button).toBe(palette.page.accent);
    expect(palette.page.thread).toBe(palette.page.accent);
    expect(palette.band.thread).toBe(palette.band.button);
    for (const background of [palette.page.background, palette.page.panel, palette.page.raised]) {
      expect(textPairs.some((p) => p.text === palette.page.accent && p.background === background), background).toBe(true);
    }
    expect(Math.abs(hue(palette.page.accent) - hue(palette.band.button))).toBeLessThanOrEqual(10);
    expect(contrastRatio(palette.band.button, palette.band.background)).toBeGreaterThanOrEqual(4.5);
  });

  // Day dispatch (task 17.1): the owner asked for the black background to go. This test kept the
  // page dark; it now keeps the page light and the one dark surface, the band, dark.
  it("keeps the page light and the band dark: page and panels at a luminance of 0.85 or more, the band at 0.05 or less", () => {
    for (const color of [palette.page.background, palette.page.panel, palette.page.raised]) {
      expect(luminance(color), color).toBeGreaterThanOrEqual(0.85);
    }
    for (const color of [palette.band.background, palette.band.heroBand, palette.band.strip]) {
      expect(luminance(color), color).toBeLessThanOrEqual(0.05);
    }
  });

  it("uses every band text colour in a checked pair", () => {
    expect(textPairs.some((p) => p.text === palette.band.text && p.background === headerBand)).toBe(true);
  });
});

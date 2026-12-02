import { describe, expect, it } from "vitest";
import { palette as cityRun } from "../../apps/city-run/src/palette.js";
import { palette as roomFinder } from "../../apps/room-finder/src/palette.js";
import { palette } from "../src/core/palette.js";

const MAX_HUE_DISTANCE = 20;
const NEUTRAL_SATURATION = 0.1;

interface Hsl {
  hue: number;
  saturation: number;
}

function toHsl(hex: string): Hsl {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { hue: 0, saturation: 0 };
  const saturation = d / (1 - Math.abs(2 * l - 1));
  let hue: number;
  if (max === r) hue = ((g - b) / d) % 6;
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  return { hue: (hue * 60 + 360) % 360, saturation };
}

function distance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

function hues(colors: readonly string[]): number[] {
  return colors
    .filter((c) => /^#[0-9a-f]{6}$/i.test(c))
    .map(toHsl)
    .filter((c) => c.saturation >= NEUTRAL_SATURATION)
    .map((c) => c.hue);
}

describe("site palette hues", () => {
  const appHues = hues([
    ...Object.values(cityRun.colors),
    ...Object.values(cityRun.hud),
    ...Object.values(roomFinder.colors),
    ...Object.values(roomFinder.page),
  ]);

  it("finds application hues to compare with", () => {
    expect(appHues.length).toBeGreaterThan(0);
  });

  it("keeps every non-neutral colour within 20 degrees of an application hue", () => {
    const entries = [
      ...Object.entries(palette.band).map(([k, v]) => [`band.${k}`, v] as const),
      ...Object.entries(palette.page).map(([k, v]) => [`page.${k}`, v] as const),
    ];
    for (const [name, color] of entries) {
      const hsl = toHsl(color);
      if (hsl.saturation < NEUTRAL_SATURATION) continue;
      const nearest = Math.min(...appHues.map((h) => distance(h, hsl.hue)));
      expect(nearest, `${name} ${color} (hue ${Math.round(hsl.hue)})`).toBeLessThanOrEqual(MAX_HUE_DISTANCE);
    }
  });
});

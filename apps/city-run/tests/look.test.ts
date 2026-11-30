import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STYLE_COLOR_KEYS, STYLE_LINE_KEYS } from "@kit/index.js";
import { hudPairs, palette } from "../src/palette.js";
import { TILT_ANGLE_DEGREES } from "../src/views.js";
import { contrast } from "./helpers/contrast.js";

describe("look of the town and the page", () => {
  it("keeps every HUD text pair at 4.5 to 1 or more", () => {
    for (const pair of hudPairs) {
      const ratio = contrast(palette.hud[pair.text]!, palette.hud[pair.background]!);
      expect(ratio, `${pair.text} on ${pair.background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the focus ring at 3 to 1 or more on the page and on the panel", () => {
    const ring = palette.hud.focusRing!;
    expect(contrast(ring, palette.hud.page!), "page").toBeGreaterThanOrEqual(3);
    expect(contrast(ring, palette.hud.panel!), "panel").toBeGreaterThanOrEqual(3);
  });

  it("overrides the kit's inline focus colour on the full map with the palette ring", () => {
    const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
    expect(css).toMatch(/#full-map:focus[^{]*\{[^}]*outline-color:\s*var\(--hud-focus-ring\)\s*!important/);
  });

  it("contains exactly the kit style keys", () => {
    expect(Object.keys(palette.colors).sort()).toEqual([...STYLE_COLOR_KEYS].sort());
    expect(Object.keys(palette.lineStyles).sort()).toEqual([...STYLE_LINE_KEYS].sort());
  });

  it("uses a tilt angle inside the kit's range of 20 to 70 degrees", () => {
    expect(TILT_ANGLE_DEGREES).toBeGreaterThanOrEqual(20);
    expect(TILT_ANGLE_DEGREES).toBeLessThanOrEqual(70);
  });
});

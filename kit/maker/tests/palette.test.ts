import { describe, expect, it } from "vitest";
import { contrastRatio } from "@kit/index.js";
import { linePairs, palette, textPairs } from "../src/palette.js";
import { applyTheme, cssVariableName, themeVariables } from "../src/theme.js";

describe("palette", () => {
  it("holds only valid six-digit hex colours", () => {
    for (const [key, value] of Object.entries(palette)) {
      expect(value, key).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("gives every text pair at least 4.5 to 1", () => {
    expect(textPairs.length).toBeGreaterThan(0);
    for (const pair of textPairs) {
      expect(contrastRatio(pair.foreground, pair.background), pair.name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives every outline and mark pair at least 3 to 1", () => {
    expect(linePairs.length).toBeGreaterThan(0);
    for (const pair of linePairs) {
      expect(contrastRatio(pair.foreground, pair.background), pair.name).toBeGreaterThanOrEqual(3);
    }
  });

  it("uses only colours that the palette holds in its pairs", () => {
    const values = new Set<string>(Object.values(palette));
    for (const pair of [...textPairs, ...linePairs]) {
      expect(values.has(pair.foreground), pair.name).toBe(true);
      expect(values.has(pair.background), pair.name).toBe(true);
    }
  });
});

describe("theme", () => {
  it("names custom properties from the palette keys", () => {
    expect(cssVariableName("canvasGround")).toBe("--maker-canvas-ground");
    expect(cssVariableName("ink")).toBe("--maker-ink");
  });

  it("writes every palette colour as a custom property", () => {
    const written: Record<string, string> = {};
    applyTheme({ style: { setProperty: (name, value) => void (written[name] = value) } });
    expect(Object.keys(written)).toHaveLength(Object.keys(palette).length);
    expect(written).toEqual(themeVariables());
    expect(written["--maker-accent"]).toBe(palette.accent);
  });
});

import { describe, expect, it } from "vitest";
import { installHeroProbe } from "../src/dom/test-probe.js";
import type { HeroTestProbe } from "../src/dom/test-probe.js";

const fake = (): HeroTestProbe => ({
  getState: () => {
    throw new Error("not called");
  },
  getPlaces: () => [],
  setDestination: () => false,
});

describe("hero test probe install", () => {
  it("sets nothing without the test parameter", () => {
    for (const search of ["", "?x=1", "?testing=1"]) {
      const target: { __test?: unknown } = {};
      expect(installHeroProbe(target, search, fake)).toBe(false);
      expect(target.__test).toBeUndefined();
    }
  });

  it("sets the probe with the test parameter", () => {
    for (const search of ["?test", "?a=1&test", "?test=1"]) {
      const target: { __test?: unknown } = {};
      expect(installHeroProbe(target, search, fake)).toBe(true);
      expect(target.__test).toBeDefined();
    }
  });
});

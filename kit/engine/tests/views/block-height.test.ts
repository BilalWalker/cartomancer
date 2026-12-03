import { describe, expect, it } from "vitest";
import type { PropData } from "../../src/types.js";
import {
  DEFAULT_BLOCK_HEIGHTS,
  RAISED_KINDS,
  blockHeightOf,
  blockHeightValue,
  blockTopOf,
  largestBlockHeight,
  validateHeightFactor,
} from "../../src/views/block-height.js";

function prop(kind: string, extra: Partial<PropData> = {}): PropData {
  return {
    id: `p-${kind}`,
    kind,
    x: 0,
    y: 0,
    width: 10,
    height: 99,
    rotationDegrees: 0,
    ...extra,
  };
}

describe("block height", () => {
  it("lists the raised kinds and their defaults", () => {
    expect([...RAISED_KINDS]).toEqual(["building", "house", "tower", "wall-block"]);
    expect(DEFAULT_BLOCK_HEIGHTS).toEqual({ building: 12, house: 6, tower: 24, "wall-block": 3 });
  });

  it("uses the default per raised kind and 0 for other kinds", () => {
    expect(blockHeightValue(prop("building"))).toBe(12);
    expect(blockHeightValue(prop("house"))).toBe(6);
    expect(blockHeightValue(prop("tower"))).toBe(24);
    expect(blockHeightValue(prop("wall-block"))).toBe(3);
    expect(blockHeightValue(prop("tree"))).toBe(0);
  });

  it("prefers blockHeight over the default", () => {
    expect(blockHeightValue(prop("building", { blockHeight: 40 }))).toBe(40);
    expect(blockHeightValue(prop("building", { blockHeight: 0 }))).toBe(0);
  });

  it("keeps blockHeight on a non-raised kind", () => {
    expect(blockHeightValue(prop("tree", { blockHeight: 7 }))).toBe(7);
  });

  it("multiplies by the kind's factor and never uses the footprint height", () => {
    expect(blockHeightOf(prop("building"), {})).toBe(12);
    expect(blockHeightOf(prop("building"), { building: 2 })).toBe(24);
    expect(blockHeightOf(prop("building"), { house: 5 })).toBe(12);
    expect(blockHeightOf(prop("tree"), { tree: 3 })).toBe(0);
  });

  it("returns a Notice naming the prop for a negative or non-finite height", () => {
    for (const bad of [-1, Number.NaN, Infinity, -Infinity]) {
      const result = blockHeightOf(prop("building", { blockHeight: bad }), {});
      expect(typeof result).toBe("object");
      expect((result as { message: string }).message).toContain("p-building");
    }
  });

  it("takes the margin from the largest drawn height", () => {
    const props = [
      prop("house"),
      prop("tower", { id: "t" }),
      prop("building", { id: "b", blockHeight: -5 }),
    ];
    expect(largestBlockHeight(props, {})).toBe(24);
    expect(largestBlockHeight(props, { tower: 0.5 })).toBe(12);
    expect(largestBlockHeight([], {})).toBe(0);
  });

  it("reaches to the top of the tiers and the spire, so a tall spire stays in the fit", () => {
    const spired = prop("tower", {
      width: 20,
      height: 20,
      blockHeight: 200,
      shape: { tiers: [{ inset: 3, height: 14 }], roof: "spire", spireHeight: 200 },
    });
    expect(blockTopOf(spired, 200)).toBe(414);
    expect(largestBlockHeight([spired, prop("tower", { id: "t" })], {})).toBe(414);
  });

  it("gives a spire without a height the shorter side of the top part", () => {
    const spired = prop("tower", {
      width: 20,
      height: 30,
      shape: { tiers: [{ inset: 4, height: 10 }], roof: "spire" },
    });
    // The tier moves in by 4 on each side: the top part's shorter side is 12.
    expect(blockTopOf(spired, 24)).toBe(24 + 10 + 12);
  });

  it("stops the tiers where the mesh stops them", () => {
    const shaped = prop("tower", {
      width: 10,
      height: 10,
      shape: {
        tiers: [
          { inset: 2, height: 5 },
          { inset: 0, height: 0 },
          { inset: 1, height: 50 },
        ],
      },
    });
    expect(blockTopOf(shaped, 24)).toBe(29);
    const tooNarrow = prop("tower", { width: 10, height: 10, shape: { tiers: [{ inset: 5, height: 50 }] } });
    expect(blockTopOf(tooNarrow, 24)).toBe(24);
  });

  it("adds the rise of a gabled roof to a plain house and a pitched shape", () => {
    expect(blockTopOf(prop("house", { width: 10, height: 8 }), 6)).toBeCloseTo(6 + 8 * 0.38);
    expect(blockTopOf(prop("house", { width: 100, height: 100 }), 6)).toBe(11);
    const pitched = prop("building", { width: 10, height: 10, shape: { roof: "pitched" } });
    expect(blockTopOf(pitched, 12)).toBeCloseTo(12 + 10 * 0.38);
    expect(blockTopOf(prop("building", { width: 10, height: 10 }), 12)).toBe(12);
  });

  it("gives a block without a base no top, whatever its roof", () => {
    const spired = prop("tower", { shape: { roof: "spire", spireHeight: 40 } });
    expect(blockTopOf(spired, 0)).toBe(0);
    expect(largestBlockHeight([prop("tower", { blockHeight: -1, shape: { roof: "spire" } })], {})).toBe(0);
  });

  it("checks the factor at its boundaries", () => {
    expect(validateHeightFactor("building", 0)).toBeUndefined();
    expect(validateHeightFactor("building", 100)).toBeUndefined();
    expect(validateHeightFactor("building", -0.001)).toBeDefined();
    expect(validateHeightFactor("building", 100.001)).toBeDefined();
    expect(validateHeightFactor("building", Number.NaN)).toBeDefined();
    expect(validateHeightFactor("building", Infinity)).toBeDefined();
    expect(validateHeightFactor("building", -Infinity)).toBeDefined();
    expect(validateHeightFactor("building", 200)?.message).toContain("height factor for building");
  });
});

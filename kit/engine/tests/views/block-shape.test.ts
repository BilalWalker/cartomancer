// Shaped buildings in the graphics card's mesh: tiers standing one on
// another, moved in from the part below, and a flat, pitched or spire roof.

import { describe, expect, it } from "vitest";

import type { PropData } from "../../src/index.js";
import { resolveBlockDetail } from "../../src/views/block-drawing.js";
import { buildBlockMesh, shapedHeight } from "../../src/views/block-mesh.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";

const base: PropData = { id: "t", kind: "tower", x: 0, y: 0, width: 40, height: 30, rotationDegrees: 0 };

function points(mesh: ReturnType<typeof buildBlockMesh>): { x: number; y: number; h: number }[] {
  return Array.from({ length: mesh.vertexCount }, (_, v) => ({ x: mesh.positions[v * 3]!, y: mesh.positions[v * 3 + 1]!, h: mesh.positions[v * 3 + 2]! }));
}

const mesh = (prop: PropData, height: number, detail = resolveBlockDetail(undefined)) => buildBlockMesh([{ prop, height }], DEFAULT_STYLE, detail);

describe("a shaped building", () => {
  it("stacks its tiers on the base, each moved in by its inset from the part below", () => {
    const prop: PropData = { ...base, shape: { tiers: [{ inset: 5, height: 20 }, { inset: 3, height: 10 }] } };
    const all = points(mesh(prop, 30));
    expect(Math.max(...all.map((p) => p.h))).toBeCloseTo(60, 5);
    // At each part's top the widest point is the footprint moved in by the insets so far.
    const reach = (h: number): number => Math.max(...all.filter((p) => Math.abs(p.h - h) < 1e-4).map((p) => Math.abs(p.x)));
    expect(reach(30)).toBeCloseTo(20, 4);
    expect(reach(50)).toBeCloseTo(15, 4);
    expect(reach(60)).toBeCloseTo(12, 4);
  });

  it("stops the stack at a tier whose inset would leave no footprint", () => {
    const prop: PropData = { ...base, shape: { tiers: [{ inset: 20, height: 10 }, { inset: 1, height: 10 }] } };
    expect(Math.max(...points(mesh(prop, 30)).map((p) => p.h))).toBeCloseTo(30, 5);
  });

  it("ends in a spire over the middle of its top part, as high as asked or as its top part's shorter side", () => {
    const asked = points(mesh({ ...base, shape: { tiers: [{ inset: 5, height: 10 }], roof: "spire", spireHeight: 25 } }, 30));
    const apex = asked.reduce((a, b) => (b.h > a.h ? b : a));
    expect(apex.h).toBeCloseTo(65, 5);
    expect(Math.hypot(apex.x, apex.y)).toBeLessThan(1e-4);
    const plain = points(mesh({ ...base, shape: { roof: "spire" } }, 30));
    expect(Math.max(...plain.map((p) => p.h))).toBeCloseTo(60, 5);
  });

  it("ends in a gabled roof when pitched, with its ridge above the top", () => {
    const pitched = points(mesh({ ...base, kind: "building", shape: { roof: "pitched" } }, 12));
    const top = Math.max(...pitched.map((p) => p.h));
    expect(top).toBeGreaterThan(12);
    expect(top).toBeLessThanOrEqual(12 + 5 + 1e-4);
  });

  it("gets panes on every part and a rim on every flat roof with facades", () => {
    const prop: PropData = { ...base, shape: { tiers: [{ inset: 5, height: 12 }] } };
    const plain = mesh(prop, 12).vertexCount;
    const dressed = mesh(prop, 12, resolveBlockDetail({ facades: true }));
    expect(dressed.vertexCount).toBeGreaterThan(plain * 3);
    // Panes on the tier: some vertices between its floor and its top that are not on its walls' corners.
    expect(points(dressed).some((p) => p.h > 13 && p.h < 23)).toBe(true);
  });

  it("casts a shadow as long as its whole height, and a spire half its own", () => {
    expect(shapedHeight(undefined, 30)).toBe(30);
    expect(shapedHeight({ tiers: [{ inset: 2, height: 10 }, { inset: 1, height: 5 }] }, 30)).toBe(45);
    expect(shapedHeight({ roof: "spire", spireHeight: 20 }, 30)).toBe(40);
    const shaped = mesh({ ...base, shape: { tiers: [{ inset: 2, height: 30 }] } }, 30, resolveBlockDetail({ shadow: true }));
    const plain = mesh(base, 30, resolveBlockDetail({ shadow: true }));
    const far = (m: ReturnType<typeof buildBlockMesh>): number => {
      let most = 0;
      for (let v = 0; v < m.shadowVertexCount; v++) most = Math.max(most, m.shadowPositions[v * 3]! + m.shadowPositions[v * 3 + 1]!);
      return most;
    };
    expect(far(shaped)).toBeGreaterThan(far(plain));
  });

  it("draws a block with an empty shape as a block with flat roof", () => {
    const shaped = points(mesh({ ...base, shape: {} }, 30));
    expect(Math.max(...shaped.map((p) => p.h))).toBeCloseTo(30, 5);
  });
});

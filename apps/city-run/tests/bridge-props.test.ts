import { describe, expect, it } from "vitest";

import { buildPlan } from "../src/maps/build-plan.js";
import { twinPlan } from "../src/maps/twin-plan.js";

describe("bridges in the tilted views", () => {
  const built = buildPlan(twinPlan);
  const props = built.layout.props;
  const lengthOf = (span: { x: number; y: number }[]): number =>
    span.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - span[i]!.x, p.y - span[i]!.y), 0);

  it("raises each deck on a ramp from both shores: 14 units on the long bridge, 9 on a short one", () => {
    expect(built.seaBridges).toHaveLength(3);
    const nodes = new Map(built.layout.nodes.map((n) => [`${n.x},${n.y}`, n]));
    for (const bridge of built.seaBridges) {
      const long = lengthOf(bridge.span) >= 200;
      expect(bridge.height).toBe(long ? 14 : 9);
      const heights = bridge.span.map((p) => nodes.get(`${p.x},${p.y}`)?.elevation ?? 0);
      expect(heights[0]).toBe(0);
      expect(heights[heights.length - 1]).toBe(0);
      expect(Math.max(...heights)).toBeGreaterThan(bridge.height * 0.8);
      // Up, then down: never a dip in the climb or a bump in the fall.
      const peak = heights.indexOf(Math.max(...heights));
      for (let i = 1; i <= peak; i += 1) expect(heights[i]!).toBeGreaterThanOrEqual(heights[i - 1]!);
      for (let i = heights.length - 1; i > heights.lastIndexOf(Math.max(...heights)); i -= 1) expect(heights[i - 1]!).toBeGreaterThanOrEqual(heights[i]!);
      // No step from one node to the next is steeper than one in three.
      for (let i = 1; i < heights.length; i += 1) {
        const run = Math.hypot(bridge.span[i]!.x - bridge.span[i - 1]!.x, bridge.span[i]!.y - bridge.span[i - 1]!.y);
        expect(Math.abs(heights[i]! - heights[i - 1]!)).toBeLessThanOrEqual(run / 3 + 0.11);
      }
    }
  });

  it("stands each deck on pairs of piers no taller than the deck", () => {
    for (const bridge of built.seaBridges) {
      const piers = props.filter((p) => p.id.startsWith(`bridge-pier-${bridge.id}-`));
      expect(piers.length).toBeGreaterThanOrEqual(2);
      expect(piers.filter((p) => p.id.endsWith("-a")).length).toBe(piers.filter((p) => p.id.endsWith("-b")).length);
      for (const pier of piers) {
        expect(pier.blockHeight).toBeGreaterThanOrEqual(3);
        expect(pier.blockHeight).toBeLessThanOrEqual(bridge.height);
      }
    }
    expect(props.some((p) => p.id.startsWith("bridge-rail-"))).toBe(false);
  });

  it("puts two pairs of towers above the long deck and one pair above a short one", () => {
    for (const bridge of built.seaBridges) {
      const towers = props.filter((p) => p.id.startsWith(`bridge-tower-${bridge.id}-`));
      const long = lengthOf(bridge.span) >= 200;
      expect(towers).toHaveLength(long ? 4 : 2);
      for (const tower of towers) expect(tower.blockHeight).toBeGreaterThan(bridge.height + 5);
    }
  });
});

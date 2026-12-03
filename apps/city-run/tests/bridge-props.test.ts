import { describe, expect, it } from "vitest";

import { buildPlan } from "../src/maps/build-plan.js";
import { twinPlan } from "../src/maps/twin-plan.js";

describe("bridges in the tilted views", () => {
  const built = buildPlan(twinPlan);
  const props = built.layout.props;

  it("gives every sea bridge a rail of low blocks along both sides", () => {
    expect(built.seaBridges).toHaveLength(3);
    for (const bridge of built.seaBridges) {
      const rails = props.filter((p) => p.id.startsWith(`bridge-rail-${bridge.id}-`));
      expect(rails.length).toBeGreaterThanOrEqual(2 * (bridge.span.length - 2));
      expect(rails.filter((p) => p.id.endsWith("-a")).length).toBe(rails.filter((p) => p.id.endsWith("-b")).length);
      for (const rail of rails) {
        expect(rail.blockHeight).toBeLessThan(4);
        expect(rail.height).toBeLessThan(2);
      }
    }
  });

  it("puts two pairs of tall towers on the long bridge and one lower pair on a short one", () => {
    const lengths = built.seaBridges.map((b) => ({
      id: b.id,
      length: b.span.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - b.span[i]!.x, p.y - b.span[i]!.y), 0),
    }));
    for (const { id, length } of lengths) {
      const towers = props.filter((p) => p.id.startsWith(`bridge-tower-${id}-`));
      if (length >= 200) {
        expect(towers).toHaveLength(4);
        expect(towers.every((t) => t.blockHeight === 38)).toBe(true);
      } else {
        expect(towers).toHaveLength(2);
        expect(towers.every((t) => t.blockHeight === 16)).toBe(true);
      }
    }
    expect(lengths.some((l) => l.length >= 200)).toBe(true);
    expect(lengths.some((l) => l.length < 200)).toBe(true);
  });
});

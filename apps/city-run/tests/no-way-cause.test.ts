import { describe, expect, it } from "vitest";
import type { BlockedAreaData, NoWayReason } from "@kit/index.js";

import { classifyNoWayCause, roadSegments } from "../src/no-way-cause.js";
import { noWay } from "../src/voice.js";

// Requirements 14.1-14.6: the lake is named only when the lake alone blocks the way.

const nodes = [
  { id: "a", x: 0, y: 0 },
  { id: "b", x: 100, y: 0 },
  { id: "c", x: 0, y: 100 },
  { id: "d", x: 100, y: 100 },
  { id: "e", x: 0, y: 200 },
  { id: "f", x: 100, y: 200 },
];
const roads = roadSegments(nodes, [
  { id: "r-lake", fromNodeId: "a", toNodeId: "b" },
  { id: "r-ridge", fromNodeId: "c", toNodeId: "d" },
  { id: "r-wall", fromNodeId: "e", toNodeId: "f" },
]);

function box(id: string, kind: BlockedAreaData["kind"], y: number, x0 = 40, x1 = 60): BlockedAreaData {
  return {
    id,
    kind,
    polygon: [
      { x: x0, y: y - 10 },
      { x: x1, y: y - 10 },
      { x: x1, y: y + 10 },
      { x: x0, y: y + 10 },
    ],
  };
}

const lake = box("lake", "water", 0);
const ridge = box("ridge", "mountain", 100);
const wall = box("wall", "wall", 200);
const ridgeOnLakeRoad = box("ridge2", "mountain", 0, 70, 90);

const left = (...ids: string[]) => ids.map((roadId) => ({ roadId }));
const LAKE_LINE = "The lake disagrees.";

describe("classifyNoWayCause by reason", () => {
  const others: NoWayReason[] = ["no-usable-road", "separate-parts", "one-way-blocks-the-way", "missing-place"];
  for (const reason of others) {
    it(`${reason} is never the lake, even with a lake road left out`, () => {
      expect(classifyNoWayCause(reason, left("r-lake"), [lake], roads)).toBe("other");
      expect(noWay(classifyNoWayCause(reason, left("r-lake"), [lake], roads), "m")).not.toContain(LAKE_LINE);
    });
  }

  it("blocked-roads-cut-the-way with a lake road left out is the lake", () => {
    const cause = classifyNoWayCause("blocked-roads-cut-the-way", left("r-lake"), [lake], roads);
    expect(cause).toBe("lake");
    expect(noWay(cause, "m")).toContain(LAKE_LINE);
  });

  it("blocked-roads-cut-the-way with no road left out is not the lake", () => {
    expect(classifyNoWayCause("blocked-roads-cut-the-way", [], [lake], roads)).toBe("other");
  });
});

describe("classifyNoWayCause by what crosses the left-out roads", () => {
  const reason: NoWayReason = "blocked-roads-cut-the-way";

  it("a lake alone gives lake", () => {
    expect(classifyNoWayCause(reason, left("r-lake"), [lake, ridge, wall], roads)).toBe("lake");
  });

  it("a mountain gives other, with no lake line", () => {
    const cause = classifyNoWayCause(reason, left("r-ridge"), [lake, ridge, wall], roads);
    expect(cause).toBe("other");
    expect(noWay(cause, "m")).not.toContain(LAKE_LINE);
  });

  it("a wall gives other, with no lake line", () => {
    const cause = classifyNoWayCause(reason, left("r-wall"), [lake, ridge, wall], roads);
    expect(cause).toBe("other");
    expect(noWay(cause, "m")).not.toContain(LAKE_LINE);
  });

  it("a lake road and a mountain road together give other", () => {
    const cause = classifyNoWayCause(reason, left("r-lake", "r-ridge"), [lake, ridge], roads);
    expect(cause).toBe("other");
    expect(noWay(cause, "m")).not.toContain(LAKE_LINE);
  });

  it("one road crossed by both a lake and a mountain gives other", () => {
    expect(classifyNoWayCause(reason, left("r-lake"), [lake, ridgeOnLakeRoad], roads)).toBe("other");
  });

  it("a left-out road that no area meets gives other", () => {
    expect(classifyNoWayCause(reason, left("r-ridge"), [lake], roads)).toBe("other");
  });

  it("an unknown road id gives other", () => {
    expect(classifyNoWayCause(reason, left("nope"), [lake], roads)).toBe("other");
  });
});

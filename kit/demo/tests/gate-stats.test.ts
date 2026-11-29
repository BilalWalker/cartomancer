import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  SLOW_FRAME_MS,
  StepFailure,
  arrowKeysToward,
  chooseDestination,
  countSlowIntervals,
  distanceToPolyline,
  perpendicularKey,
  pointAlong,
  polylineLength,
  worldToCss,
} from "../bench/gate-stats.js";

describe("slow frame counter", () => {
  it("counts only intervals above 50 ms", () => {
    expect(SLOW_FRAME_MS).toBe(50);
    expect(countSlowIntervals([16, 50, 50.01, 120, 0])).toBe(2);
    expect(countSlowIntervals([])).toBe(0);
  });

  it("counts against a given limit", () => {
    expect(countSlowIntervals([10, 20, 30], 15)).toBe(2);
  });

  it("matches a plain filter for any list", () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: 0, max: 500, noNaN: true })), (values) => {
        expect(countSlowIntervals(values)).toBe(values.filter((v) => v > 50).length);
      }),
    );
  });
});

describe("route geometry helpers", () => {
  const chain = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];

  it("measures a chain and finds a point along it", () => {
    expect(polylineLength(chain)).toBe(20);
    expect(pointAlong(chain, 5)).toEqual({ x: 5, y: 0 });
    expect(pointAlong(chain, 15)).toEqual({ x: 10, y: 5 });
    expect(pointAlong(chain, 99)).toEqual({ x: 10, y: 10 });
    expect(pointAlong([], 3)).toBeUndefined();
  });

  it("gives the distance to the nearest point of a chain", () => {
    expect(distanceToPolyline({ x: 5, y: 3 }, chain)).toBe(3);
    expect(distanceToPolyline({ x: 13, y: 10 }, chain)).toBe(3);
    expect(distanceToPolyline({ x: 3, y: 4 }, [{ x: 0, y: 0 }])).toBe(5);
    expect(distanceToPolyline({ x: 1, y: 1 }, [])).toBe(Infinity);
  });
});

describe("steering keys", () => {
  it("picks the eight directions", () => {
    expect(arrowKeysToward(10, 0)).toEqual(["ArrowRight"]);
    expect(arrowKeysToward(-10, 0)).toEqual(["ArrowLeft"]);
    expect(arrowKeysToward(0, -10)).toEqual(["ArrowUp"]);
    expect(arrowKeysToward(7, 7)).toEqual(["ArrowRight", "ArrowDown"]);
    expect(arrowKeysToward(-7, -7)).toEqual(["ArrowLeft", "ArrowUp"]);
    expect(arrowKeysToward(10, 2)).toEqual(["ArrowRight"]);
  });

  it("holds no key for a vector shorter than the minimum", () => {
    expect(arrowKeysToward(0.1, 0.1)).toEqual([]);
    expect(arrowKeysToward(0, 0)).toEqual([]);
  });

  it("moves within 22.5 degrees of the wanted direction", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }), (angle) => {
        const keys = arrowKeysToward(Math.cos(angle) * 10, Math.sin(angle) * 10);
        const dx = (keys.includes("ArrowRight") ? 1 : 0) - (keys.includes("ArrowLeft") ? 1 : 0);
        const dy = (keys.includes("ArrowDown") ? 1 : 0) - (keys.includes("ArrowUp") ? 1 : 0);
        expect(dx !== 0 || dy !== 0).toBe(true);
        const moved = Math.atan2(dy, dx);
        const diff = Math.abs(Math.atan2(Math.sin(moved - angle), Math.cos(moved - angle)));
        expect(diff).toBeLessThanOrEqual(Math.PI / 8 + 1e-9);
      }),
    );
  });

  it("leaves a route at a right angle by an axis key", () => {
    expect(perpendicularKey(10, 0)).toBe("ArrowDown");
    expect(perpendicularKey(-10, 0)).toBe("ArrowUp");
    expect(perpendicularKey(0, 10)).toBe("ArrowLeft");
    expect(perpendicularKey(0, -10)).toBe("ArrowRight");
  });
});

describe("Full_Map click position", () => {
  it("maps a world point to CSS pixels from the device matrix", () => {
    // zoom 0.5 at pixel ratio 2, centre (100, 200) in a 340 by 340 canvas.
    const matrix = { a: 1, d: 1, e: 2 * 170 - 100, f: 2 * 170 - 200 };
    expect(worldToCss(matrix, 2, { x: 100, y: 200 })).toEqual({ x: 170, y: 170 });
    expect(worldToCss(matrix, 2, { x: 120, y: 180 })).toEqual({ x: 180, y: 160 });
  });

  const options = { width: 340, height: 340, edgePx: 20, minGapPx: 45, minWorldDistance: 800 };
  const at = (id: string, x: number, y: number, sx: number, sy: number) => ({ id, x, y, screen: { x: sx, y: sy } });

  it("chooses the nearest place that is inside, alone and far enough", () => {
    const places = [
      at("near", 100, 0, 100, 100), // too close to the start in the world
      at("crowded-a", 2000, 0, 200, 200),
      at("crowded-b", 2100, 0, 210, 205),
      at("edge", 1500, 0, 5, 100),
      at("far", 4000, 0, 300, 300),
      at("mid", 1000, 0, 150, 50),
    ];
    expect(chooseDestination(places, { x: 0, y: 0 }, options)?.id).toBe("mid");
  });

  it("returns undefined when no place fits", () => {
    expect(chooseDestination([at("a", 10, 0, 100, 100)], { x: 0, y: 0 }, options)).toBeUndefined();
    expect(chooseDestination([], { x: 0, y: 0 }, options)).toBeUndefined();
  });
});

describe("step failure", () => {
  it("names the step and the reason", () => {
    const failure = new StepFailure("Step 1", "no route.");
    expect(failure.message).toBe("Step 1 failed: no route.");
    expect(failure.step).toBe("Step 1");
  });
});

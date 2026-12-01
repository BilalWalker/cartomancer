import { describe, expect, it } from "vitest";
import { distance, EPS, onSegment, projectToSegment, segmentCrossing } from "../src/model/geometry";

describe("geometry", () => {
  it("measures distance", () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it("projects onto the inside of a segment", () => {
    const r = projectToSegment({ x: 50, y: 7 }, { x: 0, y: 0 }, { x: 100, y: 0 });
    expect(r.point).toEqual({ x: 50, y: 0 });
    expect(r.t).toBe(0.5);
    expect(r.distance).toBe(7);
  });

  it("clamps the projection to the ends and handles a zero-length segment", () => {
    expect(projectToSegment({ x: -5, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }).point).toEqual({ x: 0, y: 0 });
    expect(projectToSegment({ x: 20, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 }).t).toBe(1);
    expect(projectToSegment({ x: 4, y: 3 }, { x: 0, y: 0 }, { x: 0, y: 0 }).distance).toBe(5);
  });

  it("tells whether a point is on a segment within EPS", () => {
    expect(EPS).toBe(0.01);
    expect(onSegment({ x: 5, y: 0.005 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(true);
    expect(onSegment({ x: 5, y: 0.02 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(false);
  });

  it("finds a proper crossing and ignores touches and parallels", () => {
    expect(segmentCrossing({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toEqual({ x: 5, y: 5 });
    // T: one segment ends on the other.
    expect(segmentCrossing({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 9 })).toBeNull();
    // Shared end.
    expect(segmentCrossing({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 9 })).toBeNull();
    // Parallel.
    expect(segmentCrossing({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 1 }, { x: 10, y: 1 })).toBeNull();
  });
});

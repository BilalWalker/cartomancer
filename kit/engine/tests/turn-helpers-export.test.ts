// Feature: room-finder, kit change KE1: the turn helpers are part of the public surface.
// Validates: Requirements 7.1, 15.1, 15.2, 15.3
import { describe, expect, it } from "vitest";
import * as root from "../src/index.js";
import * as geometry from "../src/geometry.js";

describe("turn helper exports", () => {
  it("exports both names from the index, the same functions as geometry", () => {
    expect(root.headingOfSegment).toBe(geometry.headingOfSegment);
    expect(root.classifyTurn).toBe(geometry.classifyTurn);
  });

  it("does not export signedAngleDifference", () => {
    expect("signedAngleDifference" in root).toBe(false);
  });

  it("headingOfSegment gives 0, 90, 180 and -90 for the four axis directions", () => {
    const o = { x: 0, y: 0 };
    expect(root.headingOfSegment(o, { x: 5, y: 0 })).toBe(0);
    expect(root.headingOfSegment(o, { x: 0, y: 5 })).toBe(90);
    expect(root.headingOfSegment(o, { x: -5, y: 0 })).toBe(180);
    expect(root.headingOfSegment(o, { x: 0, y: -5 })).toBe(-90);
  });

  it("classifyTurn keeps its thresholds", () => {
    const cases: [number, root.Turn][] = [
      [0, "straight-on"],
      [30, "straight-on"],
      [31, "right"],
      [150, "right"],
      [151, "turn-back"],
      [180, "turn-back"],
      [-30, "straight-on"],
      [-31, "left"],
      [-150, "left"],
      [-151, "turn-back"],
      [-180, "turn-back"],
    ];
    for (const [delta, turn] of cases) expect(root.classifyTurn(delta), String(delta)).toBe(turn);
  });
});

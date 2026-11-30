// A City Run change to its voice or palette can break this file. The fix is
// to update the Room Finder side so it stays different, never to loosen the
// test. This is the only Room Finder test file that imports City Run.
import { describe, expect, it } from "vitest";
import { palette as cityRun } from "../../city-run/src/palette.js";
import { palette as roomFinder } from "../src/palette.js";

function same(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

describe("palette differs from City Run", () => {
  it("uses another page background", () => {
    expect(same(roomFinder.page.page!, cityRun.hud.page!)).toBe(false);
  });

  it("uses another route line colour", () => {
    expect(same(roomFinder.colors.routeLine!, cityRun.colors.routeLine!)).toBe(false);
  });

  it("uses another text colour", () => {
    expect(same(roomFinder.page.text!, cityRun.hud.text!)).toBe(false);
    expect(same(roomFinder.colors.placeLabelText!, cityRun.colors.placeLabelText!)).toBe(false);
  });

  it("uses another corridor colour", () => {
    expect(same(roomFinder.colors["road.corridor"]!, cityRun.colors["road.corridor"]!)).toBe(false);
  });
});

// A City Run change to its voice or palette can break this file. The fix is
// to update the Room Finder side (to stay different in voice and in the
// colours of the floor plan, and to match in the page colours), never to
// loosen the test. This is the only Room Finder test file that imports City Run.
import { describe, expect, it } from "vitest";
import { palette as cityRun } from "../../city-run/src/palette.js";
import { palette as roomFinder } from "../src/palette.js";
import { VOICE_PHRASES as cityRunPhrases } from "../../city-run/src/voice.js";
import { VOICE_PHRASES as roomFinderPhrases } from "../src/voice.js";

function same(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

describe("voice differs from City Run", () => {
  it("shares no phrase with City Run, including the neutral no-way line", () => {
    expect(cityRunPhrases).toContain("Dispatch cannot find a way.");
    const city = new Set(cityRunPhrases.map((p) => p.toLowerCase()));
    const shared = roomFinderPhrases.filter((p) => city.has(p.toLowerCase()));
    expect(shared).toEqual([]);
  });
});

// Criterion 9.5 as the owner changed it (owner decisions 2 and 3, task 13.1):
// the page of Room Finder uses the page colours of City Run, and the colours
// of the floor plan, with its route line, stay Room Finder's own. Before, the
// tests below asked for another page background and another text colour.
describe("page colours match City Run", () => {
  const pairs: readonly (readonly [string, string])[] = [
    ["page", "page"],
    ["panel", "panel"],
    ["raised", "raised"],
    ["text", "text"],
    ["textMuted", "textMuted"],
    ["button", "accent"],
    ["buttonText", "accentText"],
    ["thread", "thread"],
    ["line", "line"],
    ["hairline", "hairline"],
    ["focusRing", "focusRing"],
    ["errorText", "errorText"],
    ["errorBackground", "errorBackground"],
    ["shadow", "shadow"],
    ["glow", "glow"],
  ];

  it("uses the same page background, panel, text and accent colours, and the same lines, shadow and glow", () => {
    for (const [room, city] of pairs) {
      expect(roomFinder.page[room], room).toBeDefined();
      expect(cityRun.hud[city], city).toBeDefined();
      expect(same(roomFinder.page[room]!, cityRun.hud[city]!), `${room} and ${city}`).toBe(true);
    }
  });

  it("uses the accent of City Run for the thing to press and for what is live", () => {
    expect(same(roomFinder.page.button!, cityRun.hud.accent!)).toBe(true);
    expect(same(roomFinder.page.thread!, roomFinder.page.button!)).toBe(true);
  });
});

describe("the floor plan keeps its own colours", () => {
  it("uses another route line colour", () => {
    expect(same(roomFinder.colors.routeLine!, cityRun.colors.routeLine!)).toBe(false);
    expect(same(roomFinder.colors.routeLineOutline!, cityRun.colors.routeLineOutline!)).toBe(false);
  });

  it("uses another label text colour on the plan", () => {
    expect(same(roomFinder.colors.placeLabelText!, cityRun.colors.placeLabelText!)).toBe(false);
  });

  it("uses another corridor colour and another ground", () => {
    expect(same(roomFinder.colors["road.corridor"]!, cityRun.colors["road.corridor"]!)).toBe(false);
    expect(same(roomFinder.colors.ground!, cityRun.colors.ground!)).toBe(false);
  });

  it("does not draw its route line in the accent of the page", () => {
    expect(same(roomFinder.colors.routeLine!, roomFinder.page.button!)).toBe(false);
  });
});

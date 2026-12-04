import { describe, expect, it } from "vitest";
import fc from "fast-check";

import * as voice from "../src/voice.js";

// Property 21: voice lines are short and carry the fact.
// Validates: Requirements 19.3, 19.4

const MAX_LINE = 100;
const names = fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim().length > 0);
const messages = fc.string({ minLength: 1, maxLength: 120 }).filter((s) => s.trim().length > 0);

const nameFunctions: Array<[string, (name: string) => string]> = [
  ["runStart", voice.runStart],
  ["arrived", voice.arrived],
  ["resultTitle", voice.resultTitle],
  ["hudDestination", voice.hudDestination],
];

const messageFunctions: Array<[string, (message: string) => string]> = [
  ["noWay (other)", (m) => voice.noWay("other", m)],
  ["noWay (lake)", (m) => voice.noWay("lake", m)],
  ["nextRunFailed", voice.nextRunFailed],
  ["mapLoadError", voice.mapLoadError],
  ["viewError", voice.viewError],
  ["viewNotice", voice.viewNotice],
  ["startFailed", voice.startFailed],
  ["pickFailed", voice.pickFailed],
];

describe("voice lines", () => {
  for (const [label, fn] of nameFunctions) {
    it(`${label} is short and contains the name verbatim`, () => {
      fc.assert(
        fc.property(names, (name) => {
          const text = fn(name);
          expect(text.length).toBeGreaterThan(0);
          expect(text.length).toBeLessThanOrEqual(MAX_LINE);
          expect(text).toContain(name);
        }),
        { numRuns: 100 },
      );
    });
  }

  for (const [label, fn] of messageFunctions) {
    it(`${label} keeps the underlying message verbatim`, () => {
      fc.assert(
        fc.property(messages, (message) => {
          const text = fn(message);
          expect(text.length).toBeGreaterThan(message.length);
          expect(text).toContain(message);
        }),
        { numRuns: 100 },
      );
    });

    it(`${label} adds at most ${MAX_LINE} characters around the message`, () => {
      expect(fn("x").length).toBeLessThanOrEqual(MAX_LINE);
    });
  }

  it("fixed lines are non-empty and at most 100 characters", () => {
    const fixed = [
      voice.rerouteNotice(),
      voice.noStartPlace(),
      voice.noReachablePlace(),
      voice.noSuchPlace(),
      voice.helpTitle(),
      voice.resultTitle(),
    ];
    for (const line of fixed) {
      expect(line.length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(MAX_LINE);
    }
  });

  it("the help texts are non-empty and the touch one is the exact required text", () => {
    expect(voice.helpKeyboard().length).toBeGreaterThan(0);
    expect(voice.helpTouch()).toBe(
      "Hold Left and Right to steer, Gas to speed up, Brake to slow down. Tap Map to choose a destination.",
    );
  });

  it("the map load error says what to do and falls back when the engine gave no text", () => {
    expect(voice.mapLoadError("The file is empty.")).toContain("Reload the page");
    expect(voice.mapLoadError("")).toContain("The city map could not be loaded.");
  });

  it("the no-way line says what to do", () => {
    expect(voice.noWay("lake", "There is no road here.")).toContain("Pick another place on the map.");
    expect(voice.noWay("other", "There is no road here.")).toContain("Pick another place on the map.");
  });

  it("names the lake only for the lake cause", () => {
    expect(voice.noWay("lake", "m")).toContain("The lake disagrees.");
    const neutral = voice.noWay("other", "m");
    expect(neutral).not.toContain("lake");
    expect(neutral).toContain("Dispatch cannot find a way.");
  });

  it("the unit label is m", () => {
    expect(voice.DISTANCE_UNIT_LABEL).toBe("m");
  });

  it("the HUD and result labels keep their value", () => {
    expect(voice.hudDistanceLeft("12 m")).toBe("Distance left: 12 m");
    expect(voice.resultTime("1:02.3")).toBe("Time: 1:02.3");
    expect(voice.resultDistance("40 m")).toBe("Distance: 40 m");
    expect(voice.resultScore(77)).toBe("Score: 77");
  });

  it("every phrase in VOICE_PHRASES really occurs in a voice line", () => {
    const all = [
      voice.runStart("A"),
      voice.rerouteNotice(),
      voice.noWay("lake", "m"),
      voice.noWay("other", "m"),
      voice.arrived("A"),
      voice.resultTitle("A"),
      voice.nextRunFailed("m"),
      voice.mapLoadError(""),
      voice.mapLoadError("m"),
      voice.viewError("m"),
      voice.viewNotice("m"),
      voice.startFailed("m"),
      voice.pickFailed("m"),
      voice.noStartPlace(),
      voice.noReachablePlace(),
      voice.noSuchPlace(),
      voice.helpTitle(),
      voice.helpKeyboard(),
      voice.helpTouch(),
      voice.hudDestination("A"),
      voice.hudDistanceLeft("1"),
      voice.hudTime("1"),
      voice.hudSpeed("1"),
      voice.resultTime("1"),
      voice.resultDistance("1"),
      voice.resultScore(1),
      voice.resultKicker(),
      voice.resultLine(),
      voice.resultArrived(),
      voice.resultScoreScale(1000),
      voice.mapTitle(),
      voice.showWholeCityLabel(),
      voice.followMeLabel(),
    ].join("\n");
    expect(voice.VOICE_PHRASES.length).toBeGreaterThan(10);
    for (const phrase of voice.VOICE_PHRASES) expect(all).toContain(phrase);
  });
});

import fc from "fast-check";
import { describe, it } from "vitest";

import * as voice from "../src/voice.js";

// Property 11: Voice_Layer lines carry the name and stay short.
// **Validates: Requirements 12.4**

const MAX_LINE = 120;
const names = fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim().length > 0);

const nameFunctions: Array<[string, (name: string) => string]> = [
  ["alreadyThere", voice.alreadyThere],
  ["arrived", voice.arrived],
  ["stepArrival (left)", (n) => voice.stepArrival(n, "left")],
  ["stepArrival (right)", (n) => voice.stepArrival(n, "right")],
  ["stepArrival (ahead)", (n) => voice.stepArrival(n, "ahead")],
  ["unknownPlace", voice.unknownPlace],
  ["noWay", (n) => voice.noWay("no-usable-road", n)],
  ["noWay (blocked)", (n) => voice.noWay("blocked-roads-cut-the-way", n)],
  ["mapLoadError", voice.mapLoadError],
  ["viewError", voice.viewError],
  ["viewNotice", voice.viewNotice],
];

describe("Property 11: voice lines carry the name and stay short", () => {
  for (const [label, fn] of nameFunctions) {
    it(`${label} is non-empty, at most ${MAX_LINE} characters and includes the name`, () => {
      fc.assert(
        fc.property(names, (name) => {
          const text = fn(name);
          return text.length > 0 && text.length <= MAX_LINE && text.includes(name);
        }),
        { numRuns: 100 },
      );
    });
  }

  it("the lines without a name are non-empty and at most the limit", () => {
    const lines = [
      voice.pageTitle(),
      voice.oneFloorLine(),
      voice.cannotLocateLine(),
      voice.chooserLabel("start"),
      voice.chooserLabel("destination"),
      voice.chooserHelp("start"),
      voice.chooserHelp("destination"),
      voice.noMatch(),
      voice.rerouteNotice(),
      voice.stepTurn("left", "12 m"),
      voice.stepTurn("right", "12 m"),
      voice.stepTurn("turn-back", "12 m"),
      voice.stepTurn("straight-on", "12 m"),
      voice.routeLinkCopied(),
      voice.copyByHand(),
      voice.pictureMissing(),
      voice.mapLoadError(""),
      voice.helpText(),
    ];
    for (const line of lines) {
      if (line.length === 0 || line.length > MAX_LINE) throw new Error(`Bad line: ${line}`);
    }
  });
});

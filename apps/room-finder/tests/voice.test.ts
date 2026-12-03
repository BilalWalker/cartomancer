import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import * as voice from "../src/voice.js";

const SRC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src");

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

function findPhrases(text: string, phrases: readonly string[]): string[] {
  return phrases.filter((phrase) => text.includes(phrase));
}

const everyLine: string[] = [
  voice.pageTitle(),
  voice.oneFloorLine(),
  voice.cannotLocateLine(),
  voice.aboutSummary(),
  voice.chooserLabel("start"),
  voice.chooserLabel("destination"),
  voice.chooserHelp("start"),
  voice.chooserHelp("destination"),
  voice.noMatch(),
  voice.chooserListLabel("start"),
  voice.chooserListLabel("destination"),
  voice.listKeysHelp(),
  voice.matchCount(1),
  voice.matchCount(5),
  voice.alreadyThere("A"),
  voice.startSetTo("A"),
  voice.destinationSetTo("A"),
  voice.startSnapped(1.2, 3.7),
  voice.destinationSnapped(1.2, 3.7),
  voice.tapNotOnFloor(),
  voice.tappedSpotName(),
  voice.routeProblem("m"),
  voice.noWay("blocked-roads-cut-the-way", "m"),
  voice.noWay("no-usable-road", "m"),
  voice.rerouteNotice(),
  voice.arrived("A"),
  voice.arrivedNext(),
  voice.pickAnotherLabel(),
  voice.stepDoneMark(),
  voice.stepNowMark(),
  voice.stepWalkedMark(),
  voice.walkRouteLabel(false, false),
  voice.walkRouteLabel(true, false),
  voice.walkRouteLabel(false, true),
  voice.walkRouteHelp(false),
  voice.walkRouteHelp(true),
  voice.walkStarted("A"),
  voice.walkStopped(),
  voice.walkNoRoute(),
  voice.stepTurn("left", "1 m"),
  voice.stepTurn("right", "1 m"),
  voice.stepTurn("turn-back", "1 m"),
  voice.stepTurn("straight-on", "1 m"),
  voice.stepArrival("A", "left"),
  voice.stepArrival("A", "right"),
  voice.stepArrival("A", "ahead"),
  voice.distanceLeftLine(40),
  voice.stepsReplaced(1),
  voice.stepsReplaced(3),
  voice.stepButtonLabel("forward"),
  voice.stepButtonLabel("back"),
  voice.stepButtonLabel("left"),
  voice.stepButtonLabel("right"),
  voice.positionControlLabel(),
  voice.moveHereLabel(),
  voice.moveHereHelp(),
  voice.moveProblem("m"),
  voice.stepHelp(),
  voice.turnedOnSpot("left"),
  voice.turnedOnSpot("right"),
  voice.cannotStep("forward"),
  voice.cannotStep("back"),
  voice.followLabel(),
  voice.wholeFloorLabel(),
  voice.followStarted(),
  voice.wholeFloorShown(),
  voice.linkFieldLabel(),
  voice.copyLinkLabel(),
  voice.routeLinkCopied(),
  voice.copyByHand(),
  voice.routeLinkIncomplete(),
  voice.unknownPlace("x"),
  voice.pictureMissing(),
  voice.mapLoadError(""),
  voice.mapLoadError("m"),
  voice.viewError("m"),
  voice.viewNotice("m"),
  voice.helpText(),
  voice.mapName(),
  voice.hoverLine("A", "Exam room"),
  voice.mapAlternative(),
  voice.regionLabel("choosers"),
  voice.regionLabel("steps"),
  voice.regionLabel("map"),
  voice.clearRouteLabel(),
  voice.routeCleared(),
  voice.kindLegendTitle(),
  voice.closedPassageLabel(),
  voice.exampleRoutesLabel(),
  voice.exampleRouteText("A", "B", false),
  voice.exampleRouteText("A", "B", true),
  voice.closedPassageLine(),
  voice.inventedLine(),
  ...["exam", "service", "waiting", "office", "facilities"].map((kind) => voice.kindLabel(kind)),
];

describe("voice lines", () => {
  it("every sentence is non-empty", () => {
    for (const line of everyLine) expect(line.trim().length).toBeGreaterThan(0);
  });

  it("the chooser labels are the required words", () => {
    expect(voice.chooserLabel("start")).toBe("I am at");
    expect(voice.chooserLabel("destination")).toBe("I want to go to");
  });

  it("the no-way line keeps the engine's reason whole and says what to do", () => {
    const line = voice.noWay("separate-parts", "The two places are not joined.");
    expect(line).toContain("The two places are not joined.");
    expect(line).toContain("Pick another room.");
  });

  it("the unit label is m: the layout is written in metres", () => {
    expect(voice.DISTANCE_UNIT_LABEL).toBe("m");
    expect(voice.distanceLeftLine(40)).toBe("40 m left to walk.");
  });

  it("the arrival line names the side and never says 'on your side'", () => {
    expect(voice.stepArrival("Room 3", "left")).toBe("Room 3 is on your left. You are there.");
    expect(voice.stepArrival("Room 3", "right")).toBe("Room 3 is on your right. You are there.");
    expect(voice.stepArrival("Room 3", "ahead")).toBe("Room 3 is ahead. You are there.");
    expect(voice.VOICE_PHRASES.some((p) => p.includes("on your side"))).toBe(false);
    // With the last stretch the walk comes first and the rest is unchanged.
    expect(voice.stepArrival("Room 3", "left", "11 m")).toBe("Walk 11 m. Room 3 is on your left. You are there.");
  });

  it("every phrase in VOICE_PHRASES really occurs in a voice line", () => {
    const all = everyLine.join("\n");
    expect(voice.VOICE_PHRASES.length).toBeGreaterThan(10);
    for (const phrase of voice.VOICE_PHRASES) expect(all).toContain(phrase);
  });
});

describe("voice isolation", () => {
  it("no function of voice.ts takes a Guidance value", () => {
    const text = readFileSync(join(SRC_DIR, "voice.ts"), "utf8");
    expect(/\bGuidance\b/.test(text)).toBe(false);
  });

  it("the scanner finds a phrase in a sample and none in a clean one", () => {
    expect(findPhrases('const a = "Pick another room.";', voice.VOICE_PHRASES)).toEqual([
      "Pick another room.",
    ]);
    expect(findPhrases("const step = 1;", voice.VOICE_PHRASES)).toEqual([]);
  });

  it("no source file other than voice.ts contains a voice sentence", () => {
    const files = listFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(1);
    const offenders: string[] = [];
    for (const file of files) {
      const rel = relative(SRC_DIR, file).split("\\").join("/");
      if (rel === "voice.ts") continue;
      const found = findPhrases(readFileSync(file, "utf8"), voice.VOICE_PHRASES);
      if (found.length > 0) offenders.push(`${rel}: ${found.join(" | ")}`);
    }
    expect(offenders).toEqual([]);
  });
});

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { pageVoice, type BoxKey, type CardKey, type MapKey, type ViewKey } from "../src/core/page-voice.js";

const siteRoot = fileURLToPath(new URL("..", import.meta.url));
const SKIP = new Set(["node_modules", "dist", "test-results", "playwright-report", "generated"]);
const VOICE_FILE = "src/core/page-voice.ts";
const VIEWS: ViewKey[] = ["minimap", "flat", "tilted"];
const CARDS: CardKey[] = ["cityRun", "roomFinder", "maker"];
const MAPS: MapKey[] = ["town", "harbour", "twin", "country", "kingsmere"];
const BOX: BoxKey[] = ["engine", "views", "maker", "generators", "agent"];
const SAMPLE_PLACE = "x";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const rel = (file: string): string => relative(siteRoot, file).split(sep).join("/");
const words = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;

function entries(): Array<{ name: string; text: string }> {
  const list: Array<{ name: string; text: string }> = [
    { name: "heroHeadline", text: pageVoice.heroHeadline() },
    { name: "heroSentence", text: pageVoice.heroSentence() },
    { name: "heroCanvasLabel", text: pageVoice.heroCanvasLabel() },
    { name: "noDestination", text: pageVoice.noDestination() },
    { name: "nowhereToDrive", text: pageVoice.nowhereToDrive() },
    { name: "missingDestination", text: pageVoice.missingDestination(SAMPLE_PLACE) },
    { name: "streetOpen", text: pageVoice.streetOpen() },
    { name: "streetClosed", text: pageVoice.streetClosed(SAMPLE_PLACE) },
    { name: "blockRoadHeading", text: pageVoice.blockRoadHeading() },
    { name: "blockRoadIntro", text: pageVoice.blockRoadIntro() },
    { name: "playButtonLabel", text: pageVoice.playButtonLabel() },
    { name: "roomButtonLabel", text: pageVoice.roomButtonLabel() },
    { name: "drawButtonLabel", text: pageVoice.drawButtonLabel() },
    { name: "closeButtonLabel", text: pageVoice.closeButtonLabel(SAMPLE_PLACE) },
    { name: "openButtonLabel", text: pageVoice.openButtonLabel(SAMPLE_PLACE) },
    { name: "threeViewsHeading", text: pageVoice.threeViewsHeading() },
    { name: "threeViewNoWay", text: pageVoice.threeViewNoWay() },
    { name: "mapsHeading", text: pageVoice.mapsHeading() },
    { name: "mapAction", text: pageVoice.mapAction() },
    { name: "cardsHeading", text: pageVoice.cardsHeading() },
    { name: "boxHeading", text: pageVoice.boxHeading() },
    { name: "footerCredits", text: pageVoice.footerCredits() },
    { name: "repoLinkText", text: pageVoice.repoLinkText() },
    { name: "skipLinkLabel", text: pageVoice.skipLinkLabel() },
    { name: "heroPlayLabel", text: pageVoice.heroPlayLabel() },
    { name: "siteName", text: pageVoice.siteName() },
    { name: "navLabel", text: pageVoice.navLabel() },
    { name: "navMaps", text: pageVoice.navMaps() },
    { name: "navCards", text: pageVoice.navCards() },
    { name: "navBox", text: pageVoice.navBox() },
    { name: "zoomInLabel", text: pageVoice.zoomInLabel() },
    { name: "zoomOutLabel", text: pageVoice.zoomOutLabel() },
    { name: "zoomInSymbol", text: pageVoice.zoomInSymbol() },
    { name: "zoomOutSymbol", text: pageVoice.zoomOutSymbol() },
    { name: "zoomHint", text: pageVoice.zoomHint() },
    { name: "touchHint", text: pageVoice.touchHint() },
    { name: "clickHint", text: pageVoice.clickHint() },
  ];
  for (const view of VIEWS) {
    list.push({ name: `threeViewName(${view})`, text: pageVoice.threeViewName(view) });
    list.push({ name: `threeViewSentence(${view})`, text: pageVoice.threeViewSentence(view) });
  }
  for (const card of CARDS) {
    list.push({ name: `cardName(${card})`, text: pageVoice.cardName(card) });
    list.push({ name: `cardSentence(${card})`, text: pageVoice.cardSentence(card) });
    list.push({ name: `cardAlt(${card})`, text: pageVoice.cardAlt(card) });
  }
  for (const map of MAPS) {
    list.push({ name: `mapName(${map})`, text: pageVoice.mapName(map) });
    list.push({ name: `mapSentence(${map})`, text: pageVoice.mapSentence(map) });
    list.push({ name: `mapAlt(${map})`, text: pageVoice.mapAlt(map) });
  }
  for (const item of BOX) {
    list.push({ name: `boxName(${item})`, text: pageVoice.boxName(item) });
    list.push({ name: `boxSentence(${item})`, text: pageVoice.boxSentence(item) });
  }
  return list;
}

function stringLiterals(source: string): string[] {
  const found: string[] = [];
  const pattern = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
  for (const match of source.matchAll(pattern)) found.push(match[1] ?? match[2] ?? match[3] ?? "");
  return found;
}

describe("Page_Voice limits", () => {
  it("has a non-empty text for every entry", () => {
    for (const entry of entries()) {
      expect(entry.text.trim().length, `empty entry ${entry.name}`).toBeGreaterThan(0);
    }
  });

  it("keeps the headline at 1 to 6 words and the sentence at 1 to 25 words", () => {
    expect(words(pageVoice.heroHeadline())).toBeGreaterThanOrEqual(1);
    expect(words(pageVoice.heroHeadline())).toBeLessThanOrEqual(6);
    expect(words(pageVoice.heroSentence())).toBeGreaterThanOrEqual(1);
    expect(words(pageVoice.heroSentence())).toBeLessThanOrEqual(25);
  });

  it("names the zoom controls and the inputs in the canvas label, and no longer says a plain wheel zooms", () => {
    const label = pageVoice.heroCanvasLabel();
    expect(label).toMatch(/zoom buttons/i);
    expect(label).toMatch(/Ctrl/);
    expect(label).toMatch(/one finger scrolls the page/i);
    expect(label).toMatch(/two fingers move the map/i);
    expect(label).toMatch(/pinch zooms/i);
    expect(label).not.toMatch(/scroll to zoom/i);
    expect(pageVoice.touchHint()).toBe("Use two fingers to move the map, pinch to zoom.");
  });

  it("uses the three button labels in the required words", () => {
    expect(pageVoice.playButtonLabel()).toBe("Play City Run");
    expect(pageVoice.roomButtonLabel()).toBe("Find a room");
    expect(pageVoice.drawButtonLabel()).toBe("Draw your own map");
  });

  it("puts the place name in both street button labels", () => {
    expect(pageVoice.closeButtonLabel("Clock Hall")).toContain("Clock Hall");
    expect(pageVoice.openButtonLabel("Clock Hall")).toContain("Clock Hall");
  });

  it("keeps each view label to one sentence and each card within its limits", () => {
    for (const view of VIEWS) {
      expect(pageVoice.threeViewName(view).length).toBeGreaterThan(0);
      const sentence = pageVoice.threeViewSentence(view);
      expect(sentence.match(/[.!?](\s|$)/g)?.length, `view ${view} is not one sentence`).toBe(1);
    }
    for (const card of CARDS) {
      expect(pageVoice.cardName(card).length).toBeGreaterThan(0);
      const sentence = pageVoice.cardSentence(card);
      expect(sentence.length).toBeLessThanOrEqual(140);
      expect(sentence.match(/[.!?](\s|$)/g)?.length, `card ${card} is not one sentence`).toBe(1);
      const alt = pageVoice.cardAlt(card);
      expect(alt.length).toBeGreaterThanOrEqual(1);
      expect(alt.length).toBeLessThanOrEqual(150);
    }
  });

  it("keeps each map card to a name, one sentence of at most 140 characters and a picture text of at most 150", () => {
    for (const map of MAPS) {
      expect(pageVoice.mapName(map).length).toBeGreaterThan(0);
      const sentence = pageVoice.mapSentence(map);
      expect(sentence.length, map).toBeLessThanOrEqual(140);
      expect(sentence.match(/[.!?](\s|$)/g)?.length, `map ${map} is not one sentence`).toBe(1);
      const alt = pageVoice.mapAlt(map);
      expect(alt.length, map).toBeGreaterThanOrEqual(1);
      expect(alt.length, map).toBeLessThanOrEqual(150);
    }
    expect(new Set(MAPS.map((map) => pageVoice.mapName(map))).size).toBe(MAPS.length);
  });

  it("keeps each thing in the box to a name and one sentence of at most 160 characters", () => {
    for (const item of BOX) {
      expect(pageVoice.boxName(item).length).toBeGreaterThan(0);
      const sentence = pageVoice.boxSentence(item);
      expect(sentence.length, item).toBeLessThanOrEqual(160);
      expect(sentence.match(/[.!?](\s|$)/g)?.length, `box item ${item} is not one sentence`).toBe(1);
    }
  });

  it("keeps the three section headings to 2 to 6 words", () => {
    for (const heading of [pageVoice.mapsHeading(), pageVoice.cardsHeading(), pageVoice.boxHeading()]) {
      expect(words(heading)).toBeGreaterThanOrEqual(2);
      expect(words(heading)).toBeLessThanOrEqual(6);
    }
  });

  it("keeps the footer credits line at 1 to 200 characters", () => {
    const credits = pageVoice.footerCredits();
    expect(credits.length).toBeGreaterThanOrEqual(1);
    expect(credits.length).toBeLessThanOrEqual(200);
  });
});

describe("Page_Voice source scans", () => {
  it("is held in no other site source file", () => {
    const all = entries();
    for (const file of walk(join(siteRoot, "src"))) {
      const name = rel(file);
      if (name === VOICE_FILE) continue;
      const literals = new Set(stringLiterals(readFileSync(file, "utf8")));
      for (const entry of all) {
        expect(literals.has(entry.text), `site/${name} holds the Page_Voice entry ${entry.name}`).toBe(false);
      }
    }
  });

  it("holds only text the Page_Voice produces, and no comments", () => {
    const source = readFileSync(join(siteRoot, VOICE_FILE), "utf8");
    const produced = entries().map((entry) => entry.text);
    for (const literal of stringLiterals(source)) {
      if (literal.length === 0) continue;
      expect(
        produced.some((text) => text.includes(literal)),
        `page-voice.ts holds text no entry produces: ${literal}`,
      ).toBe(true);
    }
    const withoutLiterals = source.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g, "");
    expect(/\/\/|\/\*/.test(withoutLiterals), "page-voice.ts holds a comment").toBe(false);
  });
});

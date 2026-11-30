// Arrival result: the arrival line with the Room name, the last Step marked,
// and no game parts (timer, score, speed, car marker, result panel).
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { ChooserDocument, ChooserNode } from "../src/chooser/chooser-view.js";
import { wireChoosing } from "../src/choosing-page.js";
import { Game } from "../src/game.js";
import { STEP_DONE_CLASS, wireGuidance } from "../src/guidance-page.js";
import * as voice from "../src/voice.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const clinicText = readFileSync(join(ROOT, "maps", "clinic.map.json"), "utf8");

class FakeNode implements ChooserNode {
  textContent: string | null = "";
  hidden = false;
  id = "";
  className = "";
  value = "";
  type = "";
  htmlFor = "";
  children: FakeNode[] = [];
  constructor(readonly tag: string) {}
  setAttribute(): void {}
  append(...children: ChooserNode[]): void {
    this.children.push(...(children as FakeNode[]));
  }
  replaceChildren(...children: ChooserNode[]): void {
    this.children = children as FakeNode[];
  }
  addEventListener(): void {}
}

const doc: ChooserDocument = { createElement: (tag) => new FakeNode(tag) };

function setup() {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  const guidanceNode = { textContent: "" as string | null };
  const stepList = new FakeNode("ol");
  const guidance = wireGuidance({ game, container: guidanceNode, stepList });
  const page = wireChoosing({
    doc,
    game,
    choosers: new FakeNode("section"),
    stepList,
    liveRegion: { textContent: "" },
    nowMs: () => 100,
    guidance,
  });
  return { game, guidance, guidanceNode, stepList, page };
}

/** Walk the visitor along the whole route to the destination. */
function arriveAt(game: Game, page: ReturnType<typeof setup>["page"]): void {
  const engine = game.getEngine()!;
  const parts = [...engine.getRoute()!.parts];
  // Walk the route in short steps, as Position_Steps do; the engine follows
  // steps, not jumps.
  let t = 200;
  for (const part of parts) {
    const dx = part.end.x - part.start.x;
    const dy = part.end.y - part.start.y;
    const length = Math.hypot(dx, dy);
    const heading = (Math.atan2(dy, dx) * 180) / Math.PI;
    const count = Math.max(1, Math.ceil(length / 2));
    for (let i = 1; i <= count; i += 1) {
      const x = part.start.x + (dx * i) / count;
      const y = part.start.y + (dy * i) / count;
      engine.feedPosition({ x, y, headingDegrees: heading }, (t += 50));
    }
  }
  page.show(game.frame((t += 50)));
}

describe("arrival", () => {
  it("shows the arrival line with the Room name and nothing else", () => {
    const { game, page, guidanceNode } = setup();
    page.show(game.chooseDestination("pharmacy"));
    expect(game.getArrivalName()).toBeUndefined();
    const name = game.getRooms().find((r) => r.id === "pharmacy")!.name;
    arriveAt(game, page);
    expect(game.getArrivalName()).toBe(name);
    expect(guidanceNode.textContent).toBe(voice.arrived(name));
  });

  it("marks only the last Step, in text and class, and not before arrival", () => {
    const { game, page, stepList } = setup();
    page.show(game.chooseDestination("pharmacy"));
    const plain = game.getSteps().map((s) => s.text);
    expect(stepList.children.some((c) => c.className === STEP_DONE_CLASS)).toBe(false);
    arriveAt(game, page);
    const items = stepList.children;
    const last = items[items.length - 1]!;
    expect(last.className).toBe(STEP_DONE_CLASS);
    expect(last.textContent).toBe(`${plain[plain.length - 1]} ${voice.stepDoneMark()}`);
    for (const item of items.slice(0, -1)) {
      expect(item.className).toBe("");
      expect(item.textContent).not.toContain(voice.stepDoneMark());
    }
  });

  it("clears the mark when a new destination is chosen", () => {
    const { game, page, stepList, guidanceNode } = setup();
    page.show(game.chooseDestination("pharmacy"));
    arriveAt(game, page);
    page.show(game.chooseDestination("waiting-north"));
    expect(game.getArrivalName()).toBeUndefined();
    expect(stepList.children.some((c) => c.className === STEP_DONE_CLASS)).toBe(false);
    expect(guidanceNode.textContent).not.toContain("You have arrived");
  });
});

describe("no game parts", () => {
  const FORBIDDEN = /timer|stopwatch|score|speed|odometer|mission|car-marker|carMarker|result-panel|resultPanel|countdown/i;

  function listFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full) : [full];
    });
  }

  it("index.html has no timer, score, speed, car or result element", () => {
    const html = readFileSync(join(ROOT, "index.html"), "utf8");
    expect(html.match(FORBIDDEN)).toBeNull();
  });

  it("no source file other than voice.ts names a game part", () => {
    const src = join(ROOT, "src");
    const offenders: string[] = [];
    for (const file of listFiles(src)) {
      const rel = relative(src, file).split("\\").join("/");
      if (rel === "voice.ts") continue;
      const found = readFileSync(file, "utf8").match(FORBIDDEN);
      if (found !== null) offenders.push(`${rel}: ${found[0]}`);
    }
    expect(offenders).toEqual([]);
  });

  it("the voice lines carry no game wording", () => {
    const lines = [voice.arrived("Pharmacy"), voice.stepDoneMark(), voice.rerouteNotice()];
    for (const line of lines) expect(line.match(FORBIDDEN)).toBeNull();
  });

  it("the page after a started game has no such element in the fake step list or guidance", () => {
    const { game, page, stepList, guidanceNode } = setup();
    page.show(game.chooseDestination("pharmacy"));
    arriveAt(game, page);
    const text = [guidanceNode.textContent, ...stepList.children.map((c) => c.textContent)].join(" ");
    expect(text.match(FORBIDDEN)).toBeNull();
  });
});

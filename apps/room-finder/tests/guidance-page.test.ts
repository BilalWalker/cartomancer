// Guidance block and Step_List display with a fake page and the real map.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ChooserDocument, ChooserNode } from "../src/chooser/chooser-view.js";
import { wireChoosing } from "../src/choosing-page.js";
import { Game } from "../src/game.js";
import { wireGuidance } from "../src/guidance-page.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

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
  const liveRegion = { textContent: "" as string | null };
  const guidance = wireGuidance({ game, container: guidanceNode });
  const page = wireChoosing({
    doc,
    game,
    choosers: new FakeNode("section"),
    stepList,
    liveRegion,
    nowMs: () => 100,
    guidance,
  });
  const texts = (): Array<string | null> => stepList.children.map((c) => c.textContent);
  return { game, guidance, guidanceNode, stepList, liveRegion, page, texts };
}

describe("guidance block", () => {
  it("holds the engine sentence unchanged, with the distance left, in one text", () => {
    const { game, page, guidanceNode } = setup();
    page.show(game.chooseDestination("waiting-north"));
    const sentence = game.getEngine()!.getGuidanceSentence();
    const left = Math.round(game.getDistanceLeft()!);
    expect(guidanceNode.textContent).toBe(`${sentence}. ${voice.distanceLeftLine(left)}`);
    expect(guidanceNode.textContent).toContain(` ${voice.DISTANCE_UNIT_LABEL}`);
  });

  it("shows the engine's no-route sentence before any destination", () => {
    const { game, guidance, guidanceNode } = setup();
    guidance.refresh();
    expect(guidanceNode.textContent).toBe(game.getEngine()!.getGuidanceSentence());
  });

  it("writes only when the text changed", () => {
    const { game, page, guidance } = setup();
    page.show(game.chooseDestination("waiting-north"));
    expect(guidance.refresh()).toBe(false);
    game.step("forward", 200);
    expect(guidance.refresh()).toBe(true);
    expect(guidance.refresh()).toBe(false);
  });

  it("shows no distance line when there is no route", () => {
    const { game, page, guidanceNode } = setup();
    page.show(game.chooseDestination("waiting-north"));
    page.show(game.chooseDestination("entrance"));
    expect(guidanceNode.textContent).toBe(game.getEngine()!.getGuidanceSentence());
    expect(guidanceNode.textContent).not.toContain("left to walk");
  });
});

describe("Step_List display", () => {
  it("lists the Steps as items in the order the Game gives them", () => {
    const { game, page, stepList, texts } = setup();
    page.show(game.chooseDestination("waiting-north"));
    expect(stepList.children.every((c) => c.tag === "li")).toBe(true);
    expect(texts()).toEqual(game.getSteps().map((s) => s.text));
    expect(texts().length).toBeGreaterThan(0);
  });

  it("replaces the list and announces it for a new Destination", () => {
    const { game, page, texts, liveRegion } = setup();
    page.show(game.chooseDestination("waiting-north"));
    const before = texts();
    page.show(game.chooseDestination("pharmacy"));
    expect(texts()).not.toEqual(before);
    expect(texts()).toEqual(game.getSteps().map((s) => s.text));
    expect(liveRegion.textContent).toContain(voice.stepsReplaced(texts().length));
  });

  it("replaces the list and announces it on a reroute", () => {
    const { game, page, texts, liveRegion } = setup();
    page.show(game.chooseDestination("pharmacy"));
    const before = texts();
    // A reroute outcome carries new Steps and the reroute line.
    const other = game.chooseDestination("waiting-north").steps;
    page.show({ message: voice.rerouteNotice(), steps: other, routeFound: true });
    expect(texts()).toEqual(other.map((s) => s.text));
    expect(texts()).not.toEqual(before);
    expect(liveRegion.textContent).toBe(
      `${voice.rerouteNotice()} ${voice.stepsReplaced(other.length)}`,
    );
  });

  it("leaves the Live_Region alone when the same Steps are shown again", () => {
    const { game, page, liveRegion } = setup();
    page.show(game.chooseDestination("waiting-north"));
    liveRegion.textContent = "kept";
    page.show({ message: "", steps: game.getSteps(), routeFound: true });
    expect(liveRegion.textContent).toBe("kept");
  });
});

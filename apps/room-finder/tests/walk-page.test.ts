// The button that walks the route, and the marks on the Steps while walking.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ControlNode } from "../src/control-dom.js";
import type { MoveOutcome } from "../src/game.js";
import { Game } from "../src/game.js";
import { STEP_DONE_CLASS, STEP_MARK_ATTRIBUTE, STEP_STATE_ATTRIBUTE, wireGuidance } from "../src/guidance-page.js";
import { createRouteWalker } from "../src/route-walker.js";
import { wireWalk } from "../src/walk-page.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

class FakeNode {
  textContent: string | null = "";
  hidden = false;
  id = "";
  className = "";
  type = "";
  attributes = new Map<string, string>();
  children: FakeNode[] = [];
  handlers = new Map<string, () => void>();
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: ControlNode[]): void {
    this.children.push(...(children as unknown as FakeNode[]));
  }
  addEventListener(type: string, handler: () => void): void {
    this.handlers.set(type, handler);
  }
  click(): void {
    this.handlers.get("click")?.();
  }
}

function setup(options: { reduced?: boolean; destination?: string } = {}) {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  if (options.destination !== undefined) game.chooseDestination(options.destination);
  const walker = createRouteWalker(game);
  const container = new FakeNode("section");
  const liveRegion = { textContent: "" as string | null };
  const shown: MoveOutcome[] = [];
  let now = 1000;
  const page = wireWalk({
    doc: { createElement: (tag) => new FakeNode(tag) as unknown as ControlNode },
    container: container as unknown as ControlNode,
    walker,
    liveRegion,
    destinationName: () => game.getDestinationName(),
    reducedMotion: () => options.reduced === true,
    nowMs: () => (now += 10),
    show: (outcome) => shown.push(outcome),
  });
  const button = page.button as unknown as FakeNode;
  return { game, walker, container, liveRegion, shown, page, button };
}

describe("walk button", () => {
  it("is a real button with a help line, off at first", () => {
    const s = setup({ destination: "pharmacy" });
    expect(s.button.tag).toBe("button");
    expect(s.button.type).toBe("button");
    expect(s.button.textContent).toBe(voice.walkRouteLabel(false, false));
    expect(s.button.attributes.get("aria-pressed")).toBe("false");
    const help = s.container.children.find((c) => c.id === "walk-route-help")!;
    expect(help.textContent).toBe(voice.walkRouteHelp(false));
    expect(s.button.attributes.get("aria-describedby")).toBe("walk-route-help");
  });

  it("starts the walk, says so with the Room name, and becomes a stop button", () => {
    const s = setup({ destination: "pharmacy" });
    s.button.click();
    expect(s.walker.isWalking()).toBe(true);
    expect(s.liveRegion.textContent).toBe(voice.walkStarted("Pharmacy"));
    expect(s.button.textContent).toBe(voice.walkRouteLabel(true, false));
    expect(s.button.attributes.get("aria-pressed")).toBe("true");
    s.button.click();
    expect(s.walker.isWalking()).toBe(false);
    expect(s.liveRegion.textContent).toBe(voice.walkStopped());
    expect(s.button.attributes.get("aria-pressed")).toBe("false");
  });

  it("says that there is no route when there is none", () => {
    const s = setup();
    s.button.click();
    expect(s.walker.isWalking()).toBe(false);
    expect(s.liveRegion.textContent).toBe(voice.walkNoRoute());
  });

  it("goes back to its first label when the walker has arrived by itself", () => {
    const s = setup({ destination: "reception" });
    s.button.click();
    let now = 5000;
    while (s.walker.isWalking()) s.walker.tick(100, (now += 100));
    s.page.refresh();
    expect(s.button.textContent).toBe(voice.walkRouteLabel(false, false));
    expect(s.button.attributes.get("aria-pressed")).toBe("false");
  });

  it("with reduced motion, glides nowhere: each press goes to the next turn at once", () => {
    const s = setup({ reduced: true, destination: "pharmacy" });
    expect(s.button.textContent).toBe(voice.walkRouteLabel(false, true));
    expect(s.button.attributes.has("aria-pressed")).toBe(false);
    const before = s.game.getDistanceLeft()!;
    s.button.click();
    expect(s.walker.isWalking()).toBe(false);
    expect(s.shown).toHaveLength(1);
    expect(s.game.getDistanceLeft()!).toBeLessThan(before);
    expect(s.game.getCurrentStepIndex()).toBe(1);
  });
});

describe("marks on the Steps", () => {
  function listSetup() {
    const game = new Game({ mapText: clinicText });
    game.start(0);
    // From Exam Room 1 the way to the Pharmacy has two turns: three Steps.
    game.chooseStart("exam-1", 10);
    game.chooseDestination("pharmacy");
    const items = game.getSteps().map((step) => {
      const node = new FakeNode("li");
      node.textContent = step.text;
      return node;
    });
    const guidance = wireGuidance({ game, container: { textContent: "" }, stepList: { children: items } });
    const walker = createRouteWalker(game);
    const states = () => items.map((item) => item.attributes.get(STEP_STATE_ATTRIBUTE) ?? "ahead");
    return { game, items, guidance, walker, states, plain: game.getSteps().map((step) => step.text) };
  }

  it("marks the first Step as the one in use, in words, and leaves its text alone", () => {
    const s = listSetup();
    s.guidance.refresh();
    expect(s.states()).toEqual(["now", "ahead", "ahead"]);
    expect(s.items[0]!.attributes.get(STEP_MARK_ATTRIBUTE)).toBe(voice.stepNowMark());
    expect(s.items[0]!.attributes.get("aria-current")).toBe("step");
    expect(s.items.map((item) => item.textContent)).toEqual(s.plain);
  });

  it("moves the mark on at a turn and marks the Step behind as walked", () => {
    const s = listSetup();
    s.guidance.refresh();
    s.walker.walkToNextTurn(2000);
    s.guidance.refresh();
    expect(s.states()).toEqual(["walked", "now", "ahead"]);
    expect(s.items[0]!.attributes.get(STEP_MARK_ATTRIBUTE)).toBe(voice.stepWalkedMark());
    expect(s.items[0]!.attributes.get("aria-current")).toBe("false");
    expect(s.items.map((item) => item.textContent)).toEqual(s.plain);
  });

  it("on arrival marks the last Step done as before and the others walked", () => {
    const s = listSetup();
    let now = 2000;
    while (s.walker.canWalk()) s.walker.walkToNextTurn((now += 10));
    s.guidance.refresh();
    expect(s.states()).toEqual(["walked", "walked", "done"]);
    expect(s.items[2]!.className).toBe(STEP_DONE_CLASS);
    expect(s.items[2]!.textContent).toBe(`${s.plain[2]} ${voice.stepDoneMark()}`);
    expect(s.items[2]!.attributes.get(STEP_MARK_ATTRIBUTE)).toBe("");
    expect(s.items[0]!.className).toBe("");
  });

  it("writes a Step only when its state changes", () => {
    const s = listSetup();
    s.guidance.refresh();
    let writes = 0;
    for (const item of s.items) {
      const set = item.setAttribute.bind(item);
      item.setAttribute = (name, value) => {
        writes += 1;
        set(name, value);
      };
    }
    s.guidance.refresh();
    s.guidance.refresh();
    expect(writes).toBe(0);
  });
});

describe("walk button with nothing to walk, and at arrival", () => {
  it("is marked as off with no route, says why in its help line, and still answers a press", () => {
    const s = setup();
    expect(s.button.attributes.get("aria-disabled")).toBe("true");
    const help = s.container.children.find((c) => c.id === "walk-route-help")!;
    expect(help.textContent).toBe(voice.walkNoRoute());
    // Not the disabled property: the button keeps the focus and the press.
    expect((s.button as unknown as { disabled?: boolean }).disabled).toBeUndefined();
    s.button.click();
    expect(s.liveRegion.textContent).toBe(voice.walkNoRoute());
  });

  it("is on with a route and keeps the walking help line", () => {
    const s = setup({ destination: "pharmacy" });
    expect(s.button.attributes.get("aria-disabled")).toBe("false");
    const help = s.container.children.find((c) => c.id === "walk-route-help")!;
    expect(help.textContent).toBe(voice.walkRouteHelp(false));
    s.button.click();
    expect(s.button.attributes.get("aria-disabled")).toBe("false");
  });

  it("is not shown once the visitor has arrived, and comes back for the next route", () => {
    const game = new Game({ mapText: clinicText });
    game.start(0);
    let there = false;
    const container = new FakeNode("section");
    const page = wireWalk({
      doc: { createElement: (tag) => new FakeNode(tag) as unknown as ControlNode },
      container: container as unknown as ControlNode,
      walker: createRouteWalker(game),
      liveRegion: { textContent: "" },
      destinationName: () => undefined,
      reducedMotion: () => false,
      nowMs: () => 0,
      show: () => undefined,
      arrived: () => there,
    });
    const button = page.button as unknown as FakeNode;
    const help = container.children.find((c) => c.id === "walk-route-help")!;
    expect(button.hidden).toBe(false);
    there = true;
    page.refresh();
    expect(button.hidden).toBe(true);
    expect(help.hidden).toBe(true);
    there = false;
    page.refresh();
    expect(button.hidden).toBe(false);
    expect(help.hidden).toBe(false);
  });
});


// The position controls and the link controls on a fake document, with the
// real clinic map and the real Game.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ControlDocument, ControlEvent, ControlNode } from "../src/control-dom.js";
import { Game } from "../src/game.js";
import { wireLinkControls } from "../src/link-page.js";
import type { ClipboardLike } from "../src/link-page.js";
import { wireMoving } from "../src/moving-page.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

class FakeControl implements ControlNode {
  textContent: string | null = "";
  hidden = false;
  id = "";
  className = "";
  value = "";
  type = "";
  htmlFor = "";
  disabled = false;
  readOnly = false;
  selected = false;
  attributes = new Map<string, string>();
  children: FakeControl[] = [];
  handlers = new Map<string, Array<(event: ControlEvent) => void>>();
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: ControlNode[]): void {
    this.children.push(...(children as FakeControl[]));
  }
  addEventListener(type: string, handler: (event: ControlEvent) => void): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }
  select(): void {
    this.selected = true;
  }
  fire(type: string, event: ControlEvent = {}): void {
    for (const handler of this.handlers.get(type) ?? []) handler(event);
  }
  button(text: string): FakeControl {
    return this.children.find((c) => c.tag === "button" && c.textContent === text)!;
  }
}

const doc: ControlDocument = { createElement: (tag) => new FakeControl(tag) };

function startedGame(): Game {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  return game;
}

function movingSetup() {
  const game = startedGame();
  const container = new FakeControl("section");
  const shown: string[] = [];
  const times: number[] = [];
  let now = 1000;
  const page = wireMoving({
    doc,
    game,
    container,
    nowMs: () => {
      now += 50;
      times.push(now);
      return now;
    },
    show: (outcome) => shown.push(outcome.message),
  });
  return {
    game,
    container,
    page: { group: page.group as FakeControl, moveHere: page.moveHere as FakeControl },
    shown,
    times,
    group: page.group as FakeControl,
  };
}

describe("position controls", () => {
  it("builds the four step buttons with the required labels and the toggle", () => {
    const { group, page } = movingSetup();
    expect(group.children.map((b) => b.textContent)).toEqual([
      "Step forward",
      "Step back",
      "Step left",
      "Step right",
    ]);
    expect(group.attributes.get("tabindex")).toBe("0");
    expect(group.attributes.get("aria-label")).toBe(voice.positionControlLabel());
    expect(page.moveHere.textContent).toBe("Move me here");
    expect(page.moveHere.attributes.get("aria-pressed")).toBe("false");
  });

  it("a step button and the matching arrow key make the same step", () => {
    const viaButton = movingSetup();
    const viaKey = movingSetup();
    viaButton.group.button("Step forward").fire("click");
    let prevented = false;
    viaKey.group.fire("keydown", { key: "ArrowUp", preventDefault: () => (prevented = true) });
    expect(prevented).toBe(true);
    expect(viaKey.game.getEngine()!.getPosition()).toEqual(viaButton.game.getEngine()!.getPosition());
    expect(viaKey.game.getEngine()!.getPosition()!.y).toBeLessThan(42.75);
  });

  it("every arrow key maps to its own direction and other keys do nothing", () => {
    const { group, game } = movingSetup();
    const engine = game.getEngine()!;
    group.fire("keydown", { key: "a" });
    expect(engine.getPosition()).toMatchObject({ x: 30, y: 42.75 });
    group.fire("keydown", { key: "ArrowUp" });
    const afterUp = engine.getPosition()!;
    group.fire("keydown", { key: "ArrowDown" });
    expect(engine.getPosition()!.y).toBeGreaterThan(afterUp.y);
  });

  it("the time of every step comes from the caller's clock", () => {
    const { group, times } = movingSetup();
    group.fire("keydown", { key: "ArrowUp" });
    group.button("Step forward").fire("click");
    expect(times).toEqual([1050, 1100]);
  });

  it("the toggle turns the tap placement on and off", () => {
    const { page, game } = movingSetup();
    page.moveHere.fire("click");
    expect(game.isPlaceMode()).toBe(true);
    expect(page.moveHere.attributes.get("aria-pressed")).toBe("true");
    page.moveHere.fire("click");
    expect(game.isPlaceMode()).toBe(false);
    expect(page.moveHere.attributes.get("aria-pressed")).toBe("false");
  });

  it("shows the reroute line through the page when a step leaves the route", () => {
    const { group, game, shown } = movingSetup();
    game.chooseDestination("office-billing");
    // Walk up the corridor past the junction, then keep going the wrong way.
    for (let i = 0; i < 80; i += 1) group.button("Step forward").fire("click");
    // Standing still off the route: the frame loop keeps feeding the position.
    for (let i = 0; i < 5; i += 1) {
      const outcome = game.frame(10_000 + i * 600);
      if (outcome.changed) shown.push(outcome.message);
    }
    expect(shown.filter((line) => line === voice.rerouteNotice())).toHaveLength(1);
  });
});

function linkSetup(clipboard: ClipboardLike | undefined) {
  const game = startedGame();
  const container = new FakeControl("section");
  const liveRegion = { textContent: "" as string | null };
  const page = wireLinkControls({
    doc,
    game,
    container,
    liveRegion,
    origin: () => "https://example.test/rf/",
    clipboard,
  });
  return { game, container, liveRegion, page, field: page.field as FakeControl, button: page.button as FakeControl };
}

describe("link controls", () => {
  it("has a labelled read-only field and a Copy link button, disabled until there is a link", () => {
    const { container, field, button } = linkSetup(undefined);
    expect(container.children.map((c) => c.textContent)).toEqual([
      voice.linkFieldLabel(),
      "",
      "Copy link",
    ]);
    expect(field.readOnly).toBe(true);
    expect(button.disabled).toBe(true);
  });

  it("refresh shows the link for the chosen route", () => {
    const { game, page, field, button } = linkSetup(undefined);
    game.chooseDestination("exam-3");
    expect(page.refresh()).toBe("https://example.test/rf/#from=entrance&to=exam-3");
    expect(field.value).toBe("https://example.test/rf/#from=entrance&to=exam-3");
    expect(button.disabled).toBe(false);
  });

  it("copies with the clipboard and says so", async () => {
    const written: string[] = [];
    const { game, page, liveRegion } = linkSetup({
      writeText: (text) => {
        written.push(text);
        return Promise.resolve();
      },
    });
    game.chooseDestination("exam-3");
    page.refresh();
    await page.copy();
    expect(written).toEqual(["https://example.test/rf/#from=entrance&to=exam-3"]);
    expect(liveRegion.textContent).toBe(voice.routeLinkCopied());
  });

  it("selects the field and says to copy by hand when the clipboard refuses", async () => {
    const { game, page, liveRegion, field } = linkSetup({ writeText: () => Promise.reject(new Error("no")) });
    game.chooseDestination("exam-3");
    page.refresh();
    await page.copy();
    expect(field.selected).toBe(true);
    expect(liveRegion.textContent).toBe(voice.copyByHand());
  });

  it("selects the field and says to copy by hand when there is no clipboard", async () => {
    const { game, page, liveRegion, field } = linkSetup(undefined);
    game.chooseDestination("exam-3");
    page.refresh();
    await page.copy();
    expect(field.selected).toBe(true);
    expect(liveRegion.textContent).toBe(voice.copyByHand());
  });

  it("the click on the button copies", async () => {
    const written: string[] = [];
    const { game, page, button } = linkSetup({
      writeText: (text) => {
        written.push(text);
        return Promise.resolve();
      },
    });
    game.chooseDestination("exam-3");
    page.refresh();
    button.fire("click");
    await Promise.resolve();
    expect(written).toHaveLength(1);
  });
});

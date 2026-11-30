// Every failure path in one place. Each case checks the plain voice-layer
// message, that nothing wrong is drawn or kept, and that the Choosers and
// the Step_List still work afterwards. Real map and Game, fake page and
// fake kit mount; no browser.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { EngineError, ImageEntry, Position, mountFullMap } from "@kit/index.js";
import type { ChooserDocument, ChooserNode } from "../src/chooser/chooser-view.js";
import { wireChoosing } from "../src/choosing-page.js";
import type { ControlDocument, ControlEvent, ControlNode } from "../src/control-dom.js";
import { mountFloorView } from "../src/floor-view.js";
import { Game } from "../src/game.js";
import { wireLinkControls } from "../src/link-page.js";
import { wireMoving } from "../src/moving-page.js";
import { fillShell, showPageError, SHELL_IDS } from "../src/page-shell.js";
import type { ShellElement } from "../src/page-shell.js";
import { FLOOR_PLAN_REF } from "../src/map/clinic-layout.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

// One fake element that satisfies both the Chooser and the control shapes.
class FakeNode implements ChooserNode, ControlNode {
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
  children: FakeNode[] = [];
  handlers = new Map<string, Array<(event: ControlEvent) => void>>();
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: Array<ChooserNode | ControlNode>): void {
    this.children.push(...(children as FakeNode[]));
  }
  replaceChildren(...children: ChooserNode[]): void {
    this.children = children as FakeNode[];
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
  find(tag: string): FakeNode[] {
    return [
      ...(this.tag === tag ? [this] : []),
      ...this.children.flatMap((child) => child.find(tag)),
    ];
  }
}

const doc: ChooserDocument & ControlDocument = { createElement: (tag) => new FakeNode(tag) };

/** A Live_Region that remembers every line written to it. */
function recordingRegion() {
  const lines: string[] = [];
  return {
    lines,
    set textContent(value: string | null) {
      lines.push(value ?? "");
    },
    get textContent(): string | null {
      return lines.at(-1) ?? "";
    },
  };
}

/** An engine that can be told to refuse the next positions with a given message. */
class RefusingEngine extends Engine {
  refuseWith: string | undefined;
  override feedPosition(position: Position, timestampMs: number): EngineError | undefined {
    if (this.refuseWith !== undefined) return { message: this.refuseWith, field: "position.x" };
    return super.feedPosition(position, timestampMs);
  }
}

function islandText(): string {
  const copy = JSON.parse(clinicText) as { nodes: unknown[]; roads: unknown[]; places: unknown[] };
  copy.nodes.push({ id: "island-a", x: 20, y: 20 }, { id: "island-b", x: 60, y: 20 });
  copy.roads.push({
    id: "island-road",
    fromNodeId: "island-a",
    toNodeId: "island-b",
    width: 6,
    kind: "corridor",
  });
  copy.places.push({ id: "island-room", name: "Island Room", category: "exam", x: 40, y: 20 });
  return JSON.stringify(copy);
}

function setup(game: Game) {
  expect(game.start(0).ok).toBe(true);
  const choosers = new FakeNode("section");
  const stepList = new FakeNode("ol");
  const liveRegion = recordingRegion();
  let now = 100;
  const page = wireChoosing({ doc, game, choosers, stepList, liveRegion, nowMs: () => (now += 1) });
  const pick = (kind: "start" | "destination", roomId: string): void => {
    choosers
      .find("div")[kind === "start" ? 0 : 1]!
      .find("button")
      .find((b) => b.attributes.get("data-room-id") === roomId)!
      .fire("click");
  };
  const stepTexts = (): Array<string | null> => stepList.find("li").map((i) => i.textContent);
  return { game, choosers, stepList, liveRegion, page, pick, stepTexts };
}

/** Pick a good destination and expect the Step_List to fill. */
function expectChoosingWorks(s: ReturnType<typeof setup>): void {
  s.pick("destination", "waiting-north");
  expect(s.stepTexts().length).toBeGreaterThan(0);
  expect(s.stepTexts()).toEqual(s.game.getSteps().map((step) => step.text));
}

describe("map load error", () => {
  it.each([
    ["text that is not JSON", "not json"],
    ["a wrong format version", JSON.stringify({ ...(JSON.parse(clinicText) as object), formatVersion: 999 })],
  ])("%s: plain message, nothing built, no half-loaded map", (_name, text) => {
    const game = new Game({ mapText: text });
    const result = game.start(0);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message.startsWith("The floor map did not open.")).toBe(true);
    expect(result.message.endsWith("Reload the page to try again.")).toBe(true);
    expect(game.getRooms()).toEqual([]);
    expect(game.getEngine()).toBeUndefined();
    expect(game.getSteps()).toEqual([]);
    expect(game.getStartRoomId()).toBeUndefined();
    // Moving and choosing do nothing wrong on an unloaded map.
    expect(game.step("forward", 1)).toMatchObject({ changed: false, message: "", routeFound: false });
    expect(game.chooseDestination("waiting-north").routeFound).toBe(false);
  });

  it("the page shows the message in the alert landmark", () => {
    const elements = new Map<string, ShellElement>();
    const get = (id: string): ShellElement => {
      if (!elements.has(id)) elements.set(id, { textContent: "", hidden: true });
      return elements.get(id)!;
    };
    const shell = { title: "", getElementById: (id: string) => get(id) };
    fillShell(shell);
    const message = new Game({ mapText: "not json" }).start(0);
    expect(message.ok).toBe(false);
    if (message.ok) return;
    showPageError(shell, message.message);
    expect(get(SHELL_IDS.error)).toMatchObject({ textContent: message.message, hidden: false });
  });
});

describe("NoWayResult", () => {
  it("says the reason in the voice layer, keeps no route or Steps, and choosing still works", () => {
    const s = setup(new Game({ mapText: islandText() }));
    s.pick("destination", "waiting-north");
    expect(s.stepTexts().length).toBeGreaterThan(0);
    s.pick("destination", "island-room");
    const result = s.game.getEngine()!.getLastNoWayResult()!;
    expect(s.liveRegion.textContent).toBe(voice.noWay(result.reason, result.message));
    expect(s.stepTexts()).toEqual([]);
    expect(s.game.getEngine()!.getRoute()).toBeUndefined();
    expect(s.game.currentRouteLink("https://example.test/")).toBe(
      "https://example.test/#from=entrance&to=island-room",
    );
    expectChoosingWorks(s);
  });
});

describe("ViewError and missing picture", () => {
  function fakeMount(result: unknown) {
    const calls: Array<{ images: Record<string, ImageEntry> }> = [];
    const mount = ((_c: unknown, _e: unknown, options: { images: Record<string, ImageEntry> }) => {
      calls.push({ images: options.images });
      return result;
    }) as unknown as typeof mountFullMap;
    return { mount, calls };
  }
  const base = (game: Game, shown: string[], mount: typeof mountFullMap, loadPicture: () => Promise<ImageEntry>) => ({
    engine: game.getEngine()!,
    canvas: {} as HTMLCanvasElement,
    liveRegion: {} as HTMLElement,
    loadPicture,
    show: (text: string) => shown.push(text),
    watchResize: () => undefined,
    mount,
  });

  it("a ViewError is told once in the voice layer, no handle, and the Choosers still work", async () => {
    const s = setup(new Game({ mapText: clinicText }));
    const shown: string[] = [];
    const fake = fakeMount({ message: "The canvas already has a view.", field: "canvas" });
    const view = await mountFloorView(
      base(s.game, shown, fake.mount, () => Promise.resolve({} as ImageEntry)),
    );
    expect(view.handle).toBeUndefined();
    expect(shown).toEqual([voice.viewError("The canvas already has a view.")]);
    expectChoosingWorks(s);
  });

  it("a missing picture is told, the view mounts without it, and routes still work", async () => {
    const s = setup(new Game({ mapText: clinicText }));
    const shown: string[] = [];
    const fake = fakeMount({ fit: () => undefined, resize: () => undefined });
    const view = await mountFloorView({
      ...base(s.game, shown, fake.mount, () => Promise.reject(new Error("gone"))),
      onSelect: s.page.onSelect,
    });
    expect(shown).toEqual([voice.pictureMissing()]);
    expect(view.pictureLoaded).toBe(false);
    expect(view.handle).toBeDefined();
    // Nothing is drawn from a picture that did not load.
    expect(fake.calls[0]!.images[FLOOR_PLAN_REF]).toBeUndefined();
    expect(Object.keys(fake.calls[0]!.images)).toEqual([]);
    expectChoosingWorks(s);
  });
});

describe("unknown place in a link", () => {
  it("tells the unknown id, makes no route to it, and the Choosers and Step_List still work", () => {
    const s = setup(new Game({ mapText: clinicText }));
    const outcome = s.game.applyRouteLink("#from=reception&to=no-such-room", 0);
    s.page.show(outcome);
    expect(s.liveRegion.textContent).toContain(voice.unknownPlace("no-such-room"));
    expect(outcome.routeFound).toBe(false);
    expect(s.game.getEngine()!.getRoute()).toBeUndefined();
    expect(s.stepTexts()).toEqual([]);
    expect(s.game.getDestinationRoomId()).toBeUndefined();
    expectChoosingWorks(s);
  });

  it("a malformed link gives the plain incomplete-link line and changes nothing", () => {
    const s = setup(new Game({ mapText: clinicText }));
    s.pick("destination", "exam-1");
    const before = s.stepTexts();
    s.page.show(s.game.applyRouteLink("#nonsense", 0));
    expect(s.liveRegion.textContent).toBe(voice.routeLinkIncomplete());
    expect(s.stepTexts()).toEqual(before);
    expectChoosingWorks(s);
  });
});

describe("clipboard failure", () => {
  function linkSetup(clipboard: { writeText(text: string): Promise<void> } | undefined) {
    const s = setup(new Game({ mapText: clinicText }));
    const container = new FakeNode("section");
    const liveRegion = recordingRegion();
    const page = wireLinkControls({
      doc,
      game: s.game,
      container,
      liveRegion,
      origin: () => "https://example.test/rf/",
      clipboard,
    });
    s.pick("destination", "exam-3");
    page.refresh();
    return { s, page, liveRegion, field: page.field as FakeNode };
  }

  it("a refused write selects the link and says to copy by hand", async () => {
    const { s, page, liveRegion, field } = linkSetup({ writeText: () => Promise.reject(new Error("no")) });
    await page.copy();
    expect(liveRegion.textContent).toBe(voice.copyByHand());
    expect(field.selected).toBe(true);
    expect(field.value).toBe("https://example.test/rf/#from=entrance&to=exam-3");
    expect(s.stepTexts().length).toBeGreaterThan(0);
    expectChoosingWorks(s);
  });

  it("a browser with no clipboard gives the same line", async () => {
    const { s, page, liveRegion, field } = linkSetup(undefined);
    await page.copy();
    expect(liveRegion.textContent).toBe(voice.copyByHand());
    expect(field.selected).toBe(true);
    expectChoosingWorks(s);
  });
});

describe("EngineError from feedPosition", () => {
  function refusingSetup() {
    const engine = new RefusingEngine({ distanceUnitLabel: voice.DISTANCE_UNIT_LABEL });
    const s = setup(new Game({ mapText: clinicText, engine }));
    // The moving controls, shown the way main.ts does.
    const container = new FakeNode("section");
    const wired = wireMoving({
      doc,
      game: s.game,
      container,
      nowMs: () => 5000,
      show: (outcome) => s.page.show(outcome),
    });
    // One frame of main.ts: feed again, show only what changed.
    const frame = (nowMs: number): void => {
      const outcome = s.game.frame(nowMs);
      if (outcome.changed) s.page.show(outcome);
    };
    return { engine, s, frame, group: wired.group as FakeNode };
  }

  it("is told once per message while the same refusal repeats every frame, without a crash", () => {
    const { engine, s, frame } = refusingSetup();
    s.pick("destination", "waiting-north");
    const stepsBefore = s.stepTexts();
    const writesBefore = s.liveRegion.lines.length;
    engine.refuseWith = "position.x must be a finite number";
    for (let i = 0; i < 20; i += 1) frame(1000 + i * 16);
    const told = s.liveRegion.lines.slice(writesBefore);
    expect(told).toEqual([voice.moveProblem("position.x must be a finite number")]);
    // Nothing wrong is drawn: the route and the Steps stand as they were.
    expect(s.stepTexts()).toEqual(stepsBefore);
    expect(s.game.getEngine()!.getRoute()).toBeDefined();
  });

  it("a different message is told again, and the same one again after a good position", () => {
    const { engine, s, frame } = refusingSetup();
    const writesBefore = s.liveRegion.lines.length;
    engine.refuseWith = "first problem";
    frame(1000);
    frame(1016);
    engine.refuseWith = "second problem";
    frame(1032);
    frame(1048);
    engine.refuseWith = undefined;
    frame(1064);
    engine.refuseWith = "first problem";
    frame(1080);
    expect(s.liveRegion.lines.slice(writesBefore)).toEqual([
      voice.moveProblem("first problem"),
      voice.moveProblem("second problem"),
      voice.moveProblem("first problem"),
    ]);
  });

  it("a refused step button press is told once and the Choosers and Step_List keep working", () => {
    const { engine, s, group } = refusingSetup();
    engine.refuseWith = "position.y must be a finite number";
    const writesBefore = s.liveRegion.lines.length;
    group.fire("keydown", { key: "ArrowUp" });
    group.fire("keydown", { key: "ArrowUp" });
    expect(s.liveRegion.lines.slice(writesBefore)).toEqual([
      voice.moveProblem("position.y must be a finite number"),
    ]);
    engine.refuseWith = undefined;
    expectChoosingWorks(s);
  });
});

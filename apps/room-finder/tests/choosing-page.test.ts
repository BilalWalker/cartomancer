// The page wiring with the real map, a fake document and a fake kit mount.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { FullMapSelection, mountFullMap } from "@kit/index.js";
import type { ChooserDocument, ChooserNode } from "../src/chooser/chooser-view.js";
import { wireChoosing } from "../src/choosing-page.js";
import { mountFloorView } from "../src/floor-view.js";
import { Game } from "../src/game.js";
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
  attributes = new Map<string, string>();
  children: FakeNode[] = [];
  handlers = new Map<string, Array<() => void>>();
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: ChooserNode[]): void {
    this.children.push(...(children as FakeNode[]));
  }
  replaceChildren(...children: ChooserNode[]): void {
    this.children = children as FakeNode[];
  }
  addEventListener(type: string, handler: () => void): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }
  fire(type: string): void {
    for (const handler of this.handlers.get(type) ?? []) handler();
  }
  find(tag: string): FakeNode[] {
    return [
      ...(this.tag === tag ? [this] : []),
      ...this.children.flatMap((child) => child.find(tag)),
    ];
  }
}

const doc: ChooserDocument = { createElement: (tag) => new FakeNode(tag) };

function setup() {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  const choosers = new FakeNode("section");
  const stepList = new FakeNode("ol");
  const liveRegion = { textContent: "" as string | null };
  let now = 100;
  const page = wireChoosing({
    doc,
    game,
    choosers,
    stepList,
    liveRegion,
    nowMs: () => (now += 1),
  });
  const buttonFor = (kind: "start" | "destination", roomId: string): FakeNode =>
    choosers
      .find("div")[kind === "start" ? 0 : 1]!
      .find("button")
      .find((b) => b.attributes.get("data-room-id") === roomId)!;
  return { game, choosers, stepList, liveRegion, page, buttonFor };
}

describe("choosers on the page", () => {
  it("builds the two Choosers with the required labels", () => {
    const { choosers } = setup();
    expect(choosers.find("label").map((l) => l.textContent)).toEqual(["I am at", "I want to go to"]);
  });

  it("shows the default Start_Spot as the chosen 'I am at' Room", () => {
    const { buttonFor, page } = setup();
    expect(page.startChooser.getChosen()).toBe("entrance");
    expect(buttonFor("start", "entrance").attributes.get("aria-pressed")).toBe("true");
    expect(page.destinationChooser.getChosen()).toBeUndefined();
  });

  it("picking a destination fills the Step_List and the Live_Region", () => {
    const { buttonFor, stepList, liveRegion, game } = setup();
    buttonFor("destination", "waiting-north").fire("click");
    const items = stepList.find("li");
    expect(items.length).toBe(game.getSteps().length);
    expect(items.map((i) => i.textContent)).toEqual(game.getSteps().map((s) => s.text));
    expect(liveRegion.textContent).toBe(
      `${voice.destinationSetTo("North Waiting Area")} ${voice.stepsReplaced(items.length)}`,
    );
  });

  it("picking a start moves the position and replaces the Steps", () => {
    const { buttonFor, stepList, game } = setup();
    buttonFor("destination", "waiting-north").fire("click");
    const before = stepList.find("li").map((i) => i.textContent);
    buttonFor("start", "reception").fire("click");
    expect(game.getEngine()!.getPosition()).toMatchObject({ x: 370, y: 530 });
    expect(stepList.find("li").map((i) => i.textContent)).not.toEqual(before);
  });

  it("the same Room on both sides shows the line and empties the Step_List", () => {
    const { buttonFor, stepList, liveRegion } = setup();
    buttonFor("destination", "waiting-north").fire("click");
    buttonFor("destination", "entrance").fire("click");
    expect(stepList.find("li")).toHaveLength(0);
    expect(liveRegion.textContent).toBe(voice.alreadyThere("Entrance"));
  });
});

describe("clear route button", () => {
  const clearButton = (choosers: FakeNode): FakeNode =>
    choosers.find("button").find((b) => b.id === "clear-route")!;

  it("is a real button with the voice label, after both Choosers", () => {
    const { choosers } = setup();
    const button = clearButton(choosers);
    expect(button.tag).toBe("button");
    expect(button.type).toBe("button");
    expect(button.textContent).toBe(voice.clearRouteLabel());
    const order = choosers.children.map((c) => c.id);
    expect(order[order.length - 1]).toBe("clear-route-box");
    expect(choosers.children[2]!.find("button")).toEqual([button]);
  });

  it("clears the route, the Steps and the chosen destination, and says so", () => {
    const { choosers, buttonFor, stepList, liveRegion, game } = setup();
    buttonFor("destination", "waiting-north").fire("click");
    expect(stepList.find("li").length).toBeGreaterThan(0);
    clearButton(choosers).fire("click");
    expect(stepList.find("li")).toHaveLength(0);
    expect(liveRegion.textContent).toBe(voice.routeCleared());
    expect(game.getEngine()!.getRoute()).toBeUndefined();
    expect(game.getDestinationRoomId()).toBeUndefined();
    expect(game.getSteps()).toEqual([]);
    expect(buttonFor("destination", "waiting-north").attributes.get("aria-pressed")).toBe("false");
  });

  it("keeps the position and lets a new destination be chosen", () => {
    const { choosers, buttonFor, stepList, game } = setup();
    buttonFor("destination", "waiting-north").fire("click");
    clearButton(choosers).fire("click");
    expect(game.getStartRoomId()).toBe("entrance");
    buttonFor("destination", "pharmacy").fire("click");
    expect(stepList.find("li").length).toBeGreaterThan(0);
  });

  it("is harmless with no route", () => {
    const { choosers, stepList, liveRegion } = setup();
    clearButton(choosers).fire("click");
    expect(stepList.find("li")).toHaveLength(0);
    expect(liveRegion.textContent).toBe(voice.routeCleared());
  });
});

describe("Full_Map selection through a fake mount", () => {
  async function mountWith(page: ReturnType<typeof setup>["page"], game: Game) {
    let captured: ((selection: FullMapSelection) => void) | undefined;
    const fake = ((_canvas: unknown, _engine: unknown, options: Record<string, unknown>) => {
      captured = options["onSelect"] as (selection: FullMapSelection) => void;
      return { fit: () => undefined, resize: () => undefined };
    }) as unknown as typeof mountFullMap;
    await mountFloorView({
      engine: game.getEngine()!,
      canvas: {} as HTMLCanvasElement,
      liveRegion: {} as HTMLElement,
      loadPicture: () => Promise.reject(new Error("none")),
      show: () => undefined,
      watchResize: () => undefined,
      onSelect: page.onSelect,
      mount: fake,
    });
    return captured!;
  }

  it("a Room tap goes to the destination by default and fills the Step_List", async () => {
    const { page, game, stepList, buttonFor } = setup();
    const onSelect = await mountWith(page, game);
    onSelect({ kind: "place", placeId: "waiting-north" });
    expect(game.getDestinationRoomId()).toBe("waiting-north");
    expect(stepList.find("li").length).toBeGreaterThan(0);
    expect(buttonFor("destination", "waiting-north").attributes.get("aria-pressed")).toBe("true");
  });

  it("a Room tap goes to 'I am at' after that Chooser was used", async () => {
    const { page, game, buttonFor } = setup();
    const onSelect = await mountWith(page, game);
    buttonFor("start", "reception").fire("click");
    onSelect({ kind: "place", placeId: "waiting-north" });
    expect(game.getStartRoomId()).toBe("waiting-north");
  });

  it("a tapped spot announces the snapped point in the Live_Region", async () => {
    const { page, game, liveRegion } = setup();
    const onSelect = await mountWith(page, game);
    onSelect({ kind: "point", point: { x: 250, y: 90 } });
    expect(liveRegion.textContent).toBe(
      `${voice.destinationSnapped(250, 100)} ${voice.stepsReplaced(game.getSteps().length)}`,
    );
  });
});

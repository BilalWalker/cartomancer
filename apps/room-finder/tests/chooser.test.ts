import type { PlaceData } from "@kit/index.js";
import { describe, expect, it } from "vitest";

import { filterRooms } from "../src/chooser/chooser.js";
import {
  createChooserView,
  type ChooserDocument,
  type ChooserNode,
} from "../src/chooser/chooser-view.js";
import * as voice from "../src/voice.js";

function room(id: string, name: string, category: string): PlaceData {
  return { id, name, category, x: 0, y: 0 };
}

const rooms: PlaceData[] = [
  room("r1", "Room 101", "exam"),
  room("r2", "Front Desk", "service"),
  room("r3", "Room 102", "exam"),
  room("r4", "Waiting Area", "waiting"),
];

describe("filterRooms", () => {
  it("returns every Room in file order for an empty query", () => {
    expect(filterRooms(rooms, "").map((r) => r.id)).toEqual(["r1", "r2", "r3", "r4"]);
  });

  it("returns every Room for a whitespace query", () => {
    expect(filterRooms(rooms, "  \t ")).toHaveLength(4);
  });

  it("matches name or category, ignoring case", () => {
    expect(filterRooms(rooms, "DESK").map((r) => r.id)).toEqual(["r2"]);
    expect(filterRooms(rooms, "Exam").map((r) => r.id)).toEqual(["r1", "r3"]);
  });

  it("returns nothing when no Room matches", () => {
    expect(filterRooms(rooms, "pharmacy")).toEqual([]);
  });

  it("keeps file order and does not change its input", () => {
    const copy = [...rooms];
    expect(filterRooms(rooms, "room").map((r) => r.id)).toEqual(["r1", "r3"]);
    expect(rooms).toEqual(copy);
  });
});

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

const fakeDoc: ChooserDocument = { createElement: (tag) => new FakeNode(tag) };

function build(kind: "start" | "destination", chosen: string[]) {
  const container = new FakeNode("section");
  const liveRegion = { textContent: "" as string | null };
  const view = createChooserView({
    doc: fakeDoc,
    container,
    liveRegion,
    kind,
    rooms,
    onChoose: (id) => chosen.push(id),
  });
  const input = container.find("input")[0]!;
  const type = (text: string): void => {
    input.value = text;
    input.fire("input");
  };
  const buttons = (): FakeNode[] => container.find("button");
  return { container, liveRegion, view, input, type, buttons };
}

describe("chooser view", () => {
  it("has a label from the voice layer tied to the input, and real buttons for all Rooms", () => {
    const { container, input, buttons } = build("start", []);
    const label = container.find("label")[0]!;
    expect(label.textContent).toBe("I am at");
    expect(label.htmlFor).toBe(input.id);
    expect(buttons()).toHaveLength(4);
    expect(buttons()[0]!.tag).toBe("button");
  });

  it("narrows the list and announces the count", () => {
    const { type, buttons, liveRegion } = build("destination", []);
    type("room");
    expect(buttons().map((b) => b.attributes.get("data-room-id"))).toEqual(["r1", "r3"]);
    expect(liveRegion.textContent).toBe(voice.matchCount(2));
    type("desk");
    expect(liveRegion.textContent).toBe(voice.matchCount(1));
  });

  it("finds Rooms by a word of the kind name written after them", () => {
    const { type, buttons, liveRegion } = build("destination", []);
    expect(buttons()[1]!.textContent).toBe("Front Desk (Service point)");
    type("point");
    expect(buttons().map((b) => b.attributes.get("data-room-id"))).toEqual(["r2"]);
    expect(liveRegion.textContent).toBe(voice.matchCount(1));
  });

  it("calls onChoose with the Room id when a button is clicked", () => {
    const chosen: string[] = [];
    const { buttons, view } = build("destination", chosen);
    buttons()[1]!.fire("click");
    expect(chosen).toEqual(["r2"]);
    expect(view.getChosen()).toBe("r2");
  });

  it("keeps the same buttons when a Room is chosen, so a pressed button keeps the focus", () => {
    const chosen: string[] = [];
    const { buttons, view } = build("destination", chosen);
    const before = buttons();
    before[1]!.fire("click");
    // The page then shows the choice in both Choosers again.
    view.setChosen("r2");
    const after = buttons();
    expect(after).toHaveLength(4);
    after.forEach((button, index) => expect(button).toBe(before[index]));
    expect(after.map((b) => b.attributes.get("aria-pressed"))).toEqual(["false", "true", "false", "false"]);
    view.setChosen(undefined);
    expect(buttons().map((b) => b.attributes.get("aria-pressed"))).toEqual(["false", "false", "false", "false"]);
    expect(buttons()[1]).toBe(before[1]);
  });

  it("makes new buttons when the search text changes the list, and marks the chosen Room", () => {
    const { type, buttons } = build("destination", []);
    buttons()[2]!.fire("click");
    type("room");
    expect(buttons().map((b) => b.attributes.get("aria-pressed"))).toEqual(["false", "true"]);
    type("");
    expect(buttons().map((b) => b.attributes.get("data-room-id"))).toEqual(["r1", "r2", "r3", "r4"]);
    expect(buttons().map((b) => b.attributes.get("aria-pressed"))).toEqual(["false", "false", "true", "false"]);
  });

  it("keeps the last valid choice on no match and shows the no-match line", () => {
    const chosen: string[] = [];
    const { type, buttons, view, container, liveRegion } = build("start", chosen);
    buttons()[0]!.fire("click");
    type("zzz");
    expect(view.getChosen()).toBe("r1");
    expect(chosen).toEqual(["r1"]);
    expect(buttons()).toHaveLength(0);
    const message = container.find("p").find((p) => p.id === "chooser-start-message")!;
    expect(message.textContent).toBe(voice.noMatch());
    expect(message.hidden).toBe(false);
    expect(liveRegion.textContent).toBe(voice.noMatch());
    type("");
    expect(buttons()).toHaveLength(4);
    expect(message.hidden).toBe(true);
  });

  it("marks the chosen Room as pressed", () => {
    const { buttons } = build("start", []);
    buttons()[2]!.fire("click");
    expect(buttons()[2]!.attributes.get("aria-pressed")).toBe("true");
    expect(buttons()[0]!.attributes.get("aria-pressed")).toBe("false");
  });

  it("keeps each instance's query and choice apart", () => {
    const a = build("start", []);
    const b = build("destination", []);
    a.type("room");
    a.buttons()[0]!.fire("click");
    expect(b.view.getQuery()).toBe("");
    expect(b.view.getChosen()).toBeUndefined();
    // A pick empties the search text of its own Chooser only.
    expect(a.view.getQuery()).toBe("");
    expect(a.view.getChosen()).toBe("r1");
    b.type("desk");
    a.type("wait");
    expect(b.view.getQuery()).toBe("desk");
    expect(a.view.getQuery()).toBe("wait");
  });
});

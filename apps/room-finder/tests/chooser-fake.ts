// A small fake of the DOM for the Chooser tests: nodes with attributes,
// handlers that take a key event, and a count of focus calls.
import type { PlaceData } from "@kit/index.js";

import { createChooserView } from "../src/chooser/chooser-view.js";
import type { ChooserEvent, ChooserNode } from "../src/chooser/chooser-view.js";

export class FakeNode implements ChooserNode {
  textContent: string | null = "";
  hidden = false;
  id = "";
  className = "";
  value = "";
  type = "";
  htmlFor = "";
  scrollTop = 0;
  focused = 0;
  attributes = new Map<string, string>();
  children: FakeNode[] = [];
  handlers = new Map<string, Array<(event?: ChooserEvent) => void>>();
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
  addEventListener(type: string, handler: (event?: ChooserEvent) => void): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }
  focus(): void {
    this.focused += 1;
  }
  fire(type: string, event?: ChooserEvent): void {
    for (const handler of this.handlers.get(type) ?? []) handler(event);
  }
  find(tag: string): FakeNode[] {
    return [...(this.tag === tag ? [this] : []), ...this.children.flatMap((child) => child.find(tag))];
  }
}

export const rooms: PlaceData[] = [
  { id: "r1", name: "Room 101", category: "exam", x: 0, y: 0 },
  { id: "r2", name: "Front Desk", category: "service", x: 0, y: 0 },
  { id: "r3", name: "Room 102", category: "exam", x: 0, y: 0 },
  { id: "r4", name: "Waiting Area", category: "waiting", x: 0, y: 0 },
];

export function build(chosen: string[] = []) {
  const container = new FakeNode("section");
  const liveRegion = { textContent: "" as string | null };
  const view = createChooserView({
    doc: { createElement: (tag) => new FakeNode(tag) },
    container,
    liveRegion,
    kind: "destination",
    rooms,
    onChoose: (id) => chosen.push(id),
  });
  const input = container.find("input")[0]!;
  const type = (text: string): void => {
    input.value = text;
    input.fire("input");
  };
  const key = (target: FakeNode, name: string): { prevented: boolean } => {
    const seen = { prevented: false };
    target.fire("keydown", { key: name, preventDefault: () => void (seen.prevented = true) });
    return seen;
  };
  return { container, liveRegion, view, input, type, key, chosen, buttons: (): FakeNode[] => container.find("button") };
}

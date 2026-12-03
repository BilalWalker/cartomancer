// The kind lists beside the tool hint, with stub elements.

import { describe, expect, it } from "vitest";
import type { Choice } from "../src/model/tool-machine.js";
import { landmarkOfValue, mountKindChoosers } from "../src/ui/kind-choosers.js";
import { areaKindNames, blockKindNames, chooserLabels, landmarkNames } from "../src/voice.js";

class Option {
  constructor(
    readonly value: string,
    readonly label: string,
  ) {}
}

class Part {
  hidden = false;
  value = "";
  textContent: string | null = null;
  options: Option[] = [];
  handlers = new Map<string, (event: never) => void>();
  setAttribute(): void {}
  appendChild(child: unknown): void {
    this.options.push(child as Option);
  }
  addEventListener(type: string, fn: (event: never) => void): void {
    this.handlers.set(type, fn);
  }
  fire(type: string, event: object = {}): void {
    this.handlers.get(type)?.(event as never);
  }
}

function setup() {
  const area = { row: new Part(), labelText: new Part(), list: new Part() };
  const block = { row: new Part(), labelText: new Part(), list: new Part() };
  const choices: Choice[] = [];
  let focused = 0;
  const choosers = mountKindChoosers({
    area,
    block,
    createOption: (value, label) => new Option(value, label),
    choose: (choice) => choices.push(choice),
    focusCanvas: () => {
      focused += 1;
    },
  });
  return { area, block, choices, choosers, focusCount: () => focused };
}

const state = (tool: "select" | "area" | "block", areaKind = "mountain", blockKind = "building", blockLandmark: string | null = null) =>
  ({ tool, areaKind, blockKind, blockLandmark }) as never;

describe("kind choosers", () => {
  it("fills the lists from the model kinds, with labels", () => {
    const { area, block } = setup();
    expect(area.list.options.map((o) => o.value)).toEqual(["mountain", "water", "wall"]);
    expect(area.list.options.map((o) => o.label)).toEqual([areaKindNames.mountain, areaKindNames.water, areaKindNames.wall]);
    // The kinds of block, then the ready-made landmarks.
    expect(block.list.options.map((o) => o.value)).toEqual([
      "building",
      "house",
      "tower",
      "wall-block",
      "landmark:stadium",
      "landmark:park",
      "landmark:car-park",
      "landmark:container-yard",
      "landmark:tower-square",
      "landmark:farm",
    ]);
    expect(block.list.options[4]?.label).toBe(landmarkNames.stadium);
    expect(block.list.options[3]?.label).toBe(blockKindNames["wall-block"]);
    expect(area.labelText.textContent).toBe(chooserLabels.area);
    expect(block.labelText.textContent).toBe(chooserLabels.block);
  });

  it("shows each list only while its tool is active", () => {
    const { area, block, choosers } = setup();
    expect([area.row.hidden, block.row.hidden]).toEqual([true, true]);
    choosers.sync(state("area"));
    expect([area.row.hidden, block.row.hidden]).toEqual([false, true]);
    choosers.sync(state("block"));
    expect([area.row.hidden, block.row.hidden]).toEqual([true, false]);
    choosers.sync(state("select"));
    expect([area.row.hidden, block.row.hidden]).toEqual([true, true]);
  });

  it("sends choose on change and follows the machine's kind", () => {
    const { area, block, choices, choosers } = setup();
    area.list.value = "water";
    area.list.fire("change");
    block.list.value = "tower";
    block.list.fire("change");
    expect(choices).toEqual([{ areaKind: "water" }, { blockKind: "tower" }]);
    choosers.sync(state("block", "wall", "house"));
    expect([area.list.value, block.list.value]).toEqual(["wall", "house"]);
  });

  it("sends a landmark as its own choice, and shows the landmark the machine holds", () => {
    const { block, choices, choosers } = setup();
    block.list.value = "landmark:park";
    block.list.fire("change");
    expect(choices).toEqual([{ blockLandmark: "park" }]);
    choosers.sync(state("block", "mountain", "house", "farm"));
    expect(block.list.value).toBe("landmark:farm");
    choosers.sync(state("block", "mountain", "house", null));
    expect(block.list.value).toBe("house");
    expect(landmarkOfValue("landmark:stadium")).toBe("stadium");
    expect(landmarkOfValue("landmark:castle")).toBeNull();
    expect(landmarkOfValue("tower")).toBeNull();
  });

  it("returns focus to the canvas on Escape only", () => {
    const { area, focusCount } = setup();
    let prevented = false;
    area.list.fire("keydown", { key: "ArrowDown" });
    expect(focusCount()).toBe(0);
    area.list.fire("keydown", {
      key: "Escape",
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(focusCount()).toBe(1);
    expect(prevented).toBe(true);
  });
});

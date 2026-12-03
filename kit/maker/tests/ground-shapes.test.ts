import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { deleteItem } from "../src/model/edit.js";
import {
  GROUND_PRESETS,
  GROUND_PRESET_NAMES,
  addGround,
  deleteGround,
  groundAt,
  orderGround,
  setGroundColour,
} from "../src/model/ground.js";
import { addRoadPath } from "../src/model/junction.js";
import { documentToText, textToDocument } from "../src/model/serialize.js";
import { createToolState, hitTest, itemsOf, step } from "../src/model/tool-machine.js";
import type { ToolState } from "../src/model/tool-machine.js";
import type { Document } from "../src/model/types.js";
import { mountGroundDetails } from "../src/ui/ground-details.js";
import { selectionText, groundNames, itemKindNames, pageText, status } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

const SQUARE = [
  { x: 100, y: 100 },
  { x: 300, y: 100 },
  { x: 300, y: 300 },
  { x: 100, y: 300 },
];

function blank(): Document {
  return { ...emptyDocument(), size: { width: 800, height: 600 } };
}

function withLawn(): Document {
  const made = addGround(blank(), GROUND_PRESETS.grass, SQUARE);
  if ("error" in made) throw new Error(made.error);
  return made.doc;
}

describe("ground shapes in the model", () => {
  it("adds a shape of a colour, with an id of its own, kept inside the map", () => {
    const doc = withLawn();
    expect(doc.groundAreas).toEqual([{ id: "ground-1", color: "#cfe3b0", polygon: SQUARE }]);
    const second = addGround(doc, "#F3DC9A", [{ x: 700, y: 500 }, { x: 900, y: 500 }, { x: 760, y: 700 }]);
    if ("error" in second) throw new Error(second.error);
    expect(second.doc.groundAreas?.[1]).toEqual({
      id: "ground-2",
      color: "#f3dc9a",
      polygon: [{ x: 700, y: 500 }, { x: 800, y: 500 }, { x: 760, y: 600 }],
    });
    expect(blank().groundAreas).toBeUndefined();
  });

  it("refuses a colour that is not six hex digits, fewer than three corners and a corner that is not a number", () => {
    const doc = blank();
    expect(addGround(doc, "green", SQUARE)).toEqual({ doc, error: "bad-colour" });
    expect(addGround(doc, "#cfe3b0", SQUARE.slice(0, 2))).toEqual({ doc, error: "ground-needs-three-points" });
    expect(addGround(doc, "#cfe3b0", [...SQUARE, { x: Number.NaN, y: 1 }])).toEqual({ doc, error: "bad-number" });
  });

  it("changes a colour, and gives the same Document for the same colour or an unknown shape", () => {
    const doc = withLawn();
    const sand = setGroundColour(doc, "ground-1", "#F3DC9A").doc;
    expect(sand.groundAreas?.[0]?.color).toBe("#f3dc9a");
    expect(setGroundColour(sand, "ground-1", "#f3dc9a").doc).toBe(sand);
    expect(setGroundColour(doc, "ground-9", "#f3dc9a").doc).toBe(doc);
    expect(setGroundColour(doc, "ground-1", "sand")).toEqual({ doc, error: "bad-colour" });
  });

  it("deletes a shape; the last one gone leaves no ground list", () => {
    const doc = withLawn();
    expect(deleteGround(doc, "ground-9").doc).toBe(doc);
    const empty = deleteGround(doc, "ground-1").doc;
    expect(empty).not.toHaveProperty("groundAreas");
    expect(deleteItem(doc, { type: "ground", id: "ground-1" }).doc).not.toHaveProperty("groundAreas");
  });

  it("finds the shape under a point: the one drawn last of those that hold it", () => {
    const made = addGround(withLawn(), GROUND_PRESETS.water, [{ x: 200, y: 200 }, { x: 400, y: 200 }, { x: 400, y: 400 }, { x: 200, y: 400 }]);
    if ("error" in made) throw new Error(made.error);
    expect(groundAt(made.doc, { x: 150, y: 150 })?.id).toBe("ground-1");
    expect(groundAt(made.doc, { x: 250, y: 250 })?.id).toBe("ground-2");
    expect(groundAt(made.doc, { x: 600, y: 500 })).toBeUndefined();
  });

  it("is written to the map file, read back, and blocks no road", () => {
    const road = addRoadPath(withLawn(), [{ kind: "free", point: { x: 50, y: 200 } }, { kind: "free", point: { x: 400, y: 200 } }], { kind: "side" });
    if ("error" in road) throw new Error(road.error);
    const text = documentToText(road.doc);
    expect(JSON.parse(text).groundAreas).toHaveLength(1);
    const engine = new Engine();
    const back = textToDocument(text, engine);
    if ("error" in back) throw new Error(back.error);
    expect(back.doc.groundAreas).toEqual(road.doc.groundAreas);
    expect(back.notes).toEqual([]);
    expect(engine.getBlockedRoads()).toEqual([]);
  });

  it("offers seven colours, each with a name on the page", () => {
    expect(GROUND_PRESET_NAMES).toEqual(["grass", "park", "wood", "sand", "water", "paved", "rock"]);
    expect(Object.keys(groundNames)).toEqual(GROUND_PRESET_NAMES);
    const table = pageText as Record<string, string>;
    for (const key of ["areaDraws", "drawsBlocked", "drawsGrass", "drawsPark", "drawsWood", "drawsSand", "drawsWater", "drawsPaved", "drawsRock", "groundDetails", "groundColour", "deleteGround"]) {
      expect(table[key], key).toBeTruthy();
    }
  });
});

describe("the Blocked area tool drawing a ground shape", () => {
  function draw(ground: string | null): { state: ToolState; commit: Document | undefined } {
    let state = createToolState(blank());
    state = step(state, { type: "choose", choice: { tool: "area" } }).state;
    state = step(state, { type: "choose", choice: { areaGround: ground } }).state;
    for (const point of SQUARE.slice(0, 3)) {
      state = step(state, { type: "pointerDown", point }).state;
      state = step(state, { type: "pointerUp", point }).state;
    }
    const done = step(state, { type: "doubleClick", point: SQUARE[3]! });
    const commit = done.commands.find((c) => c.type === "commit");
    return { state: done.state, commit: commit?.type === "commit" ? commit.doc : undefined };
  }

  it("draws a blocked area by default, as before", () => {
    expect(createToolState(blank()).areaGround).toBeNull();
    const { commit } = draw(null);
    expect(commit?.blockedAreas).toHaveLength(1);
    expect(commit?.groundAreas).toBeUndefined();
  });

  it("with a ground colour chosen, makes one History step with a ground shape and selects it", () => {
    const { state, commit } = draw(GROUND_PRESETS.sand);
    expect(commit?.blockedAreas).toHaveLength(0);
    expect(commit?.groundAreas).toHaveLength(1);
    expect(commit?.groundAreas?.[0]?.color).toBe(GROUND_PRESETS.sand);
    expect(commit?.groundAreas?.[0]?.polygon.length).toBeGreaterThanOrEqual(3);
    expect(state.selection).toEqual({ type: "ground", id: "ground-1" });
    expect(state.drawing).toEqual([]);
  });

  it("ignores a choice that is not a colour", () => {
    const state = step(createToolState(blank()), { type: "choose", choice: { areaGround: "meadow" } }).state;
    expect(state.areaGround).toBeNull();
  });
});

describe("selecting a ground shape", () => {
  it("is hit only where nothing else is, and is one of the items", () => {
    const road = addRoadPath(withLawn(), [{ kind: "free", point: { x: 50, y: 200 } }, { kind: "free", point: { x: 400, y: 200 } }], { kind: "side" });
    if ("error" in road) throw new Error(road.error);
    expect(hitTest(road.doc, { x: 250, y: 260 }, 12)).toEqual({ type: "ground", id: "ground-1" });
    expect(hitTest(road.doc, { x: 250, y: 201 }, 12)?.type).toBe("road");
    expect(hitTest(road.doc, { x: 600, y: 500 }, 12)).toBeNull();
    expect(itemsOf(road.doc)).toContainEqual({ type: "ground", id: "ground-1" });
  });

  it("is selected by a click, not dragged, and removed by Delete as one History step", () => {
    let state = createToolState(withLawn());
    state = step(state, { type: "pointerDown", point: { x: 200, y: 200 } }).state;
    expect(state.selection).toEqual({ type: "ground", id: "ground-1" });
    expect(state.drag).toBeNull();
    state = step(state, { type: "pointerUp", point: { x: 200, y: 200 } }).state;
    const removed = step(state, { type: "key", key: "Delete", shift: false, ctrl: false, alt: false, meta: false } as never);
    const commit = removed.commands.find((c) => c.type === "commit");
    expect(commit?.type === "commit" && commit.doc.groundAreas).toBeFalsy();
    expect(removed.state.selection).toBeNull();
  });

  it("is named in the status line", () => {
    expect(itemKindNames.ground).toBe("ground shape");
    expect(selectionText(withLawn(), { type: "ground", id: "ground-1" })).toContain("Ground shape ground-1");
  });
});

describe("the order of ground shapes", () => {
  function three(): Document {
    let doc = withLawn();
    for (const colour of [GROUND_PRESETS.water, GROUND_PRESETS.sand]) {
      const made = addGround(doc, colour, SQUARE);
      if ("error" in made) throw new Error(made.error);
      doc = made.doc;
    }
    return doc;
  }
  const ids = (doc: Document): string[] => (doc.groundAreas ?? []).map((g) => g.id);

  it("brings a shape to the front and sends it to the back, and the rest keep their order", () => {
    const doc = three();
    expect(ids(orderGround(doc, "ground-1", "front").doc)).toEqual(["ground-2", "ground-3", "ground-1"]);
    expect(ids(orderGround(doc, "ground-3", "back").doc)).toEqual(["ground-3", "ground-1", "ground-2"]);
    expect(ids(orderGround(doc, "ground-2", "front").doc)).toEqual(["ground-1", "ground-3", "ground-2"]);
    expect(ids(doc)).toEqual(["ground-1", "ground-2", "ground-3"]);
  });

  it("gives the same Document for a shape already there and for an unknown shape", () => {
    const doc = three();
    expect(orderGround(doc, "ground-3", "front").doc).toBe(doc);
    expect(orderGround(doc, "ground-1", "back").doc).toBe(doc);
    expect(orderGround(doc, "ground-9", "front").doc).toBe(doc);
  });

  it("changes which shape a click on the ground selects, and what the map file lists first", () => {
    const doc = orderGround(three(), "ground-1", "front").doc;
    expect(groundAt(doc, { x: 200, y: 200 })?.id).toBe("ground-1");
    expect(JSON.parse(documentToText(doc)).groundAreas.map((g: { id: string }) => g.id)).toEqual(["ground-2", "ground-3", "ground-1"]);
  });

  it("has its texts", () => {
    const table = pageText as Record<string, string>;
    expect(table.groundFront).toBe("Bring to front");
    expect(table.groundBack).toBe("Send to back");
  });
});

describe("the ground shape part of the Details panel", () => {
  it("brings to the front and sends to the back as History steps, and says so when the shape is already there", () => {
    const made = addGround(withLawn(), GROUND_PRESETS.water, SQUARE);
    if ("error" in made) throw new Error(made.error);
    const t = rig(made.doc);
    t.details.show(made.doc, { type: "ground", id: "ground-1" });
    t.back.fire("click");
    expect(t.steps).toHaveLength(0);
    expect(t.statusLine.textContent).toBe(status.groundAlreadyBack);
    t.front.fire("click");
    expect(t.steps).toHaveLength(1);
    expect(t.doc().groundAreas?.map((g) => g.id)).toEqual(["ground-2", "ground-1"]);
    expect(t.statusLine.textContent).toBe(status.groundToFront);
    t.front.fire("click");
    expect(t.steps).toHaveLength(1);
    expect(t.statusLine.textContent).toBe(status.groundAlreadyFront);
    t.back.fire("click");
    expect(t.steps).toHaveLength(2);
    expect(t.doc().groundAreas?.map((g) => g.id)).toEqual(["ground-1", "ground-2"]);
    expect(t.statusLine.textContent).toBe(status.groundToBack);
  });

  class Field {
    value = "";
    hidden = false;
    readonly listeners = new Map<string, (() => void)[]>();
    setAttribute(): void {}
    addEventListener(type: string, listener: (event: never) => void): void {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener as () => void]);
    }
    fire(type: string): void {
      for (const listener of this.listeners.get(type) ?? []) listener();
    }
  }

  function rig(start: Document) {
    const form = new Field();
    const colour = new Field();
    const del = new Field();
    const front = new Field();
    const delAll = new Field();
    const carrying = { on: false };
    const carry = Object.assign(new Field(), { checked: false });
    const back = new Field();
    const statusLine = { textContent: "" as string | null };
    const steps: Document[] = [];
    let shown = start;
    const details = mountGroundDetails({
      form: form as never,
      colourField: colour as never,
      deleteButton: del as never,
      carryField: carry as never,
      getCarry: () => carrying.on,
      setCarry: (on: boolean) => void (carrying.on = on),
      deleteAllButton: delAll as never,
      frontButton: front as never,
      backButton: back as never,
      statusLine,
      getDocument: () => shown,
      commit: (doc) => {
        steps.push(doc);
        shown = doc;
      },
    });
    return { form, colour, del, front, back, delAll, carry, carrying, statusLine, steps, details, doc: () => shown };
  }

  it("shows only for a selected ground shape, with its colour", () => {
    const doc = withLawn();
    const t = rig(doc);
    expect(t.form.hidden).toBe(true);
    t.details.show(doc, { type: "ground", id: "ground-1" });
    expect(t.form.hidden).toBe(false);
    expect(t.colour.value).toBe("#cfe3b0");
    t.details.show(doc, { type: "area", id: "ground-1" });
    expect(t.form.hidden).toBe(true);
  });

  it("recolours as one History step, none for the same colour, and deletes as one", () => {
    const doc = withLawn();
    const t = rig(doc);
    t.details.show(doc, { type: "ground", id: "ground-1" });
    t.colour.value = "#cfe3b0";
    t.colour.fire("change");
    expect(t.steps).toHaveLength(0);
    t.colour.value = "#4fb0c4";
    t.colour.fire("change");
    expect(t.steps).toHaveLength(1);
    expect(t.doc().groundAreas?.[0]?.color).toBe("#4fb0c4");
    expect(t.statusLine.textContent).toBe(status.groundChanged);
    t.del.fire("click");
    expect(t.steps).toHaveLength(2);
    expect(t.doc().groundAreas).toBeUndefined();
    expect(t.statusLine.textContent).toBe(status.deleted);
  });
});

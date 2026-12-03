// A ground shape and what lies on it: which parts ride on a shape, moving
// and deleting them with it, the Select tool's choice, and a landmark moved
// and deleted as a whole through its first shape.

import { describe, expect, it } from "vitest";

import { GROUND_PRESETS, addGround, deleteGroundWith, moveGroundWith, ridersOf } from "../src/model/ground.js";
import { addLandmark, LANDMARK_KINDS } from "../src/model/landmarks.js";
import { addBlock } from "../src/model/props.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { ToolState } from "../src/model/tool-machine.js";
import type { Document, Pt } from "../src/model/types.js";
import { groundDeletedWith, pageText, status } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

const SIZE = { width: 800, height: 600 };
const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

/** A lawn with a pond and a block on it, a shape half off it, a block beside it, and a shape under it. */
function garden(): Document {
  let doc: Document = { ...emptyDocument(), size: SIZE };
  const shape = (colour: string, points: Pt[]): void => {
    const made = addGround(doc, colour, points);
    if ("error" in made) throw new Error(made.error);
    doc = made.doc;
  };
  shape(GROUND_PRESETS.sand, box(120, 120, 180, 180)); // ground-1: inside the lawn, but drawn before it
  shape(GROUND_PRESETS.grass, box(100, 100, 300, 300)); // ground-2: the lawn
  shape(GROUND_PRESETS.water, box(200, 200, 260, 260)); // ground-3: on the lawn
  shape(GROUND_PRESETS.sand, box(280, 150, 340, 190)); // ground-4: half off the lawn
  for (const at of [{ x: 150, y: 250 }, { x: 400, y: 250 }]) {
    const made = addBlock(doc, "house", at);
    if ("error" in made) throw new Error(made.error);
    doc = made.doc;
  }
  return doc;
}

const ground = (doc: Document, id: string): readonly Pt[] => (doc.groundAreas ?? []).find((g) => g.id === id)?.polygon ?? [];

describe("what lies on a ground shape", () => {
  it("is the later shapes wholly inside it and the blocks whose middle is inside it", () => {
    const doc = garden();
    expect(ridersOf(doc, "ground-2")).toEqual({ grounds: ["ground-3"], props: [doc.props[0]!.id] });
    expect(ridersOf(doc, "ground-3")).toEqual({ grounds: [], props: [] });
    expect(ridersOf(doc, "nope")).toEqual({ grounds: [], props: [] });
  });

  it("moves with the shape by the distance the shape really moved", () => {
    const doc = garden();
    const moved = moveGroundWith(doc, "ground-2", 50, 30).doc;
    expect(ground(moved, "ground-2")).toEqual(box(150, 130, 350, 330));
    expect(ground(moved, "ground-3")).toEqual(box(250, 230, 310, 290));
    expect(moved.props[0]).toMatchObject({ x: 200, y: 280 });
    // The rest stays: the shape under it, the shape half off it, the block beside it.
    expect(ground(moved, "ground-1")).toEqual(ground(doc, "ground-1"));
    expect(ground(moved, "ground-4")).toEqual(ground(doc, "ground-4"));
    expect(moved.props[1]).toBe(doc.props[1]);
    // A move cut short at the edge of the map carries the riders just as far.
    const edge = moveGroundWith(doc, "ground-2", -500, 0).doc;
    expect(ground(edge, "ground-2")[0]).toEqual({ x: 0, y: 100 });
    expect(ground(edge, "ground-3")[0]).toEqual({ x: 100, y: 200 });
    expect(edge.props[0]).toMatchObject({ x: 50, y: 250 });
    expect(moveGroundWith(doc, "ground-2", 0, 0).doc).toBe(doc);
    expect(moveGroundWith(doc, "nope", 5, 5).doc).toBe(doc);
  });

  it("is deleted with the shape, and nothing else is", () => {
    const doc = garden();
    const result = deleteGroundWith(doc, "ground-2");
    expect(result.removed).toBe(3);
    expect((result.doc.groundAreas ?? []).map((g) => g.id)).toEqual(["ground-1", "ground-4"]);
    expect(result.doc.props).toEqual([doc.props[1]]);
    expect(deleteGroundWith(doc, "nope")).toEqual({ doc, removed: 0 });
    expect(groundDeletedWith(3)).toContain("2 of the shapes and blocks");
    expect(groundDeletedWith(1)).toContain("Nothing lay on it.");
  });
});

describe("the Select tool moving a ground shape", () => {
  const selected = (doc: Document, carries: boolean): ToolState => ({
    ...step(createToolState(doc), { type: "choose", choice: { groundCarries: carries } }).state,
    selection: { type: "ground", id: "ground-2" },
  });
  const drag = (state: ToolState): Document => {
    let s = step(state, { type: "pointerDown", point: { x: 280, y: 280 } }).state;
    s = step(s, { type: "pointerMove", point: { x: 320, y: 300 } }).state;
    return step(s, { type: "pointerUp", point: { x: 320, y: 300 } }).state.doc;
  };

  it("moves the shape alone unless it is told to take along what lies on it", () => {
    const doc = garden();
    const alone = drag(selected(doc, false));
    expect(ground(alone, "ground-2")[0]).toEqual({ x: 140, y: 120 });
    expect(ground(alone, "ground-3")).toEqual(ground(doc, "ground-3"));
    expect(alone.props).toEqual(doc.props);
    const carried = drag(selected(doc, true));
    expect(ground(carried, "ground-3")[0]).toEqual({ x: 240, y: 220 });
    expect(carried.props[0]).toMatchObject({ x: 190, y: 270 });
  });

  it("carries with the arrow keys too", () => {
    const doc = garden();
    const moved = step(selected(doc, true), { type: "key", key: "ArrowRight" }).state.doc;
    const by = ground(moved, "ground-2")[0]!.x - 100;
    expect(by).toBeGreaterThan(0);
    expect(ground(moved, "ground-3")[0]!.x).toBe(200 + by);
    expect(moved.props[0]!.x).toBe(150 + by);
  });

  it("has its texts", () => {
    const table = pageText as Record<string, string>;
    expect(table.groundCarry).toBe("Move what lies on it with it");
    expect(table.deleteGroundAll).toBe("Delete it with what lies on it");
    expect(status.groundCarryOn).toContain("takes along");
  });
});

describe("a landmark as a whole", () => {
  for (const kind of LANDMARK_KINDS) {
    it(`moves and deletes the ${kind} through its first shape`, () => {
      const made = addLandmark({ ...emptyDocument(), size: SIZE }, kind, { x: 400, y: 300 });
      if ("error" in made) throw new Error(made.error);
      const base = made.grounds[0] as string;
      const riders = ridersOf(made.doc, base);
      expect(riders.grounds).toEqual(made.grounds.slice(1));
      expect(riders.props).toEqual(made.blocks);
      const moved = moveGroundWith(made.doc, base, -100, 60).doc;
      for (const [i, prop] of moved.props.entries()) {
        expect(prop.x).toBeCloseTo(made.doc.props[i]!.x - 100, 6);
        expect(prop.y).toBeCloseTo(made.doc.props[i]!.y + 60, 6);
      }
      const gone = deleteGroundWith(moved, base);
      expect(gone.removed).toBe(made.grounds.length + made.blocks.length);
      expect(gone.doc.groundAreas ?? []).toEqual([]);
      expect(gone.doc.props).toEqual([]);
    });
  }
});

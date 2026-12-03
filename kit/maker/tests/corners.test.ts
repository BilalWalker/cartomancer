// Adding and removing a corner of a blocked area or a ground shape: the
// model commands, the Select tool (double click on a side, Insert, Delete)
// and the double click as the page sends it.

import { describe, expect, it } from "vitest";

import { actionFor } from "../src/keys.js";
import { addArea, insertAreaVertex, removeAreaVertex } from "../src/model/areas.js";
import { blankDocument } from "../src/model/blank.js";
import { GROUND_PRESETS, addGround, insertGroundVertex, removeGroundVertex } from "../src/model/ground.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { StepResult, ToolState } from "../src/model/tool-machine.js";
import type { Document, ItemRef, Pt } from "../src/model/types.js";
import { mountEditorView, project } from "../src/ui/editor-view.js";
import type { MountedEditor } from "../src/ui/editor-view.js";
import { mountInput } from "../src/ui/input.js";
import { helpRows, helpToolText, status, toolMachineHints } from "../src/voice.js";
import { FakeCanvasElement, FakeFrames } from "./fake-canvas.js";
import { emptyDocument } from "./generators.js";

const SQUARE = [
  { x: 100, y: 100 },
  { x: 300, y: 100 },
  { x: 300, y: 300 },
  { x: 100, y: 300 },
];
const TRIANGLE = SQUARE.slice(0, 3);
const SIZE = { width: 800, height: 600 };

function withLawn(points: readonly Pt[] = SQUARE, base: Document = { ...emptyDocument(), size: SIZE }): Document {
  const made = addGround(base, GROUND_PRESETS.grass, points);
  if ("error" in made) throw new Error(made.error);
  return made.doc;
}

function withLake(points: readonly Pt[] = SQUARE): { doc: Document; id: string } {
  const made = addArea({ ...emptyDocument(), size: SIZE }, "water", points);
  if ("error" in made || !made.area) throw new Error("no area");
  return { doc: made.doc, id: made.area.id };
}

const lawn = (doc: Document): readonly Pt[] => doc.groundAreas?.[0]?.polygon ?? [];
const lake = (doc: Document): readonly Pt[] => doc.blockedAreas[0]?.polygon ?? [];

describe("corners in the model", () => {
  it("adds a corner of a ground shape after the one named, also after the last", () => {
    const doc = withLawn();
    const added = insertGroundVertex(doc, "ground-1", 0, { x: 200, y: 80 }).doc;
    expect(lawn(added)).toEqual([SQUARE[0], { x: 200, y: 80 }, SQUARE[1], SQUARE[2], SQUARE[3]]);
    expect(added.groundAreas?.[0]).toMatchObject({ id: "ground-1", color: GROUND_PRESETS.grass });
    const last = insertGroundVertex(doc, "ground-1", 3, { x: 80, y: 200 }).doc;
    expect(lawn(last)).toEqual([...SQUARE, { x: 80, y: 200 }]);
    expect(lawn(doc)).toEqual(SQUARE);
  });

  it("keeps a new corner inside the map, and gives the same Document for an unknown shape or corner", () => {
    const doc = withLawn();
    expect(lawn(insertGroundVertex(doc, "ground-1", 1, { x: 900, y: -5 }).doc)[2]).toEqual({ x: 800, y: 0 });
    expect(insertGroundVertex(doc, "ground-9", 0, { x: 1, y: 1 }).doc).toBe(doc);
    expect(insertGroundVertex(doc, "ground-1", 4, { x: 1, y: 1 }).doc).toBe(doc);
    expect(insertGroundVertex(doc, "ground-1", 0, { x: Number.NaN, y: 1 })).toEqual({ doc, error: "bad-number" });
  });

  it("takes a corner of a ground shape away, but never one of the last three", () => {
    const doc = withLawn();
    const removed = removeGroundVertex(doc, "ground-1", 1).doc;
    expect(lawn(removed)).toEqual([SQUARE[0], SQUARE[2], SQUARE[3]]);
    expect(removeGroundVertex(removed, "ground-1", 0)).toEqual({ doc: removed, error: "ground-needs-three-points" });
    expect(removeGroundVertex(doc, "ground-1", 4).doc).toBe(doc);
    expect(removeGroundVertex(doc, "ground-9", 0).doc).toBe(doc);
  });

  it("does the same for a blocked area, which keeps its kind", () => {
    const { doc, id } = withLake();
    const added = insertAreaVertex(doc, id, 1, { x: 320, y: 200 }).doc;
    expect(lake(added)).toEqual([SQUARE[0], SQUARE[1], { x: 320, y: 200 }, SQUARE[2], SQUARE[3]]);
    expect(added.blockedAreas[0]).toMatchObject({ id, kind: "water" });
    expect(lake(removeAreaVertex(added, id, 2).doc)).toEqual(SQUARE);
    const three = removeAreaVertex(doc, id, 3).doc;
    expect(removeAreaVertex(three, id, 0)).toEqual({ doc: three, error: "area-needs-three-points" });
    expect(insertAreaVertex(doc, id, 9, { x: 1, y: 1 }).doc).toBe(doc);
    expect(removeAreaVertex(doc, "nope", 0).doc).toBe(doc);
  });
});

describe("the Select tool and the corners of the selected shape", () => {
  const selected = (doc: Document, selection: ItemRef): ToolState => ({ ...createToolState(doc), selection });
  const key = (state: ToolState, name: string): StepResult => step(state, { type: "key", key: name });
  const twice = (state: ToolState, point: Pt): StepResult => step(state, { type: "doubleClick", point });

  it("adds a corner where a side of the selected ground shape is double clicked, and selects it", () => {
    const state = selected(withLawn(), { type: "ground", id: "ground-1" });
    // Three units outside the top side: the corner lands on the side itself.
    const done = twice(state, { x: 180, y: 97 });
    expect(lawn(done.state.doc)).toEqual([SQUARE[0], { x: 180, y: 100 }, SQUARE[1], SQUARE[2], SQUARE[3]]);
    expect(done.state.selection).toEqual({ type: "ground", id: "ground-1", vertex: 1 });
    expect(done.commands).toEqual([{ type: "commit", doc: done.state.doc, label: "corner-added" }]);
  });

  it("adds a corner to a blocked area the same way", () => {
    const { doc, id } = withLake();
    const done = twice(selected(doc, { type: "area", id }), { x: 300, y: 250 });
    expect(lake(done.state.doc)).toEqual([SQUARE[0], SQUARE[1], { x: 300, y: 250 }, SQUARE[2], SQUARE[3]]);
    expect(done.state.selection).toEqual({ type: "area", id, vertex: 2 });
  });

  it("adds nothing for a double click on a corner, inside the shape, with nothing selected, or with another tool", () => {
    const doc = withLawn();
    const state = selected(doc, { type: "ground", id: "ground-1" });
    for (const point of [SQUARE[0]!, { x: 200, y: 200 }, { x: 500, y: 500 }]) {
      const done = twice(state, point);
      expect(done.state.doc).toBe(doc);
      expect(done.commands).toEqual([]);
    }
    expect(twice(createToolState(doc), { x: 180, y: 100 }).state.doc).toBe(doc);
    expect(twice({ ...state, tool: "block" }, { x: 180, y: 100 }).state.doc).toBe(doc);
  });

  it("keeps the selected shape on a press just outside one of its sides, and takes hold of it", () => {
    const state = selected(withLawn(), { type: "ground", id: "ground-1" });
    const pressed = step(state, { type: "pointerDown", point: { x: 200, y: 96 } }).state;
    expect(pressed.selection).toEqual({ type: "ground", id: "ground-1" });
    expect(pressed.drag).not.toBeNull();
    // Far from every side the open ground is pressed, and the selection goes.
    expect(step(state, { type: "pointerDown", point: { x: 500, y: 500 } }).state.selection).toBeNull();
  });

  it("adds a corner half way to the next one with Insert, also after the last corner", () => {
    expect(actionFor({ key: "Insert" })).toEqual({ type: "insert" });
    const doc = withLawn();
    const done = key(selected(doc, { type: "ground", id: "ground-1", vertex: 1 }), "Insert");
    expect(lawn(done.state.doc)).toEqual([SQUARE[0], SQUARE[1], { x: 300, y: 200 }, SQUARE[2], SQUARE[3]]);
    expect(done.state.selection).toEqual({ type: "ground", id: "ground-1", vertex: 2 });
    expect(done.commands).toHaveLength(1);
    const last = key(selected(doc, { type: "ground", id: "ground-1", vertex: 3 }), "Insert");
    expect(lawn(last.state.doc)).toEqual([...SQUARE, { x: 100, y: 200 }]);
    // With the whole shape selected there is no corner to add after.
    expect(key(selected(doc, { type: "ground", id: "ground-1" }), "Insert").state.doc).toBe(doc);
  });

  it("takes only the selected corner away with Delete, and keeps a corner selected", () => {
    const doc = withLawn();
    const done = key(selected(doc, { type: "ground", id: "ground-1", vertex: 3 }), "Delete");
    expect(lawn(done.state.doc)).toEqual(SQUARE.slice(0, 3));
    expect(done.state.selection).toEqual({ type: "ground", id: "ground-1", vertex: 2 });
    expect(done.commands).toEqual([{ type: "commit", doc: done.state.doc, label: "corner-removed" }]);
    const { doc: water, id } = withLake();
    const gone = key(selected(water, { type: "area", id, vertex: 0 }), "Backspace");
    expect(lake(gone.state.doc)).toEqual(SQUARE.slice(1));
    expect(gone.state.selection).toEqual({ type: "area", id, vertex: 0 });
  });

  it("keeps the last three corners and says why", () => {
    const doc = withLawn(TRIANGLE);
    const done = key(selected(doc, { type: "ground", id: "ground-1", vertex: 0 }), "Delete");
    expect(done.state.doc).toBe(doc);
    expect(done.commands).toEqual([]);
    expect(done.hints).toEqual([{ code: "shape-keeps-three-corners" }]);
    expect(toolMachineHints["shape-keeps-three-corners"]).toContain("3 corners");
  });

  it("still deletes the whole shape when no corner is selected", () => {
    const done = key(selected(withLawn(), { type: "ground", id: "ground-1" }), "Delete");
    expect(done.state.doc.groundAreas ?? []).toEqual([]);
    const { doc, id } = withLake();
    expect(key(selected(doc, { type: "area", id }), "Delete").state.doc.blockedAreas).toEqual([]);
  });

  it("has its texts", () => {
    expect(status.cornerAdded).toContain("Corner added.");
    expect(status.cornerRemoved).toBe("Corner removed.");
    expect(helpRows.some((row) => row.keys.includes("Insert"))).toBe(true);
    expect(helpToolText.select.join(" ")).toContain("Double click a side");
  });
});

describe("a double click on the page", () => {
  function setup() {
    const canvas = new FakeCanvasElement();
    canvas.clientWidth = 800;
    canvas.clientHeight = 600;
    const statusLine = { textContent: "" as string | null };
    const text = () => ({ textContent: "" as string | null });
    const button = () => ({ disabled: false, setAttribute: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined });
    let editor: MountedEditor | undefined;
    const input = mountInput(canvas, {
      document: blankDocument(SIZE),
      editor: () => editor as MountedEditor,
      statusLine,
      announce: text(),
      toolHint: text(),
      toolButtons: { select: button(), road: button(), place: button(), area: button(), block: button(), building: button(), picture: button() },
      undoButton: button(),
      redoButton: button(),
      helpButton: button(),
      onHelp: () => undefined,
      onAskPlace: () => undefined,
    });
    const mounted = mountEditorView(canvas, {
      frames: new FakeFrames(),
      document: blankDocument(SIZE),
      onNote: () => undefined,
      observeSize: () => () => undefined,
    });
    if ("message" in mounted) throw new Error(mounted.message);
    editor = mounted;
    mounted.syncSize();
    input.commit(withLawn(SQUARE, blankDocument(SIZE)));
    const at = (p: Pt, timeStamp = 0) => {
      const s = project(mounted.view.camera.camera, p);
      return { pointerId: 1, button: 0, clientX: s.x, clientY: s.y, timeStamp };
    };
    const tap = (p: Pt, timeStamp = 0): void => {
      canvas.fire("pointerdown", at(p, timeStamp));
      canvas.fire("pointerup", at(p, timeStamp));
    };
    return { canvas, input, at, tap, statusLine };
  }

  it("adds a corner on a side of the selected shape as one History step", () => {
    const t = setup();
    t.tap({ x: 200, y: 200 });
    t.tap({ x: 200, y: 100 }, 1000);
    expect(lawn(t.input.history.present)).toEqual(SQUARE);
    t.tap({ x: 200, y: 100 }, 1100);
    const now = lawn(t.input.history.present);
    expect(now).toHaveLength(5);
    expect(now[1]!.x).toBeCloseTo(200, 3);
    expect(now[1]!.y).toBeCloseTo(100, 3);
    expect(t.input.state.selection).toEqual({ type: "ground", id: "ground-1", vertex: 1 });
    expect(t.statusLine.textContent).toBe(status.cornerAdded);
    t.input.history.undo();
    expect(lawn(t.input.history.present)).toEqual(SQUARE);
  });

  it("adds none for two slow taps, nor for a tap after a drag", () => {
    const t = setup();
    t.tap({ x: 200, y: 200 });
    t.tap({ x: 200, y: 100 }, 1000);
    t.tap({ x: 200, y: 100 }, 5000);
    expect(lawn(t.input.history.present)).toEqual(SQUARE);
    // A drag of the shape, then at once a tap where the drag ended.
    t.canvas.fire("pointerdown", t.at({ x: 200, y: 200 }, 9000));
    t.canvas.fire("pointermove", t.at({ x: 200, y: 260 }, 9000));
    t.canvas.fire("pointerup", t.at({ x: 200, y: 260 }, 9000));
    const moved = lawn(t.input.history.present);
    expect(moved).toHaveLength(4);
    t.tap({ x: 200, y: 360 }, 9050);
    expect(lawn(t.input.history.present)).toHaveLength(4);
  });
});

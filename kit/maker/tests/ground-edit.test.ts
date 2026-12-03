// Moving and reshaping a ground shape: the model commands, the Select tool
// (press, drag, arrow keys, Tab) and the rule for what a press on the ground
// does on the page (pan, or take hold of the selected shape).

import { describe, expect, it } from "vitest";

import { blankDocument } from "../src/model/blank.js";
import { GROUND_PRESETS, addGround, moveGround, moveGroundVertex } from "../src/model/ground.js";
import { createToolState, step, tabList } from "../src/model/tool-machine.js";
import type { ToolState } from "../src/model/tool-machine.js";
import type { Document, Pt } from "../src/model/types.js";
import { mountEditorView, project, selectionOutline } from "../src/ui/editor-view.js";
import type { MountedEditor } from "../src/ui/editor-view.js";
import { mountInput } from "../src/ui/input.js";
import { selectionText } from "../src/voice.js";
import { FakeCanvasElement, FakeFrames } from "./fake-canvas.js";
import { emptyDocument } from "./generators.js";

const SQUARE = [
  { x: 100, y: 100 },
  { x: 300, y: 100 },
  { x: 300, y: 300 },
  { x: 100, y: 300 },
];

function withLawn(base: Document = { ...emptyDocument(), size: { width: 800, height: 600 } }): Document {
  const made = addGround(base, GROUND_PRESETS.grass, SQUARE);
  if ("error" in made) throw new Error(made.error);
  return made.doc;
}

const corners = (doc: Document): readonly Pt[] => doc.groundAreas?.[0]?.polygon ?? [];

describe("moving a ground shape in the model", () => {
  const doc = withLawn();

  it("moves the whole shape, and keeps its colour and id", () => {
    const moved = moveGround(doc, "ground-1", 50, -20).doc;
    expect(corners(moved)).toEqual(SQUARE.map((p) => ({ x: p.x + 50, y: p.y - 20 })));
    expect(moved.groundAreas?.[0]).toMatchObject({ id: "ground-1", color: GROUND_PRESETS.grass });
    expect(corners(doc)).toEqual(SQUARE);
  });

  it("cuts a move short at the edge of the map, so the shape keeps its form", () => {
    const moved = moveGround(doc, "ground-1", -500, 1000).doc;
    expect(corners(moved)).toEqual(SQUARE.map((p) => ({ x: p.x - 100, y: p.y + 300 })));
  });

  it("gives the same Document for no travel, an unknown shape and a shape as wide as the map", () => {
    expect(moveGround(doc, "ground-1", 0, 0).doc).toBe(doc);
    expect(moveGround(doc, "ground-9", 10, 10).doc).toBe(doc);
    const land = addGround({ ...emptyDocument(), size: { width: 800, height: 600 } }, GROUND_PRESETS.grass, [
      { x: 0, y: 0 },
      { x: 800, y: 0 },
      { x: 800, y: 600 },
      { x: 0, y: 600 },
    ]).doc;
    expect(moveGround(land, "ground-1", 40, 40).doc).toBe(land);
    expect(moveGround(doc, "ground-1", Number.NaN, 0)).toEqual({ doc, error: "bad-number" });
  });

  it("moves one corner, kept inside the map, and leaves the others", () => {
    const moved = moveGroundVertex(doc, "ground-1", 2, { x: 900, y: 420 }).doc;
    expect(corners(moved)).toEqual([SQUARE[0], SQUARE[1], { x: 800, y: 420 }, SQUARE[3]]);
    expect(moveGroundVertex(doc, "ground-1", 2, { x: 300, y: 300 }).doc).toBe(doc);
    expect(moveGroundVertex(doc, "ground-1", 4, { x: 10, y: 10 }).doc).toBe(doc);
    expect(moveGroundVertex(doc, "ground-9", 0, { x: 10, y: 10 }).doc).toBe(doc);
    expect(moveGroundVertex(doc, "ground-1", 0, { x: Number.NaN, y: 1 })).toEqual({ doc, error: "bad-number" });
  });
});

describe("the Select tool on a ground shape", () => {
  const press = (state: ToolState, point: Pt): ToolState => step(state, { type: "pointerDown", point }).state;
  const release = (state: ToolState, point: Pt) => step(state, { type: "pointerUp", point });
  const key = (state: ToolState, name: string) =>
    step(state, { type: "key", key: name, shift: false, ctrl: false, alt: false, meta: false } as never);

  function selected(): ToolState {
    const state = press(createToolState(withLawn()), { x: 200, y: 200 });
    return release(state, { x: 200, y: 200 }).state;
  }

  it("only selects on the first press; a press on the selected shape takes hold of it", () => {
    const first = press(createToolState(withLawn()), { x: 200, y: 200 });
    expect(first.selection).toEqual({ type: "ground", id: "ground-1" });
    expect(first.drag).toBeNull();
    const second = press(selected(), { x: 200, y: 200 });
    expect(second.drag?.item).toEqual({ type: "ground", id: "ground-1" });
  });

  it("drags the selected shape as one History step, and none for a press without travel", () => {
    let state = press(selected(), { x: 200, y: 200 });
    const still = release(state, { x: 200, y: 200 });
    expect(still.commands).toEqual([]);

    state = press(selected(), { x: 200, y: 200 });
    const moving = step(state, { type: "pointerMove", point: { x: 230, y: 250 } });
    expect(moving.commands.map((c) => c.type)).toEqual(["working"]);
    const done = release(moving.state, { x: 230, y: 250 });
    expect(done.commands).toHaveLength(1);
    const commit = done.commands[0]!;
    expect(commit.type === "commit" && commit.label).toBe("move");
    expect(corners(done.state.doc)).toEqual(SQUARE.map((p) => ({ x: p.x + 30, y: p.y + 50 })));
    expect(done.state.selection).toEqual({ type: "ground", id: "ground-1" });
    expect(done.state.drag).toBeNull();
  });

  it("drags a corner of the selected shape, and Escape puts it back", () => {
    let state = press(selected(), { x: 100, y: 100 });
    expect(state.selection).toEqual({ type: "ground", id: "ground-1", vertex: 0 });
    state = step(state, { type: "pointerMove", point: { x: 60, y: 80 } }).state;
    expect(corners(state.doc)).toEqual([{ x: 60, y: 80 }, SQUARE[1], SQUARE[2], SQUARE[3]]);
    const back = key(state, "Escape").state;
    expect(corners(back.doc)).toEqual(SQUARE);
    expect(back.drag).toBeNull();
    const done = release(state, { x: 60, y: 80 });
    expect(done.commands.map((c) => c.type)).toEqual(["commit"]);
  });

  it("does not take a corner of a shape that is not selected", () => {
    const state = press(createToolState(withLawn()), { x: 100, y: 100 });
    expect(state.selection?.vertex).toBeUndefined();
    expect(state.drag).toBeNull();
  });

  it("moves the shape, or the selected corner, with the arrow keys as History steps", () => {
    const right = key(selected(), "ArrowRight");
    expect(right.commands.map((c) => c.type)).toEqual(["commit"]);
    const travel = corners(right.state.doc)[0]!.x - 100;
    expect(travel).toBeGreaterThan(0);
    expect(corners(right.state.doc)).toEqual(SQUARE.map((p) => ({ x: p.x + travel, y: p.y })));

    const corner: ToolState = { ...selected(), selection: { type: "ground", id: "ground-1", vertex: 1 } };
    const down = key(corner, "ArrowDown");
    expect(corners(down.state.doc)).toEqual([SQUARE[0], { x: 300, y: 100 + travel }, SQUARE[2], SQUARE[3]]);
  });

  it("lets Tab reach each corner of the selected shape, and names a corner", () => {
    const doc = withLawn();
    const plain = tabList(doc, null);
    const list = tabList(doc, { type: "ground", id: "ground-1" });
    expect(list).toHaveLength(plain.length + 4);
    const at = list.findIndex((r) => r.type === "ground" && r.vertex === undefined);
    expect(list.slice(at + 1, at + 5)).toEqual([0, 1, 2, 3].map((vertex) => ({ type: "ground", id: "ground-1", vertex })));
    expect(selectionText(doc, { type: "ground", id: "ground-1", vertex: 2 })).toBe("Corner 3 of ground shape ground-1.");
    expect(selectionOutline(doc, { type: "ground", id: "ground-1", vertex: 2 })).toEqual({
      kind: "point",
      at: { x: 300, y: 300 },
      vertex: true,
    });
  });
});

describe("a press on the ground on the page", () => {
  function setup() {
    const canvas = new FakeCanvasElement();
    canvas.clientWidth = 800;
    canvas.clientHeight = 600;
    const text = () => ({ textContent: "" as string | null });
    const button = () => ({ disabled: false, setAttribute: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined });
    let editor: MountedEditor | undefined;
    const size = { width: 800, height: 600 };
    const input = mountInput(canvas, {
      document: blankDocument(size),
      editor: () => editor as MountedEditor,
      statusLine: text(),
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
      document: blankDocument(size),
      onNote: () => undefined,
      observeSize: () => () => undefined,
    });
    if ("message" in mounted) throw new Error(mounted.message);
    editor = mounted;
    mounted.syncSize();
    input.commit(withLawn(blankDocument(size)));
    const at = (p: Pt, id = 1) => {
      const s = project(mounted.view.camera.camera, p);
      return { pointerId: id, button: 0, clientX: s.x, clientY: s.y };
    };
    return { canvas, input, at };
  }

  it("selects the shape and pans on the first press, so a map covered by ground can still be panned", () => {
    const t = setup();
    // The editor takes the press: the drag that follows pans.
    expect(t.canvas.fire("pointerdown", t.at({ x: 200, y: 200 }))).toBe(true);
    expect(t.input.state.selection).toEqual({ type: "ground", id: "ground-1" });
    t.canvas.fire("pointermove", t.at({ x: 260, y: 240 }));
    t.canvas.fire("pointerup", t.at({ x: 260, y: 240 }));
    expect(corners(t.input.history.present)).toEqual(SQUARE);
  });

  it("moves the selected shape on the next press and drag, without panning", () => {
    const t = setup();
    t.canvas.fire("pointerdown", t.at({ x: 200, y: 200 }));
    t.canvas.fire("pointerup", t.at({ x: 200, y: 200 }));
    const down = t.at({ x: 200, y: 200 });
    const to = t.at({ x: 240, y: 230 });
    expect(t.canvas.fire("pointerdown", down)).toBe(false);
    t.canvas.fire("pointermove", to);
    t.canvas.fire("pointerup", to);
    const moved = corners(t.input.history.present);
    expect(moved[0]!.x).toBeCloseTo(140, 3);
    expect(moved[0]!.y).toBeCloseTo(130, 3);
    expect(moved[2]!.x).toBeCloseTo(340, 3);
  });

  it("takes a corner of the selected shape instead of panning, also just outside the shape", () => {
    const t = setup();
    t.canvas.fire("pointerdown", t.at({ x: 200, y: 200 }));
    t.canvas.fire("pointerup", t.at({ x: 200, y: 200 }));
    // Two units outside the corner: no shape is under the pointer, the corner handle is.
    expect(t.canvas.fire("pointerdown", t.at({ x: 98, y: 98 }))).toBe(false);
    expect(t.input.state.selection).toEqual({ type: "ground", id: "ground-1", vertex: 0 });
    t.canvas.fire("pointerup", t.at({ x: 98, y: 98 }));
  });
});

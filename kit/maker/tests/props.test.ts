import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { WIRED_TOOLS } from "../src/keys.js";
import {
  addBlock,
  BLOCK_DEFAULTS,
  BLOCK_KINDS,
  deleteBlock,
  isBlockProp,
  moveBlock,
  setBlockColour,
  wallColour,
  setBlockDepth,
  setBlockHeight,
  setBlockKind,
  setBlockRotation,
  setBlockWidth,
} from "../src/model/props.js";
import { documentToText } from "../src/model/serialize.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { ToolEvent, ToolState } from "../src/model/tool-machine.js";
import type { Document, PropData } from "../src/model/types.js";
import { mountBlockDetails } from "../src/ui/block-details.js";
import { propErrors, selectionText, statusTool, status, hint } from "../src/voice.js";
import { emptyDocument } from "./generators.js";
import { FakeBox, FakeButton, FakeField, FakeNote, FakeSelect } from "./fake-dom.js";

const TREE: PropData = { id: "t1", kind: "tree", x: 50, y: 60, width: 4, height: 4, rotationDegrees: 0 };
const PART: PropData = { id: "bld-1-1", kind: "building", x: 90, y: 90, width: 8, height: 8, rotationDegrees: 0 };

function withBlock(): Document {
  const base: Document = { ...emptyDocument(), props: [TREE, PART] };
  const r = addBlock(base, "house", { x: 100, y: 100 });
  if ("error" in r) throw new Error(r.error);
  return r.doc;
}

describe("addBlock", () => {
  for (const kind of BLOCK_KINDS) {
    it(`gives a ${kind} its default width, depth and block height`, () => {
      const r = addBlock(emptyDocument(), kind, { x: 10, y: 20 });
      if ("error" in r) throw new Error(r.error);
      const d = BLOCK_DEFAULTS[kind];
      expect(r.prop).toEqual({
        id: "x1",
        kind,
        x: 10,
        y: 20,
        width: d.width,
        height: d.depth,
        rotationDegrees: 0,
        blockHeight: d.blockHeight,
      });
    });
  }

  it("uses the numbers of Requirement 13.2", () => {
    expect(BLOCK_DEFAULTS).toEqual({
      building: { width: 24, depth: 20, blockHeight: 12 },
      house: { width: 16, depth: 14, blockHeight: 6 },
      tower: { width: 12, depth: 12, blockHeight: 24 },
      "wall-block": { width: 20, depth: 4, blockHeight: 3 },
    });
  });

  it("keeps the block inside the map, refuses a bad kind or point, and loads", () => {
    const doc = emptyDocument();
    const r = addBlock(doc, "tower", { x: -5, y: 9999 });
    if ("error" in r) throw new Error(r.error);
    expect(r.prop).toMatchObject({ x: 0, y: doc.size.height });
    expect(addBlock(doc, "tree" as never, { x: 1, y: 1 })).toEqual({ doc, error: "bad-kind" });
    expect(addBlock(doc, "house", { x: NaN, y: 1 })).toEqual({ doc, error: "bad-number" });
    expect("errors" in new Engine().loadMap(documentToText(r.doc))).toBe(false);
  });
});

describe("changing a block", () => {
  it("sets width, depth, block height and rotation", () => {
    let doc = withBlock();
    const id = "x1";
    doc = setBlockWidth(doc, id, 30).doc;
    doc = setBlockDepth(doc, id, 31).doc;
    doc = setBlockHeight(doc, id, 0).doc;
    doc = setBlockRotation(doc, id, -45).doc;
    expect(doc.props.find((p) => p.id === id)).toMatchObject({ width: 30, height: 31, blockHeight: 0, rotationDegrees: -45 });
  });

  it("keeps the old value and gives an error for a bad number", () => {
    const doc = withBlock();
    for (const bad of [0, -1, NaN, Infinity]) {
      expect(setBlockWidth(doc, "x1", bad)).toEqual({ doc, error: "bad-size" });
      expect(setBlockDepth(doc, "x1", bad)).toEqual({ doc, error: "bad-size" });
    }
    expect(setBlockHeight(doc, "x1", -0.5)).toEqual({ doc, error: "bad-block-height" });
    expect(setBlockHeight(doc, "x1", NaN)).toEqual({ doc, error: "bad-block-height" });
    expect(setBlockRotation(doc, "x1", NaN)).toEqual({ doc, error: "bad-rotation" });
  });

  it("gives the same Document when nothing changes", () => {
    const doc = withBlock();
    expect(setBlockWidth(doc, "x1", 16).doc).toBe(doc);
    expect(setBlockKind(doc, "x1", "house").doc).toBe(doc);
    expect(setBlockWidth(doc, "nope", 5).doc).toBe(doc);
  });

  it("moves inside the map and deletes", () => {
    const doc = withBlock();
    const moved = moveBlock(doc, "x1", { x: 5000, y: 20 });
    expect(moved.doc.props.find((p) => p.id === "x1")).toMatchObject({ x: doc.size.width, y: 20 });
    expect(moveBlock(doc, "x1", { x: NaN, y: 0 })).toEqual({ doc, error: "bad-number" });
    expect(deleteBlock(doc, "x1").doc.props.map((p) => p.id)).toEqual(["t1", "bld-1-1"]);
  });

  it("never changes or deletes a Prop of another kind or a Building part", () => {
    const doc = withBlock();
    expect(isBlockProp(TREE)).toBe(false);
    expect(isBlockProp(PART)).toBe(false);
    for (const id of ["t1", "bld-1-1"]) {
      expect(setBlockWidth(doc, id, 9).doc).toBe(doc);
      expect(setBlockKind(doc, id, "tower").doc).toBe(doc);
      expect(moveBlock(doc, id, { x: 1, y: 1 }).doc).toBe(doc);
      expect(deleteBlock(doc, id).doc).toBe(doc);
    }
  });
});

describe("Block Tool", () => {
  const down = (x: number, y: number): ToolEvent => ({ type: "pointerDown", point: { x, y } });
  const key = (k: string, shift = false): ToolEvent => ({ type: "key", key: k, shift });
  const blockState = (doc: Document = emptyDocument()): ToolState => step({ ...createToolState(doc) }, key("b")).state;

  it("is wired, has key B and a one-line hint", () => {
    expect(WIRED_TOOLS).toContain("block");
    expect(blockState().tool).toBe("block");
    expect(statusTool("block")).toMatch(/^Block tool\. Click to drop a block/);
    expect(hint("bad-size")).toBe(propErrors["bad-size"]);
  });

  it("a click drops one block of the chosen kind, selects it and keeps the tool", () => {
    let s = step(blockState(), { type: "choose", choice: { blockKind: "tower" } }).state;
    const r = step(s, down(120, 80));
    s = r.state;
    expect(r.commands).toEqual([{ type: "commit", doc: s.doc, label: "block" }]);
    expect(s.doc.props).toMatchObject([{ id: "x1", kind: "tower", x: 120, y: 80, blockHeight: 24 }]);
    expect(s.selection).toEqual({ type: "prop", id: "x1" });
    expect(s.tool).toBe("block");
  });

  it("a click outside the map and an unknown kind add nothing", () => {
    const out = step(blockState(), down(-10, 10));
    expect(out.commands).toEqual([]);
    expect(out.hints).toEqual([{ code: "outside-area" }]);
    const same = step(blockState(), { type: "choose", choice: { blockKind: "tree" as never } });
    expect(same.state.blockKind).toBe("building");
  });

  it("Space drops a block at the keyboard cursor", () => {
    const s = blockState();
    const r = step(step(s, key("ArrowRight")).state, key(" "));
    expect(r.state.doc.props).toHaveLength(1);
    expect(r.commands).toHaveLength(1);
  });

  it("Select drags a block and the arrows move it; Escape in a drag restores it", () => {
    let s = step(blockState(), down(100, 100)).state;
    s = { ...s, tool: "select", selection: null };
    s = step(s, down(100, 100)).state;
    expect(s.drag).not.toBeNull();
    s = step(s, { type: "pointerMove", point: { x: 140, y: 110 } }).state;
    expect(s.doc.props[0]).toMatchObject({ x: 140, y: 110 });
    const up = step(s, { type: "pointerUp", point: { x: 140, y: 110 } });
    expect(up.commands).toEqual([{ type: "commit", doc: up.state.doc, label: "move" }]);
    const arrow = step(up.state, key("ArrowLeft"));
    expect(arrow.state.doc.props[0]).toMatchObject({ x: 130, y: 110 });
    expect(arrow.commands).toHaveLength(1);
  });

  it("Delete removes a selected block", () => {
    let s = step(blockState(), down(100, 100)).state;
    s = { ...s, tool: "select" };
    const r = step(s, key("Delete"));
    expect(r.state.doc.props).toEqual([]);
    expect(r.commands[0]).toMatchObject({ type: "commit", label: "delete" });
  });

  it("Select keeps a Prop of another kind: it is selected but not dragged, moved or deleted", () => {
    const doc: Document = { ...emptyDocument(), props: [TREE] };
    let s = createToolState(doc);
    s = step(s, down(50, 60)).state;
    expect(s.selection).toEqual({ type: "prop", id: "t1" });
    expect(s.drag).toBeNull();
    const arrow = step(s, key("ArrowRight"));
    expect(arrow.commands).toEqual([]);
    expect(arrow.hints).toEqual([{ code: "prop-kept" }]);
    const del = step(s, key("Delete"));
    expect(del.commands).toEqual([]);
    expect(del.state.doc.props).toEqual([TREE]);
    expect(hint("prop-kept")).toMatch(/kept unchanged/);
  });
});

describe("voice for blocks", () => {
  it("describes a block and lists a Prop of another kind as unchanged", () => {
    const doc = withBlock();
    expect(selectionText(doc, { type: "prop", id: "x1" })).toBe("Block x1, house, 16 by 14, 6 high, at 100, 100.");
    expect(selectionText(doc, { type: "prop", id: "t1" })).toContain("kept unchanged");
    expect(selectionText(doc, { type: "prop", id: "bld-1-1" })).toContain("kept unchanged");
    expect(status.blockAdded).toBe("Block added.");
  });
});

describe("the colour of a block", () => {
  it("gives the roof the colour and the walls a darker shade, and keeps the rest", () => {
    const doc = withBlock();
    const before = doc.props.find((p) => p.id === "x1") as PropData;
    const result = setBlockColour(doc, "x1", "#C86450");
    const after = result.doc.props.find((p) => p.id === "x1") as PropData;
    expect(after).toEqual({ ...before, color: "#c86450", sideColor: "#a05040" });
    expect(wallColour("#ffffff")).toBe("#cccccc");
    expect(wallColour("#000000")).toBe("#000000");
    expect(doc.props.find((p) => p.id === "x1")).toBe(before);
  });

  it("takes the colour away again, and the block is as it was", () => {
    const doc = withBlock();
    const coloured = setBlockColour(doc, "x1", "#c86450").doc;
    const plain = setBlockColour(coloured, "x1", null).doc;
    expect(plain.props).toEqual(doc.props);
    expect("color" in (plain.props.find((p) => p.id === "x1") as PropData)).toBe(false);
  });

  it("gives the same Document for the colour it has, no colour to take, an unknown block and another Prop", () => {
    const doc = withBlock();
    const coloured = setBlockColour(doc, "x1", "#c86450").doc;
    expect(setBlockColour(coloured, "x1", "#C86450").doc).toBe(coloured);
    expect(setBlockColour(doc, "x1", null).doc).toBe(doc);
    expect(setBlockColour(doc, "nope", "#c86450").doc).toBe(doc);
    expect(setBlockColour(doc, "t1", "#c86450").doc).toBe(doc);
    expect(setBlockColour(doc, "bld-1-1", "#c86450").doc).toBe(doc);
  });

  it("refuses what is not a colour", () => {
    const doc = withBlock();
    for (const bad of ["red", "#fff", "#12345g", "", "c86450"]) {
      expect(setBlockColour(doc, "x1", bad)).toEqual({ doc, error: "bad-colour" });
    }
  });

  it("is kept in the map file and read by the kit", () => {
    const doc = setBlockColour(withBlock(), "x1", "#c86450").doc;
    const text = documentToText(doc);
    const saved = JSON.parse(text).props.find((p: PropData) => p.id === "x1");
    expect([saved.color, saved.sideColor]).toEqual(["#c86450", "#a05040"]);
    expect("errors" in new Engine().loadMap(text)).toBe(false);
  });
});

describe("Details panel for a block", () => {
  it("shows the block's colour, changes it as one History step and takes it away again", () => {
    const m = mount(withBlock());
    m.details.show(m.doc(), { type: "prop", id: "x1" });
    expect(m.f.colour.value).toBe("#c9c2ae");
    m.edit(m.f.colour, "#c86450");
    expect(m.commits).toHaveLength(1);
    expect(m.doc().props.find((p) => p.id === "x1")?.sideColor).toBe("#a05040");
    expect(m.f.statusLine.textContent).toBe(status.blockColourChanged);
    m.edit(m.f.colour, "#c86450");
    expect(m.commits).toHaveLength(1);
    m.details.show(m.doc(), { type: "prop", id: "x1" });
    expect(m.f.colour.value).toBe("#c86450");
    m.f.plain.fire("click");
    expect(m.commits).toHaveLength(2);
    expect(m.doc().props.find((p) => p.id === "x1")?.color).toBeUndefined();
    expect(m.f.statusLine.textContent).toBe(status.blockColourPlain);
    m.f.plain.fire("click");
    expect(m.commits).toHaveLength(2);
    expect(m.f.statusLine.textContent).toBe(status.blockColourAlreadyPlain);
  });

  function mount(doc: Document) {
    let current = doc;
    const commits: Document[] = [];
    const f = {
      form: new FakeBox(),
      kind: new FakeSelect(),
      width: new FakeField(),
      depth: new FakeField(),
      height: new FakeField(),
      rotation: new FakeField(),
      colour: new FakeField(),
      plain: new FakeButton(),
      del: new FakeButton(),
      error: new FakeNote(),
      statusLine: new FakeNote(),
    };
    const details = mountBlockDetails({
      form: f.form,
      kindField: f.kind,
      widthField: f.width,
      depthField: f.depth,
      heightField: f.height,
      rotationField: f.rotation,
      colourField: f.colour,
      plainColourButton: f.plain,
      deleteButton: f.del,
      errorLine: f.error,
      statusLine: f.statusLine,
      getDocument: () => current,
      commit: (d) => {
        current = d;
        commits.push(d);
      },
    });
    const edit = (field: FakeField, text: string): void => {
      field.value = text;
      field.fire("change");
    };
    return { f, details, commits, edit, doc: () => current };
  }

  it("shows the fields for a block only, filled from it", () => {
    const m = mount(withBlock());
    m.details.show(m.doc(), { type: "prop", id: "t1" });
    expect(m.f.form.hidden).toBe(true);
    m.details.show(m.doc(), { type: "prop", id: "x1" });
    expect(m.f.form.hidden).toBe(false);
    expect([m.f.kind.value, m.f.width.value, m.f.depth.value, m.f.height.value, m.f.rotation.value]).toEqual([
      "house",
      "16",
      "14",
      "6",
      "0",
    ]);
  });

  it("a good number is one History step; a bad one says why and puts the old value back", () => {
    const m = mount(withBlock());
    m.details.show(m.doc(), { type: "prop", id: "x1" });
    m.edit(m.f.height, "9");
    expect(m.commits).toHaveLength(1);
    expect(m.doc().props.find((p) => p.id === "x1")?.blockHeight).toBe(9);
    m.edit(m.f.width, "0");
    expect(m.commits).toHaveLength(1);
    expect(m.f.error.textContent).toBe(propErrors["bad-size"]);
    expect(m.f.error.hidden).toBe(false);
    expect(m.f.width.value).toBe("16");
    m.edit(m.f.height, "");
    expect(m.f.error.textContent).toBe(propErrors["bad-block-height"]);
    expect(m.f.height.value).toBe("9");
    m.edit(m.f.rotation, "abc");
    expect(m.f.error.textContent).toBe(propErrors["bad-rotation"]);
    m.edit(m.f.rotation, "90");
    expect(m.f.error.hidden).toBe(true);
    expect(m.commits).toHaveLength(2);
  });

  it("changes the kind and deletes", () => {
    const m = mount(withBlock());
    m.details.show(m.doc(), { type: "prop", id: "x1" });
    m.f.kind.choose("tower");
    expect(m.doc().props.find((p) => p.id === "x1")?.kind).toBe("tower");
    m.f.del.click();
    expect(m.doc().props.map((p) => p.id)).toEqual(["t1", "bld-1-1"]);
  });
});

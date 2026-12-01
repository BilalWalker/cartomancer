import { describe, expect, it } from "vitest";
import { actionFor, comboOf, KEY_TABLE, TOOL_KEYS } from "../src/keys.js";
import { createToolState, step, withDocument } from "../src/model/tool-machine.js";
import type { ToolEvent, ToolState, ToolCommand } from "../src/model/tool-machine.js";
import type { Document } from "../src/model/types.js";
import { emptyDocument } from "./generators.js";

const down = (x: number, y: number): ToolEvent => ({ type: "pointerDown", point: { x, y } });
const move = (x: number, y: number): ToolEvent => ({ type: "pointerMove", point: { x, y } });
const up = (x: number, y: number): ToolEvent => ({ type: "pointerUp", point: { x, y } });
const dbl = (x: number, y: number): ToolEvent => ({ type: "doubleClick", point: { x, y } });
const key = (k: string, extra: { shift?: boolean; ctrl?: boolean } = {}): ToolEvent => ({ type: "key", key: k, ...extra });

interface Run {
  state: ToolState;
  commands: ToolCommand[];
  hints: string[];
}

function run(start: ToolState, events: ToolEvent[]): Run {
  let state = start;
  const commands: ToolCommand[] = [];
  const hints: string[] = [];
  for (const e of events) {
    const r = step(state, e);
    state = r.state;
    commands.push(...r.commands);
    hints.push(...r.hints.map((h) => h.code));
  }
  return { state, commands, hints };
}

const commits = (r: Run) => r.commands.filter((c) => c.type === "commit");

function roadState(): ToolState {
  return step(createToolState(emptyDocument()), key("r")).state;
}

/** A Document with one road n1 (100,100) to n2 (300,100). */
function oneRoad(): Document {
  const r = run(roadState(), [down(100, 100), down(300, 100), key("Enter")]);
  return r.state.doc;
}

describe("road tool", () => {
  it("click, click, Enter makes one History step with one road", () => {
    const r = run(roadState(), [down(100, 100), down(300, 100), key("Enter")]);
    expect(commits(r)).toHaveLength(1);
    expect(r.state.doc.roads).toHaveLength(1);
    expect(r.state.doc.nodes).toHaveLength(2);
    expect(r.state.drawing).toEqual([]);
  });

  it("three points make two roads in one step", () => {
    const r = run(roadState(), [down(100, 100), down(300, 100), down(300, 300), key("Enter")]);
    expect(commits(r)).toHaveLength(1);
    expect(r.state.doc.roads).toHaveLength(2);
  });

  it("Escape cancels the road and changes nothing", () => {
    const before = roadState();
    const r = run(before, [down(100, 100), down(300, 100), key("Escape")]);
    expect(commits(r)).toHaveLength(0);
    expect(r.state.drawing).toEqual([]);
    expect(r.state.doc).toBe(before.doc);
    expect(r.state.tool).toBe("road");
  });

  it("a double click finishes the road", () => {
    const r = run(roadState(), [down(100, 100), down(300, 100), down(300, 100), dbl(300, 100)]);
    expect(commits(r)).toHaveLength(1);
    expect(r.state.doc.roads).toHaveLength(1);
    expect(r.hints).toContain("doubled-point");
  });

  it("Enter with one point says a road needs two points", () => {
    const r = run(roadState(), [down(100, 100), key("Enter")]);
    expect(commits(r)).toHaveLength(0);
    expect(r.hints).toContain("road-needs-two-points");
  });

  it("an out-of-area click is ignored", () => {
    const r = run(roadState(), [down(-5, 100), down(100, 9999)]);
    expect(r.state.drawing).toEqual([]);
    expect(r.hints).toEqual(["outside-area", "outside-area"]);
  });

  it("Space and arrows draw a road with the keyboard", () => {
    const r = run(roadState(), [
      key("ArrowLeft", { shift: true }),
      key(" "),
      key("ArrowRight", { shift: true }),
      key("ArrowRight", { shift: true }),
      key(" "),
      key("Enter"),
    ]);
    expect(commits(r)).toHaveLength(1);
    expect(r.state.doc.roads).toHaveLength(1);
    const [a, b] = r.state.doc.nodes;
    expect(b!.x - a!.x).toBe(200);
  });

  it("the chosen kind and width are written in the road", () => {
    const s0 = roadState();
    const r = run(s0, [
      { type: "choose", choice: { roadKind: "footpath" } },
      down(100, 100),
      down(200, 100),
      key("Enter"),
    ]);
    expect(r.state.doc.roads[0]).toMatchObject({ kind: "footpath", width: 3 });
    const bad = step(r.state, { type: "choose", choice: { roadWidth: 0 } });
    expect(bad.hints).toEqual([{ code: "bad-number" }]);
  });

  it("a road ending on a road makes a junction in the same step", () => {
    const doc = oneRoad();
    const s = run(withDocument(roadState(), doc), [down(200, 300), down(200, 100), key("Enter")]);
    expect(s.state.doc.roads).toHaveLength(3);
    expect(commits(s)).toHaveLength(1);
  });
});

describe("select tool", () => {
  const selectState = () => createToolState(oneRoad());

  it("a click selects the nearest item, a node before a road", () => {
    const r = run(selectState(), [down(100, 100)]);
    expect(r.state.selection).toEqual({ type: "node", id: "n1" });
    const r2 = run(selectState(), [down(200, 103)]);
    expect(r2.state.selection).toEqual({ type: "road", id: "r1" });
    const r3 = run(r2.state, [up(200, 103), down(200, 400)]);
    expect(r3.state.selection).toBeNull();
  });

  it("dragging a node moves it as one step", () => {
    const r = run(selectState(), [down(100, 100), move(120, 130), move(150, 160), up(150, 160)]);
    expect(commits(r)).toHaveLength(1);
    expect(r.commands.filter((c) => c.type === "working")).toHaveLength(2);
    const n1 = r.state.doc.nodes.find((n) => n.id === "n1")!;
    expect(n1).toMatchObject({ x: 150, y: 160 });
    expect(r.state.doc.roads).toHaveLength(1);
    expect(r.state.drag).toBeNull();
  });

  it("a click without movement makes no step", () => {
    const r = run(selectState(), [down(100, 100), up(100, 100)]);
    expect(commits(r)).toHaveLength(0);
  });

  it("Escape during a drag restores the start", () => {
    const s = selectState();
    const r = run(s, [down(100, 100), move(150, 160), key("Escape")]);
    expect(commits(r)).toHaveLength(0);
    expect(r.state.doc).toBe(s.doc);
    expect(r.state.drag).toBeNull();
  });

  it("Delete removes the selection as one step", () => {
    const r = run(selectState(), [down(100, 100), up(100, 100), key("Delete")]);
    expect(commits(r)).toHaveLength(1);
    expect(r.state.doc.nodes).toHaveLength(1);
    expect(r.state.doc.roads).toHaveLength(0);
    expect(r.state.selection).toBeNull();
  });

  it("Delete with nothing selected does nothing", () => {
    expect(commits(run(selectState(), [key("Backspace")]))).toHaveLength(0);
  });

  it("arrows move the selected node by a Grid_Step, ten with Shift", () => {
    const s = step(selectState(), { type: "choose", choice: { gridStep: 20 } }).state;
    const r = run(s, [down(100, 100), up(100, 100), key("ArrowRight"), key("ArrowDown", { shift: true })]);
    expect(commits(r)).toHaveLength(2);
    expect(r.state.doc.nodes.find((n) => n.id === "n1")).toMatchObject({ x: 120, y: 300 });
  });

  it("an arrow with nothing selected pans", () => {
    const r = run(selectState(), [key("ArrowUp")]);
    expect(r.commands).toEqual([{ type: "pan", dx: 0, dy: -10 }]);
  });

  it("an out-of-area click is ignored and keeps the selection", () => {
    const r = run(selectState(), [down(100, 100), up(100, 100), down(-1, -1)]);
    expect(r.state.selection).toEqual({ type: "node", id: "n1" });
    expect(r.hints).toEqual(["outside-area"]);
  });

  it("Tab visits the next item", () => {
    const r = run(selectState(), [key("Tab"), key("Tab"), key("Tab")]);
    expect(r.state.selection).toEqual({ type: "road", id: "r1" });
    expect(run(r.state, [key("Tab", { shift: true })]).state.selection).toEqual({ type: "node", id: "n2" });
  });

  it("undo, redo, zoom and help become commands", () => {
    const r = run(selectState(), [key("z", { ctrl: true }), key("y", { ctrl: true }), key("0"), key("?", { shift: true })]);
    expect(r.commands.map((c) => c.type)).toEqual(["undo", "redo", "zoom", "help"]);
  });

  it("a tool key switches the tool; tools not wired yet are ignored", () => {
    const s = selectState();
    expect(step(s, key("r")).state.tool).toBe("road");
    expect(step(s, key("p")).state.tool).toBe("place");
    expect(step(s, key("a")).state.tool).toBe("select");
  });
});

describe("place tool", () => {
  const placeState = () => step(createToolState(emptyDocument()), key("p")).state;
  const asks = (r: Run) => r.commands.filter((c) => c.type === "askPlace");
  const named = (at = { x: 120, y: 80 }): ToolEvent => ({ type: "addPlace", at, name: "Bank", category: "service" });

  it("the key P and the tool choice switch to the Place Tool", () => {
    expect(placeState().tool).toBe("place");
    expect(step(createToolState(emptyDocument()), { type: "choose", choice: { tool: "place" } }).state.tool).toBe("place");
  });

  it("a click asks for a name at that point and changes nothing yet", () => {
    const s = placeState();
    const r = run(s, [down(120, 80)]);
    expect(r.commands).toEqual([{ type: "askPlace", at: { x: 120, y: 80 } }]);
    expect(r.state.doc).toBe(s.doc);
  });

  it("the answer adds one Place as one History step and selects it", () => {
    const r = run(placeState(), [down(120, 80), named()]);
    expect(commits(r)).toHaveLength(1);
    expect(commits(r)[0]).toMatchObject({ label: "place" });
    expect(r.state.doc.places).toEqual([{ id: "p1", name: "Bank", category: "service", x: 120, y: 80 }]);
    expect(r.state.selection).toEqual({ type: "place", id: "p1" });
    expect(r.state.tool).toBe("place");
  });

  it("a bad name gives a hint, no step and the same Document", () => {
    const s = placeState();
    const bad: ToolEvent = { type: "addPlace", at: { x: 1, y: 1 }, name: "   ", category: "shop" };
    const r = run(s, [bad, { ...bad, name: "n".repeat(61) }, { ...bad, name: "A", category: "" }]);
    expect(r.hints).toEqual(["name-empty", "name-long", "category-empty"]);
    expect(commits(r)).toHaveLength(0);
    expect(r.state.doc).toBe(s.doc);
  });

  it("a click outside the area is ignored with a hint", () => {
    const r = run(placeState(), [down(-5, 10)]);
    expect(asks(r)).toHaveLength(0);
    expect(r.hints).toEqual(["outside-area"]);
  });

  it("with the Grid on the point is on the Grid, and a Node or Road does not pull it", () => {
    const withRoad = withDocument(placeState(), oneRoad());
    const s = step(withRoad, { type: "choose", choice: { gridStep: 20 } }).state;
    const r = run(s, [down(103, 96)]);
    expect(r.commands).toEqual([{ type: "askPlace", at: { x: 100, y: 100 } }]);
    const off = run(withRoad, [down(103, 96)]);
    expect(off.commands).toEqual([{ type: "askPlace", at: { x: 103, y: 96 } }]);
  });

  it("the pointer shows where the Place would go", () => {
    const r = run(placeState(), [move(33, 44)]);
    expect(r.state.pointer?.point).toEqual({ x: 33, y: 44 });
    expect(r.commands).toEqual([]);
  });

  it("arrows move the cursor and Space asks at the cursor", () => {
    const r = run(placeState(), [key("ArrowRight", { shift: true }), key("ArrowDown"), key(" ")]);
    expect(r.commands).toEqual([{ type: "askPlace", at: { x: 500, y: 310 } }]);
  });

  it("Escape goes back to Select", () => {
    expect(run(placeState(), [key("Escape")]).state.tool).toBe("select");
  });

  it("Select: a click selects a Place, a drag moves it as one step, Escape restores it", () => {
    const placed = run(placeState(), [named()]).state;
    const select = step({ ...placed, tool: "select", selection: null }, key("Escape")).state;
    const picked = run(select, [down(122, 82)]);
    expect(picked.state.selection).toEqual({ type: "place", id: "p1" });
    const dragged = run(select, [down(120, 80), move(200, 220), move(250, 300), up(250, 300)]);
    expect(commits(dragged)).toHaveLength(1);
    expect(dragged.state.doc.places[0]).toMatchObject({ id: "p1", name: "Bank", x: 250, y: 300 });
    const escaped = run(select, [down(120, 80), move(250, 300), key("Escape")]);
    expect(commits(escaped)).toHaveLength(0);
    expect(escaped.state.doc).toBe(select.doc);
    const clicked = run(select, [down(120, 80), up(120, 80)]);
    expect(commits(clicked)).toHaveLength(0);
  });

  it("Select: arrows move the selected Place and Delete removes it", () => {
    const placed = run(placeState(), [named()]).state;
    const moved = run({ ...placed, tool: "select" }, [key("ArrowLeft", { shift: true })]);
    expect(moved.state.doc.places[0]).toMatchObject({ x: 20, y: 80 });
    expect(commits(moved)).toHaveLength(1);
    const gone = run(moved.state, [key("Delete")]);
    expect(gone.state.doc.places).toEqual([]);
  });
});

describe("key table", () => {
  it("has a key for every Tool and every row is found by its own combo", () => {
    expect(TOOL_KEYS.map((t) => t.key)).toEqual(["V", "R", "P", "A", "B", "G", "I"]);
    for (const row of KEY_TABLE) {
      const parts = row.combo.split("+");
      const k = row.combo === "+" ? "+" : parts[parts.length - 1]!;
      const input = {
        key: k === "Space" ? " " : k,
        ctrl: parts.includes("Ctrl"),
        shift: parts.includes("Shift"),
      };
      expect(comboOf(input)).toBe(row.combo);
      expect(actionFor(input)).toEqual(row.action);
    }
  });

  it("has no combo twice", () => {
    const combos = KEY_TABLE.map((r) => r.combo);
    expect(new Set(combos).size).toBe(combos.length);
  });
});

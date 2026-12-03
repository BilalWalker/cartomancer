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
    // The second click on the last point finished it; the double click after it says nothing.
    expect(r.hints).toEqual([]);
  });

  it("a second click on the last point finishes the road", () => {
    const r = run(roadState(), [down(100, 100), down(300, 100), down(300, 100)]);
    expect(commits(r)).toHaveLength(1);
    expect(r.state.doc.roads).toHaveLength(1);
    expect(r.state.drawing).toEqual([]);
    expect(r.state.tool).toBe("road");
  });

  it("picking another tool finishes the road instead of throwing it away", () => {
    const r = run(roadState(), [down(100, 100), down(300, 100), down(300, 300), key("p")]);
    expect(commits(r)).toHaveLength(1);
    expect(r.state.doc.roads.length).toBeGreaterThan(0);
    expect(r.state.tool).toBe("place");
    expect(r.state.drawing).toEqual([]);
    // A single point is not a road: switching drops it and commits nothing.
    const one = run(roadState(), [down(100, 100), key("p")]);
    expect(commits(one)).toHaveLength(0);
    expect(one.state.doc.roads).toHaveLength(0);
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
    expect(step(s, key("a")).state.tool).toBe("area");
    expect(step(s, key("b")).state.tool).toBe("block");
    expect(step(s, key("g")).state.tool).toBe("building");
    expect(step(s, key("i")).state.tool).toBe("select");
  });
});

describe("area tool", () => {
  const areaState = () => step(createToolState(emptyDocument()), key("a")).state;
  const three: ToolEvent[] = [down(100, 100), down(300, 100), down(200, 300)];

  // Each row: what happens, the events, the number of History steps, the areas after, the hints, the points still being drawn.
  const table: Array<[string, ToolEvent[], number, number, string[], number]> = [
    ["3 clicks and Enter make one area in one step", [...three, key("Enter")], 1, 1, [], 0],
    ["3 clicks and a double click make one area in one step", [...three, dbl(200, 300)], 1, 1, [], 0],
    ["Space and arrows draw with the keyboard", [key(" "), key("ArrowRight", { shift: true }), key(" "), key("ArrowDown", { shift: true }), key(" "), key("Enter")], 1, 1, [], 0],
    ["Enter with no point says an area needs 3 points", [key("Enter")], 0, 0, ["area-needs-three-points"], 0],
    ["Enter with 2 points says so and keeps the points", [down(100, 100), down(300, 100), key("Enter")], 0, 0, ["area-needs-three-points"], 2],
    ["a double click with 2 points says so and keeps drawing", [down(100, 100), down(300, 100), dbl(300, 100)], 0, 0, ["area-needs-three-points"], 2],
    ["the same spot twice is one point", [down(100, 100), down(100, 100)], 0, 0, ["doubled-point"], 1],
    ["a click outside the work area is ignored", [down(-5, 20)], 0, 0, ["outside-area"], 0],
    ["Escape cancels the drawing", [...three, key("Escape")], 0, 0, [], 0],
  ];

  for (const [name, events, steps, areas, hints, drawing] of table) {
    it(name, () => {
      const r = run(areaState(), events);
      expect(commits(r), "steps").toHaveLength(steps);
      expect(r.state.doc.blockedAreas, "areas").toHaveLength(areas);
      expect(r.hints, "hints").toEqual(hints);
      expect(r.state.drawing, "drawing").toHaveLength(drawing);
    });
  }

  it("the area gets the chosen kind, is selected and keeps the tool", () => {
    const s = step(areaState(), { type: "choose", choice: { areaKind: "water" } }).state;
    const r = run(s, [...three, key("Enter")]);
    expect(r.state.doc.blockedAreas[0]?.kind).toBe("water");
    expect(r.state.selection).toEqual({ type: "area", id: "a1" });
    expect(r.state.tool).toBe("area");
  });

  it("Enter with 2 points then a third click finishes the area", () => {
    const r = run(areaState(), [down(100, 100), down(300, 100), key("Enter"), down(200, 300), key("Enter")]);
    expect(commits(r)).toHaveLength(1);
    expect(r.state.doc.blockedAreas[0]?.polygon).toHaveLength(3);
  });

  it("an area corner is not pulled to a Node or Road, but follows the Grid", () => {
    const withRoad = withDocument(areaState(), oneRoad());
    const s = step(withRoad, { type: "choose", choice: { gridStep: 20 } }).state;
    const r = run(s, [down(103, 98), down(300, 140), down(200, 300), key("Enter")]);
    expect(r.state.doc.blockedAreas[0]?.polygon).toEqual([
      { x: 100, y: 100 },
      { x: 300, y: 140 },
      { x: 200, y: 300 },
    ]);
    expect(r.state.doc.nodes).toHaveLength(2);
  });

  describe("in Select", () => {
    const selectState = (): ToolState => {
      const made = run(areaState(), [down(100, 100), down(300, 100), down(300, 300), down(100, 300), key("Enter")]).state;
      return { ...made, tool: "select", selection: null, options: { ...made.options, radiusWorld: 12 } };
    };

    it("a click inside selects the area; a drag moves the whole area as one step", () => {
      const r = run(selectState(), [down(200, 200), move(230, 215), move(250, 240), up(250, 240)]);
      expect(r.state.selection).toEqual({ type: "area", id: "a1" });
      expect(commits(r)).toHaveLength(1);
      expect(r.state.doc.blockedAreas[0]?.polygon[0]).toEqual({ x: 150, y: 140 });
      expect(r.state.doc.blockedAreas[0]?.polygon[2]).toEqual({ x: 350, y: 340 });
    });

    it("with the area selected, a corner handle drags that corner only", () => {
      const r = run(selectState(), [down(200, 200), up(200, 200), down(302, 99), move(350, 60), up(350, 60)]);
      expect(r.state.selection).toEqual({ type: "area", id: "a1", vertex: 1 });
      expect(commits(r)).toHaveLength(1);
      expect(r.state.doc.blockedAreas[0]?.polygon).toEqual([
        { x: 100, y: 100 },
        { x: 350, y: 60 },
        { x: 300, y: 300 },
        { x: 100, y: 300 },
      ]);
    });

    it("a click without movement makes no step, and Escape during a drag restores the area", () => {
      const s = selectState();
      expect(commits(run(s, [down(200, 200), up(200, 200)]))).toHaveLength(0);
      const r = run(s, [down(200, 200), move(260, 260), key("Escape")]);
      expect(r.state.doc).toBe(s.doc);
    });

    it("arrows move the selected area or corner; Delete removes the area", () => {
      const s = selectState();
      const area = run(s, [down(200, 200), up(200, 200), key("ArrowRight")]);
      expect(area.state.doc.blockedAreas[0]?.polygon[0]).toEqual({ x: 110, y: 100 });
      expect(commits(area)).toHaveLength(1);
      const corner = run(s, [down(200, 200), up(200, 200), down(300, 300), up(300, 300), key("ArrowUp", { shift: true })]);
      expect(corner.state.doc.blockedAreas[0]?.polygon[2]).toEqual({ x: 300, y: 200 });
      expect(corner.state.doc.blockedAreas[0]?.polygon[0]).toEqual({ x: 100, y: 100 });
      const gone = run(s, [down(200, 200), up(200, 200), key("Delete")]);
      expect(gone.state.doc.blockedAreas).toEqual([]);
      expect(commits(gone)).toHaveLength(1);
    });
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

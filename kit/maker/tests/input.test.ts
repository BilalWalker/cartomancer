// Input wiring: mouse, touch and keyboard each draw a road with a junction,
// then select, move and delete. Stub elements and fake events only.

import { describe, expect, it } from "vitest";
import { blankDocument } from "../src/model/blank.js";
import type { Pt } from "../src/model/types.js";
import { mountEditorView, project } from "../src/ui/editor-view.js";
import type { MountedEditor } from "../src/ui/editor-view.js";
import { mountInput, statusText } from "../src/ui/input.js";
import type { ButtonLike, InputController } from "../src/ui/input.js";
import { createToolState } from "../src/model/tool-machine.js";
import { hint, status, statusDrawing, statusSelected, statusTool, toolHints } from "../src/voice.js";
import type { ToolId } from "../src/keys.js";
import { FakeCanvasElement, FakeFrames } from "./fake-canvas.js";

const SIZE = { width: 800, height: 600 };

class FakeButton implements ButtonLike {
  hidden = false;
  disabled = false;
  readonly attributes: Record<string, string> = {};
  private readonly clicks: Array<() => void> = [];
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  addEventListener(_type: string, listener: () => void): void {
    this.clicks.push(listener);
  }
  removeEventListener(_type: string, listener: () => void): void {
    this.clicks.splice(this.clicks.indexOf(listener), 1);
  }
  click(): void {
    for (const fn of [...this.clicks]) fn();
  }
}

function setup(onChange?: NonNullable<Parameters<typeof mountInput>[1]["onChange"]>) {
  const canvas = new FakeCanvasElement();
  canvas.clientWidth = 800;
  canvas.clientHeight = 600;
  const statusLine = { textContent: "" as string | null };
  const announce = { textContent: "" as string | null };
  const toolHint = { textContent: "" as string | null };
  const toolIds: ToolId[] = ["select", "road", "place", "area", "block", "building", "picture"];
  const toolButtons = Object.fromEntries(toolIds.map((id) => [id, new FakeButton()])) as Record<ToolId, FakeButton>;
  const undoButton = new FakeButton();
  const redoButton = new FakeButton();
  const helpButton = new FakeButton();
  let editor: MountedEditor | undefined;
  let helped = 0;
  const asked: Pt[] = [];
  // The input first, then the editor, as the page does.
  const input: InputController = mountInput(canvas, {
    document: blankDocument(SIZE),
    editor: () => editor as MountedEditor,
    statusLine,
    announce,
    toolHint,
    toolButtons,
    undoButton,
    redoButton,
    helpButton,
    onHelp: () => void (helped += 1),
    onAskPlace: (at) => void asked.push(at),
    ...(onChange !== undefined ? { onChange } : {}),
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

  const px = (p: Pt): Pt => project(mounted.view.camera.camera, p);
  const pointer = (id: number, p: Pt, extra: Record<string, unknown> = {}) => {
    const s = px(p);
    return { pointerId: id, button: 0, clientX: s.x, clientY: s.y, ...extra };
  };
  /** Press and release; returns whether the editor took the press (a pan). */
  const tap = (p: Pt, time: number, id = 1): boolean => {
    const taken = canvas.fire("pointerdown", pointer(id, p, { timeStamp: time }));
    canvas.fire("pointerup", pointer(id, p, { timeStamp: time + 20 }));
    return taken;
  };
  const key = (name: string, extra: Record<string, unknown> = {}): boolean =>
    canvas.fire("keydown", { key: name, ...extra });
  const doc = () => input.history.present;
  return {
    canvas, statusLine, announce, toolHint, toolButtons, undoButton, redoButton, helpButton, input, mounted,
    px, pointer, tap, key, doc, helped: () => helped, asked,
  };
}

/** The node nearest to a point; screen to world conversion leaves tiny rounding. */
function nodeAt(nodes: Array<{ id: string; x: number; y: number }>, x: number, y: number) {
  return nodes.find((n) => Math.abs(n.x - x) < 0.01 && Math.abs(n.y - y) < 0.01);
}

/** A road with a junction by two roads: a flat one and one that crosses it. */
function expectJunction(roads: number, nodes: number): void {
  expect(roads).toBe(4);
  expect(nodes).toBe(5);
}

describe("tool hint", () => {
  it("shows the hint of the active tool and changes it with the tool", () => {
    const t = setup();
    expect(t.toolHint.textContent).toBe(toolHints.select);
    t.toolButtons.road.click();
    expect(t.toolHint.textContent).toBe(toolHints.road);
    t.key("v");
    expect(t.toolHint.textContent).toBe(toolHints.select);
    t.key("r");
    expect(t.toolHint.textContent).toBe(toolHints.road);
    t.key("Escape");
    expect(t.input.state.tool).toBe("select");
    expect(t.toolHint.textContent).toBe(toolHints.select);
  });
});

describe("place tool wiring", () => {
  it("a click asks, the answer adds a Place, and Select drags it", () => {
    const t = setup();
    t.key("p");
    expect(t.input.state.tool).toBe("place");
    expect(t.toolHint.textContent).toBe(toolHints.place);
    t.tap({ x: 300, y: 200 }, 1000);
    expect(t.asked).toHaveLength(1);
    expect(t.asked[0]!.x).toBeCloseTo(300, 1);
    expect(t.doc().places).toHaveLength(0);

    t.input.addPlace(t.asked[0]!, "Bank", "service");
    expect(t.doc().places).toHaveLength(1);
    expect(t.doc().places[0]).toMatchObject({ id: "p1", name: "Bank", category: "service" });
    expect(t.statusLine.textContent).toBe(status.placeAdded);
    expect(t.input.history.undoDepth).toBe(1);

    t.key("v");
    const from = t.doc().places[0]!;
    canvasDrag(t, { x: from.x, y: from.y }, { x: 500, y: 400 });
    expect(t.doc().places[0]).toMatchObject({ id: "p1" });
    expect(t.doc().places[0]!.x).toBeCloseTo(500, 1);
    expect(t.input.history.undoDepth).toBe(2);
  });

  it("a bad name says why in the status line and adds nothing", () => {
    const t = setup();
    t.key("p");
    t.input.addPlace({ x: 10, y: 10 }, "  ", "shop");
    expect(t.statusLine.textContent).toBe(hint("name-empty"));
    expect(t.doc().places).toHaveLength(0);
    expect(t.input.history.undoDepth).toBe(0);
  });

  it("Space asks at the keyboard cursor", () => {
    const t = setup();
    t.key("p");
    t.key("ArrowRight", { shiftKey: true });
    t.key(" ");
    expect(t.asked).toEqual([{ x: 500, y: 300 }]);
  });
});

function canvasDrag(t: ReturnType<typeof setup>, from: Pt, to: Pt): void {
  t.canvas.fire("pointerdown", t.pointer(1, from, { timeStamp: 10 }));
  t.canvas.fire("pointermove", t.pointer(1, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }));
  t.canvas.fire("pointermove", t.pointer(1, to));
  t.canvas.fire("pointerup", t.pointer(1, to, { timeStamp: 40 }));
}

describe("mouse", () => {
  it("draws a road with a junction, then selects, moves and deletes", () => {
    const t = setup();
    t.toolButtons.road.click();
    expect(t.input.state.tool).toBe("road");
    expect(t.toolButtons.road.attributes["aria-pressed"]).toBe("true");

    // Road 1: click, click, double-click on the last point.
    t.tap({ x: 200, y: 300 }, 1000);
    t.tap({ x: 600, y: 300 }, 2000);
    t.tap({ x: 600, y: 300 }, 2100);
    expect(t.doc().roads).toHaveLength(1);
    // Road 2 crosses the first.
    t.tap({ x: 400, y: 150 }, 5000);
    t.tap({ x: 400, y: 450 }, 6000);
    t.tap({ x: 400, y: 450 }, 6100);
    expectJunction(t.doc().roads.length, t.doc().nodes.length);
    expect(t.statusLine.textContent).toBe(status.roadAdded);
    expect(t.undoButton.disabled).toBe(false);

    // Select: a click on a corner selects it and is not a pan.
    t.toolButtons.select.click();
    const corner = nodeAt(t.doc().nodes, 400, 150);
    expect(corner).toBeDefined();
    const camera = t.mounted.view.camera;
    expect(t.canvas.fire("pointerdown", t.pointer(1, { x: 400, y: 150 }))).toBe(false);
    t.canvas.fire("pointerup", t.pointer(1, { x: 400, y: 150 }));
    expect(t.input.state.selection).toEqual({ type: "node", id: corner!.id });
    expect(t.statusLine.textContent).toBe(statusSelected("point", corner!.id));
    expect(t.announce.textContent).toContain(corner!.id);

    // Move it: one History step.
    const depth = t.input.history.undoDepth;
    t.canvas.fire("pointerdown", t.pointer(1, { x: 400, y: 150 }));
    expect(t.canvas.captured.has(1)).toBe(true);
    t.canvas.fire("pointermove", t.pointer(1, { x: 450, y: 100 }));
    expect(t.input.history.undoDepth).toBe(depth);
    t.canvas.fire("pointerup", t.pointer(1, { x: 450, y: 100 }));
    expect(t.input.history.undoDepth).toBe(depth + 1);
    const moved = t.doc().nodes.find((n) => n.id === corner!.id)!;
    expect(moved.x).toBeCloseTo(450, 0);
    expect(moved.y).toBeCloseTo(100, 0);

    // Empty ground: the press selects nothing and the drag pans.
    const cx = camera.camera.centerX;
    expect(t.canvas.fire("pointerdown", t.pointer(1, { x: 100, y: 500 }))).toBe(true);
    expect(t.input.state.selection).toBeNull();
    t.canvas.fire("pointermove", { ...t.pointer(1, { x: 100, y: 500 }), clientX: t.px({ x: 100, y: 500 }).x + 40 });
    t.canvas.fire("pointerup", t.pointer(1, { x: 100, y: 500 }));
    expect(camera.camera.centerX).toBeLessThan(cx);
    expect(t.doc().nodes.length).toBe(5);

    // Delete the moved corner with the key; undo brings it back.
    t.canvas.fire("pointerdown", t.pointer(1, { x: 450, y: 100 }));
    t.canvas.fire("pointerup", t.pointer(1, { x: 450, y: 100 }));
    expect(t.input.state.selection?.id).toBe(corner!.id);
    t.key("Delete");
    expect(t.doc().nodes.find((n) => n.id === corner!.id)).toBeUndefined();
    expect(t.statusLine.textContent).toBe(status.deleted);
    t.undoButton.click();
    expect(t.doc().nodes.find((n) => n.id === corner!.id)).toBeDefined();
    expect(t.statusLine.textContent).toBe(status.undone);
    expect(t.redoButton.disabled).toBe(false);
    t.redoButton.click();
    expect(t.doc().nodes.find((n) => n.id === corner!.id)).toBeUndefined();
  });
});

describe("touch", () => {
  it("draws, selects, moves and deletes with a finger, and a pinch adds no point", () => {
    const t = setup();
    t.key("R");
    expect(t.input.state.tool).toBe("road");
    const finger = { pointerType: "touch" };
    const touchTap = (p: Pt, time: number, id = 3): void => {
      t.canvas.fire("pointerdown", t.pointer(id, p, { ...finger, timeStamp: time }));
      t.canvas.fire("pointerup", t.pointer(id, p, { ...finger, timeStamp: time + 30 }));
    };

    // Two fingers down and up: no point.
    t.canvas.fire("pointerdown", t.pointer(3, { x: 300, y: 300 }, finger));
    t.canvas.fire("pointerdown", t.pointer(4, { x: 400, y: 300 }, finger));
    t.canvas.fire("pointerup", t.pointer(3, { x: 300, y: 300 }, finger));
    t.canvas.fire("pointerup", t.pointer(4, { x: 400, y: 300 }, finger));
    expect(t.input.state.drawing).toHaveLength(0);

    touchTap({ x: 200, y: 300 }, 1000);
    touchTap({ x: 600, y: 300 }, 2000);
    expect(t.input.state.drawing).toHaveLength(2);
    expect(t.statusLine.textContent).toBe(statusDrawing(2));
    touchTap({ x: 600, y: 300 }, 2150);
    expect(t.doc().roads).toHaveLength(1);
    touchTap({ x: 400, y: 150 }, 5000);
    touchTap({ x: 400, y: 450 }, 6000);
    touchTap({ x: 400, y: 450 }, 6100);
    expectJunction(t.doc().roads.length, t.doc().nodes.length);

    t.toolButtons.select.click();
    const target = nodeAt(t.doc().nodes, 400, 450)!;
    t.canvas.fire("pointerdown", t.pointer(3, { x: 400, y: 450 }, finger));
    t.canvas.fire("pointermove", t.pointer(3, { x: 380, y: 520 }, finger));
    t.canvas.fire("pointerup", t.pointer(3, { x: 380, y: 520 }, finger));
    const moved = t.doc().nodes.find((n) => n.id === target.id)!;
    expect(moved.y).toBeCloseTo(520, 0);
    expect(t.input.state.selection?.id).toBe(target.id);

    // A second finger during a drag cancels the move.
    const before = t.doc();
    t.canvas.fire("pointerdown", t.pointer(3, { x: 380, y: 520 }, finger));
    t.canvas.fire("pointermove", t.pointer(3, { x: 300, y: 560 }, finger));
    t.canvas.fire("pointerdown", t.pointer(4, { x: 100, y: 100 }, finger));
    t.canvas.fire("pointerup", t.pointer(4, { x: 100, y: 100 }, finger));
    t.canvas.fire("pointerup", t.pointer(3, { x: 300, y: 560 }, finger));
    expect(t.doc()).toBe(before);

    t.key("Delete");
    expect(t.doc().nodes.find((n) => n.id === target.id)).toBeUndefined();
  });
});

describe("keyboard", () => {
  it("draws with the cursor, selects with Tab, moves with arrows and deletes", () => {
    const t = setup();
    expect(t.key("R")).toBe(true);
    // Road 1 from (400,300) to (600,300).
    expect(t.key(" ")).toBe(true);
    t.key("ArrowRight", { shiftKey: true });
    t.key("ArrowRight", { shiftKey: true });
    t.key(" ");
    expect(t.input.state.drawing).toHaveLength(2);
    expect(t.mounted.view.getScene().cursor).toEqual({ x: 600, y: 300 });
    t.key("Enter");
    expect(t.doc().roads).toHaveLength(1);
    // Road 2 from (500,200) to (500,400) crosses it.
    t.key("ArrowLeft", { shiftKey: true });
    t.key("ArrowUp", { shiftKey: true });
    t.key(" ");
    t.key("ArrowDown", { shiftKey: true });
    t.key("ArrowDown", { shiftKey: true });
    t.key(" ");
    t.key("Enter");
    expectJunction(t.doc().roads.length, t.doc().nodes.length);

    // Select the first item with Tab.
    t.key("V");
    expect(t.input.state.tool).toBe("select");
    expect(t.key("Tab")).toBe(true);
    const sel = t.input.state.selection;
    expect(sel?.type).toBe("node");
    expect(t.announce.textContent).toContain(`Point ${sel!.id}`);
    expect(t.statusLine.textContent).toBe(statusSelected("point", sel!.id));

    // Arrow moves it by one step as one History step.
    const x0 = t.doc().nodes.find((n) => n.id === sel!.id)!.x;
    const depth = t.input.history.undoDepth;
    t.key("ArrowRight");
    expect(t.input.history.undoDepth).toBe(depth + 1);
    expect(t.doc().nodes.find((n) => n.id === sel!.id)!.x).toBe(x0 + 10);

    t.key("Delete");
    expect(t.doc().nodes.find((n) => n.id === sel!.id)).toBeUndefined();
    t.key("z", { ctrlKey: true });
    expect(t.doc().nodes.find((n) => n.id === sel!.id)).toBeDefined();
    t.key("y", { ctrlKey: true });
    expect(t.doc().nodes.find((n) => n.id === sel!.id)).toBeUndefined();
  });

  it("pans with arrows when nothing is selected, leaves Tab at the end, and opens help", () => {
    const t = setup();
    const cam = t.mounted.view.camera;
    const x0 = cam.camera.centerX;
    expect(t.key("ArrowRight")).toBe(true);
    expect(cam.camera.centerX).toBeGreaterThan(x0);
    // No items: Tab is not taken, so focus can leave the canvas.
    expect(t.key("Tab")).toBe(false);
    expect(t.key("?")).toBe(true);
    t.helpButton.click();
    expect(t.helped()).toBe(2);
    expect(t.key("q")).toBe(false);
  });

  it("says plainly when there is nothing to undo, and keeps buttons in step", () => {
    const t = setup();
    expect(t.undoButton.disabled).toBe(true);
    expect(t.redoButton.disabled).toBe(true);
    expect(t.toolButtons.select.disabled).toBe(false);
    expect(t.toolButtons.place.disabled).toBe(false);
    expect(t.toolButtons.area.disabled).toBe(false);
    expect(t.toolButtons.block.disabled).toBe(false);
    expect(t.toolButtons.building.disabled).toBe(false);
    // Every tool is wired now: none is greyed out or hidden.
    expect(t.toolButtons.picture.disabled).toBe(false);
    expect(t.toolButtons.picture.hidden).toBe(false);
    expect(t.toolButtons.building.hidden).toBe(false);
    t.key("z", { ctrlKey: true });
    expect(t.statusLine.textContent).toBe(status.nothingToUndo);
  });
});

describe("statusText", () => {
  it("puts a hint before a message and a message before the state", () => {
    const state = createToolState(blankDocument(SIZE));
    expect(statusText(state, null, null)).toBe(statusTool("select"));
    expect(statusText(state, null, "Done.")).toBe("Done.");
    expect(statusText(state, "outside-area", "Done.")).toBe(hint("outside-area"));
  });
});

describe("commit (what the panels use)", () => {
  it("makes a new Document one History step that undo takes back", () => {
    const t = setup();
    const first = t.doc();
    const next = blankDocument({ width: 1200, height: 900 });
    expect(t.input.commit(next, { clearSelection: true, fit: true })).toBe(true);
    expect(t.doc()).toBe(next);
    expect(t.input.history.undoDepth).toBe(1);
    expect(t.undoButton.disabled).toBe(false);
    expect(t.mounted.view.getScene().doc).toBe(next);
    // Fitted to the bigger map: the camera looks at its middle.
    expect(t.mounted.view.camera.camera.centerX).toBe(600);
    expect(t.mounted.view.camera.camera.centerY).toBe(450);
    t.undoButton.click();
    expect(t.doc()).toBe(first);
    expect(t.redoButton.disabled).toBe(false);
  });

  it("ignores the Document that is shown already", () => {
    const t = setup();
    expect(t.input.commit(t.doc())).toBe(false);
    expect(t.input.history.undoDepth).toBe(0);
  });
});

describe("select, choose and onChange (what the panels use)", () => {
  const withRoad = {
    ...blankDocument(SIZE),
    nodes: [
      { id: "n1", x: 100, y: 100 },
      { id: "n2", x: 300, y: 100 },
    ],
    roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" as const }],
  };

  it("selects an item for the Problems list and says so", () => {
    const t = setup();
    t.input.commit(withRoad);
    t.input.select({ type: "road", id: "r1" });
    expect(t.input.state.selection).toEqual({ type: "road", id: "r1" });
    expect(t.statusLine.textContent).toBe(statusSelected("road", "r1"));
    expect(t.mounted.view.getScene().selection).toEqual({ type: "road", id: "r1" });
  });

  it("passes the Grid choice to the scene", () => {
    const t = setup();
    t.input.choose({ gridStep: 20 });
    expect(t.input.state.options.gridStep).toBe(20);
    expect(t.mounted.view.getScene().gridStep).toBe(20);
    t.input.choose({ gridStep: null });
    expect(t.mounted.view.getScene().gridStep).toBeNull();
  });

  it("reports a new Document or selection, and nothing else", () => {
    const seen: Array<{ doc: unknown; selection: unknown }> = [];
    const t = setup((change) => void seen.push(change));
    t.input.commit(withRoad);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.doc).toBe(withRoad);
    t.input.select({ type: "road", id: "r1" });
    expect(seen).toHaveLength(2);
    expect(seen[1]!.selection).toEqual({ type: "road", id: "r1" });
    t.input.select({ type: "road", id: "r1" });
    expect(seen).toHaveLength(2);
    t.undoButton.click();
    expect(seen).toHaveLength(3);
  });
});

describe("open clears the selection (early look finding F2)", () => {
  it("forgets a selected road even when the opened map has a road with the same id", () => {
    const changes: Array<{ id: string | null }> = [];
    const t = setup((change) => void changes.push({ id: change.selection?.id ?? null }));
    t.key("R");
    t.tap({ x: 200, y: 300 }, 1000);
    t.tap({ x: 600, y: 300 }, 2000);
    t.tap({ x: 600, y: 300 }, 2100);
    const road = t.doc().roads[0]!;
    t.toolButtons.select.click();
    t.tap({ x: 400, y: 300 }, 5000);
    expect(t.input.state.selection).toEqual({ type: "road", id: road.id });

    // The opened map holds a road and nodes with the same ids at other places.
    const opened = {
      ...blankDocument(SIZE),
      nodes: t.doc().nodes.map((n) => ({ ...n, y: n.y + 100 })),
      roads: [road],
    };
    t.input.commit(opened, { clearSelection: true, fit: true });

    expect(t.input.state.selection).toBeNull();
    expect(t.announce.textContent).toBe(status.nothingSelected);
    expect(changes[changes.length - 1]).toEqual({ id: null });
  });
});

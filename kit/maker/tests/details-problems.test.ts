// Details panel (Road), Problems panel, Grid controls and the camera helper
// that brings an item into view. Stub elements only.

import { Engine } from "@kit/index.js";
import { describe, expect, it } from "vitest";
import { blankDocument } from "../src/model/blank.js";
import type { Scheduler } from "../src/model/debounce.js";
import { GRID_STEPS, parseGridStep } from "../src/model/grid.js";
import { hasCrossing, problemTarget } from "../src/model/problem-target.js";
import { parseWidthText, roadFormValues } from "../src/model/road-details.js";
import type { Document, ItemRef, Problem, Pt } from "../src/model/types.js";
import { CameraController } from "../src/ui/editor-view.js";
import { mountDetailsPanel } from "../src/ui/details-panel.js";
import { mountGridPanel } from "../src/ui/grid-panel.js";
import { domRowFactory, mountProblemsPanel, rowsOf } from "../src/ui/problems-panel.js";
import type { ProblemRow, RowElement } from "../src/ui/problems-panel.js";
import {
  buttons,
  editError,
  noProblems,
  problem as problemSentence,
  problemCount,
  problemKindLabels,
  selectionText,
  status,
  statusGrid,
} from "../src/voice.js";
import { FakeButton, FakeCheck, FakeField, FakeNote, FakeSelect, FakeBox } from "./fake-dom.js";

const blank = blankDocument({ width: 800, height: 600 });

const twoNodes: Document = {
  ...blank,
  nodes: [
    { id: "n1", x: 100, y: 100 },
    { id: "n2", x: 300, y: 100 },
  ],
  roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" }],
};

const looseNode: Document = { ...twoNodes, nodes: [...twoNodes.nodes, { id: "n3", x: 500, y: 400 }] };

/** Two roads that cross at (100, 100) without a shared point. */
const crossed: Document = {
  ...blank,
  nodes: [
    { id: "n1", x: 0, y: 0 },
    { id: "n2", x: 200, y: 200 },
    { id: "n3", x: 0, y: 200 },
    { id: "n4", x: 200, y: 0 },
  ],
  roads: [
    { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" },
    { id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 8, kind: "side" },
  ],
};

// --- pure helpers ------------------------------------------------------------------

describe("road details helpers", () => {
  it("reads the fields of the selected Road only", () => {
    expect(roadFormValues(twoNodes, { type: "road", id: "r1" })).toEqual({
      id: "r1",
      kind: "side",
      width: 8,
      oneWay: false,
    });
    expect(roadFormValues(twoNodes, { type: "node", id: "n1" })).toBeNull();
    expect(roadFormValues(twoNodes, { type: "road", id: "r9" })).toBeNull();
    expect(roadFormValues(twoNodes, null)).toBeNull();
  });

  it("accepts a width above zero and nothing else", () => {
    expect(parseWidthText("12")).toBe(12);
    expect(parseWidthText(" 3.5 ")).toBe(3.5);
    for (const bad of ["", "0", "0.0", "-2", "abc", "1e2", "4,5"]) expect(parseWidthText(bad), bad).toBeNull();
  });

  it("finds the target of a Problem only while its item exists", () => {
    const problem: Problem = { code: "loose-node", item: { type: "node", id: "n3" }, at: { x: 500, y: 400 }, params: {} };
    expect(problemTarget(looseNode, problem)).toEqual({ ref: { type: "node", id: "n3" }, at: { x: 500, y: 400 } });
    expect(problemTarget(twoNodes, problem)).toBeNull();
    expect(problemTarget(looseNode, { code: "no-road", at: { x: 0, y: 0 }, params: {} })).toBeNull();
    expect(hasCrossing([problem])).toBe(false);
  });

  it("offers the four Grid steps and nothing else", () => {
    expect(GRID_STEPS).toEqual([5, 10, 20, 50]);
    expect(parseGridStep("20")).toBe(20);
    expect(parseGridStep("7")).toBeNull();
    expect(parseGridStep("")).toBeNull();
  });
});

// --- Details panel -------------------------------------------------------------------

function detailsSetup(start: Document) {
  const t = {
    body: new FakeNote(),
    form: new FakeBox(),
    kindField: new FakeSelect(),
    widthField: new FakeField(),
    oneWayField: new FakeCheck(),
    reverseButton: new FakeButton(),
    errorLine: new FakeNote(),
    statusLine: { textContent: "" as string | null },
    commits: [] as Document[],
    current: start,
  };
  const panel = mountDetailsPanel({
    ...t,
    getDocument: () => t.current,
    commit: (doc) => {
      t.current = doc;
      t.commits.push(doc);
    },
  });
  const road: ItemRef = { type: "road", id: "r1" };
  // The same object, so that `current` is read live.
  return Object.assign(t, { panel, road });
}

describe("Details panel", () => {
  it("hides the Road fields until a Road is selected", () => {
    const t = detailsSetup(twoNodes);
    expect(t.form.hidden).toBe(true);
    t.panel.show(twoNodes, null);
    expect(t.body.textContent).toBe(status.nothingSelected);
    expect(t.form.hidden).toBe(true);
    t.panel.show(twoNodes, { type: "node", id: "n1" });
    expect(t.form.hidden).toBe(true);
    expect(t.body.textContent).toBe(selectionText(twoNodes, { type: "node", id: "n1" }));
  });

  it("shows kind, width and one-way of the selected Road", () => {
    const oneWay: Document = { ...twoNodes, roads: [{ ...twoNodes.roads[0]!, kind: "main", width: 12, oneWay: true }] };
    const t = detailsSetup(oneWay);
    t.panel.show(oneWay, t.road);
    expect(t.form.hidden).toBe(false);
    expect(t.kindField.value).toBe("main");
    expect(t.widthField.value).toBe("12");
    expect(t.oneWayField.checked).toBe(true);
    expect(t.body.textContent).toContain("one way");
  });

  it("changes the kind as one History step, and ignores choosing the same kind", () => {
    const t = detailsSetup(twoNodes);
    t.panel.show(twoNodes, t.road);
    t.kindField.choose("side");
    expect(t.commits).toHaveLength(0);
    t.kindField.choose("footpath");
    expect(t.commits).toHaveLength(1);
    expect(t.current.roads[0]!.kind).toBe("footpath");
    expect(t.statusLine.textContent).toBe(status.roadChanged);
  });

  it("changes the width, and names a bad width without changing anything", () => {
    const t = detailsSetup(twoNodes);
    t.panel.show(twoNodes, t.road);
    t.widthField.value = "15";
    t.widthField.fire("change");
    expect(t.current.roads[0]!.width).toBe(15);
    expect(t.errorLine.hidden).toBe(true);
    for (const bad of ["0", "-4", "wide", ""]) {
      t.widthField.value = bad;
      t.widthField.fire("change");
      expect(t.errorLine.hidden, bad).toBe(false);
      expect(t.errorLine.textContent).toBe(editError("bad-number"));
      expect(t.widthField.attributes["aria-invalid"]).toBe("true");
      expect(t.widthField.value).toBe("15");
    }
    expect(t.commits).toHaveLength(1);
    t.widthField.value = "9";
    t.widthField.fire("change");
    expect(t.errorLine.hidden).toBe(true);
    expect(t.widthField.attributes["aria-invalid"]).toBe("false");
    expect(t.commits).toHaveLength(2);
  });

  it("sets and clears one-way", () => {
    const t = detailsSetup(twoNodes);
    t.panel.show(twoNodes, t.road);
    t.oneWayField.toggle();
    expect(t.current.roads[0]!.oneWay).toBe(true);
    t.oneWayField.toggle();
    expect(t.current.roads[0]!.oneWay).toBeUndefined();
    expect(t.commits).toHaveLength(2);
  });

  it("reverses the direction as one History step", () => {
    const t = detailsSetup(twoNodes);
    t.panel.show(twoNodes, t.road);
    t.reverseButton.click();
    expect(t.commits).toHaveLength(1);
    expect(t.current.roads[0]).toMatchObject({ fromNodeId: "n2", toNodeId: "n1" });
    expect(t.statusLine.textContent).toBe(status.roadReversed);
  });

  it("does nothing when no Road is selected", () => {
    const t = detailsSetup(twoNodes);
    t.panel.show(twoNodes, null);
    t.reverseButton.click();
    t.kindField.choose("main");
    expect(t.commits).toHaveLength(0);
  });

  it("forgets the error of one Road when another is selected", () => {
    const t = detailsSetup(twoNodes);
    t.panel.show(twoNodes, t.road);
    t.widthField.value = "0";
    t.widthField.fire("change");
    expect(t.errorLine.hidden).toBe(false);
    t.panel.show(twoNodes, null);
    expect(t.errorLine.hidden).toBe(true);
  });
});

// --- Problems panel ------------------------------------------------------------------

class ManualScheduler implements Scheduler {
  readonly waits: number[] = [];
  private tasks: Array<{ fn: () => void; live: boolean }> = [];
  after(ms: number, fn: () => void): () => void {
    this.waits.push(ms);
    const task = { fn, live: true };
    this.tasks.push(task);
    return () => {
      task.live = false;
    };
  }
  /** Runs every task that was not cancelled. */
  runAll(): void {
    const due = this.tasks;
    this.tasks = [];
    for (const task of due) if (task.live) task.fn();
  }
}

function problemsSetup(start: Document) {
  const scheduler = new ManualScheduler();
  const t = {
    scheduler,
    body: { textContent: "" as string | null },
    checkingLine: { textContent: "" as string | null, hidden: true },
    rows: [] as ProblemRow[],
    picks: [] as Array<() => void>,
    joinButton: Object.assign(new FakeButton(), { hidden: true }),
    statusLine: { textContent: "" as string | null },
    selected: [] as ItemRef[],
    shown: [] as Pt[],
    commits: [] as Document[],
    lists: [] as Array<readonly Problem[]>,
    current: start,
  };
  const panel = mountProblemsPanel({
    ...t,
    makeEngine: () => new Engine(),
    list: {
      replaceChildren: (...rows: unknown[]) => {
        t.rows.length = 0;
        t.picks.length = 0;
        for (const row of rows) {
          const made = row as { row: ProblemRow; pick: () => void };
          t.rows.push(made.row);
          t.picks.push(made.pick);
        }
      },
    },
    createRow: (row, pick) => ({ row, pick }),
    getDocument: () => t.current,
    select: (ref) => void t.selected.push(ref),
    bringIntoView: (at) => void t.shown.push(at),
    commit: (doc) => {
      t.current = doc;
      t.commits.push(doc);
    },
    onProblems: (list) => void t.lists.push(list),
  });
  return Object.assign(t, { panel });
}

describe("Problems panel", () => {
  it("says so when there is no problem", () => {
    const t = problemsSetup(twoNodes);
    t.panel.runNow(twoNodes);
    expect(t.body.textContent).toBe(noProblems);
    expect(t.rows).toHaveLength(0);
    expect(t.joinButton.hidden).toBe(true);
    expect(t.lists).toEqual([[]]);
  });

  it("lists each Problem with its number, kind and words, and passes the list on for the marks", () => {
    const t = problemsSetup(looseNode);
    t.panel.runNow(looseNode);
    expect(t.body.textContent).toBe(problemCount(1));
    expect(t.rows).toHaveLength(1);
    const problem = t.panel.problems[0]!;
    expect(t.rows[0]).toMatchObject({
      number: 1,
      kind: problemKindLabels["loose-node"],
      text: problemSentence(problem),
    });
    expect(t.rows[0]!.line).toBe(`1. ${problemKindLabels["loose-node"]}: ${problemSentence(problem)}`);
    expect(t.lists[0]).toBe(t.panel.problems);
  });

  it("runs the Check once, 250 ms after the last change, through the scheduler", () => {
    const t = problemsSetup(twoNodes);
    t.panel.documentChanged(twoNodes);
    t.panel.documentChanged(looseNode);
    expect(t.scheduler.waits).toEqual([250, 250]);
    expect(t.lists).toHaveLength(0);
    t.scheduler.runAll();
    t.scheduler.runAll();
    expect(t.lists).toHaveLength(1);
    expect(t.panel.problems.map((p) => p.code)).toEqual(["loose-node"]);
  });

  it("selects the item and brings it into view when a row is chosen", () => {
    const t = problemsSetup(looseNode);
    t.panel.runNow(looseNode);
    t.picks[0]!();
    expect(t.selected).toEqual([{ type: "node", id: "n3" }]);
    expect(t.shown).toEqual([{ x: 500, y: 400 }]);
  });

  it("gives the sentence when the item is gone or the Problem names none", () => {
    const t = problemsSetup(looseNode);
    t.panel.runNow(looseNode);
    t.current = twoNodes;
    t.picks[0]!();
    expect(t.selected).toHaveLength(0);
    expect(t.statusLine.textContent).toBe(problemSentence(t.panel.problems[0]!));

    const none = problemsSetup(blank);
    const places: Document = { ...blank, places: [{ id: "p1", name: "Bank", category: "shop", x: 10, y: 10 }] };
    none.current = places;
    none.panel.runNow(places);
    expect(none.panel.problems.map((p) => p.code)).toEqual(["no-road"]);
    none.picks[0]!();
    expect(none.selected).toHaveLength(0);
    expect(none.statusLine.textContent).toBe(problemSentence(none.panel.problems[0]!));
  });

  it("shows Join crossings only while roads cross, and joins them as one History step", () => {
    const t = problemsSetup(crossed);
    t.panel.runNow(crossed);
    expect(t.panel.problems.map((p) => p.code)).toEqual(["crossing"]);
    expect(t.joinButton.hidden).toBe(false);
    t.joinButton.click();
    expect(t.commits).toHaveLength(1);
    expect(t.current.roads).toHaveLength(4);
    expect(t.statusLine.textContent).toBe(status.crossingsJoined);
    t.panel.runNow(t.current);
    expect(t.panel.problems).toEqual([]);
    expect(t.joinButton.hidden).toBe(true);
    t.joinButton.click();
    expect(t.commits).toHaveLength(1);
    expect(t.statusLine.textContent).toBe(status.nothingToJoin);
  });

  it("builds list rows from the page's document", () => {
    const made: Array<{ tag: string; text: string | null; children: unknown[]; clicks: Array<() => void> }> = [];
    const create = (tag: string): RowElement => {
      const el = {
        tag,
        text: null as string | null,
        children: [] as unknown[],
        clicks: [] as Array<() => void>,
        type: undefined as string | undefined,
        get textContent() {
          return this.text;
        },
        set textContent(v: string | null) {
          this.text = v;
        },
        append(child: RowElement) {
          this.children.push(child);
        },
        addEventListener(_type: string, fn: () => void) {
          this.clicks.push(fn);
        },
      };
      made.push(el);
      return el as unknown as RowElement;
    };
    let picked = 0;
    const item = domRowFactory({ createElement: create })(rowsOf([looseProblem()])[0]!, () => void (picked += 1)) as {
      children: Array<{ text: string; type: string; clicks: Array<() => void> }>;
    };
    expect(made.map((m) => m.tag)).toEqual(["li", "button"]);
    const button = item.children[0]!;
    expect(button.type).toBe("button");
    expect(button.text).toContain(problemKindLabels["loose-node"]);
    button.clicks[0]!();
    expect(picked).toBe(1);
  });
});

describe("row detail", () => {
  it("puts the kit's sentence of a blocked road in the detail, not in the line", () => {
    const blocked: Problem = {
      code: "blocked-road",
      item: { type: "road", id: "r1" },
      at: { x: 3, y: 4 },
      params: { message: "Kit sentence." },
    };
    const row = rowsOf([blocked])[0]!;
    expect(row.detail).toBe("Kit sentence.");
    expect(row.line).not.toContain("Kit sentence.");
    expect(rowsOf([looseProblem()])[0]!.detail).toBe("");
  });
});

function looseProblem(): Problem {
  return { code: "loose-node", item: { type: "node", id: "n3" }, at: { x: 1, y: 2 }, params: {} };
}

// --- Grid ---------------------------------------------------------------------------

describe("Grid controls", () => {
  function gridSetup() {
    const t = {
      toggleButton: Object.assign(new FakeButton(), { textContent: "" as string | null }),
      stepField: new FakeSelect(),
      statusLine: { textContent: "" as string | null },
      applied: [] as Array<number | null>,
    };
    const panel = mountGridPanel({ ...t, apply: (step) => void t.applied.push(step) });
    return { ...t, panel };
  }

  it("starts off, with the step disabled and set to 10", () => {
    const t = gridSetup();
    expect(t.toggleButton.textContent).toBe(buttons.gridOff);
    expect(t.toggleButton.attributes["aria-pressed"]).toBe("false");
    expect(t.stepField.disabled).toBe(true);
    expect(t.stepField.value).toBe("10");
    expect(t.applied).toEqual([]);
  });

  it("turns on with the step and off again", () => {
    const t = gridSetup();
    t.toggleButton.click();
    expect(t.applied).toEqual([10]);
    expect(t.toggleButton.textContent).toBe(buttons.gridOn);
    expect(t.toggleButton.attributes["aria-pressed"]).toBe("true");
    expect(t.stepField.disabled).toBe(false);
    expect(t.statusLine.textContent).toBe(statusGrid(true, 10));
    t.toggleButton.click();
    expect(t.applied).toEqual([10, null]);
    expect(t.stepField.disabled).toBe(true);
    expect(t.statusLine.textContent).toBe(statusGrid(false, 10));
  });

  it("takes each of the four steps and refuses any other", () => {
    const t = gridSetup();
    t.toggleButton.click();
    for (const step of GRID_STEPS) t.stepField.choose(String(step));
    expect(t.applied).toEqual([10, 5, 10, 20, 50]);
    t.stepField.choose("7");
    expect(t.panel.step).toBe(50);
    expect(t.stepField.value).toBe("50");
  });

  it("remembers the step while the Grid is off", () => {
    const t = gridSetup();
    t.stepField.choose("20");
    expect(t.panel.on).toBe(false);
    expect(t.applied).toEqual([null]);
    t.toggleButton.click();
    expect(t.applied).toEqual([null, 20]);
  });
});

// --- bring into view ---------------------------------------------------------------------

describe("CameraController.bringIntoView", () => {
  it("leaves the camera alone for a point on screen and centres one outside", () => {
    const camera = new CameraController(400, 300);
    camera.centerOn({ x: 200, y: 150 });
    const before = camera.camera;
    expect(camera.bringIntoView({ x: 200, y: 150 })).toBe(false);
    expect(camera.camera).toBe(before);
    const far = { x: 5000, y: 4000 };
    expect(camera.bringIntoView(far)).toBe(true);
    expect(camera.camera.centerX).toBe(5000);
    expect(camera.camera.centerY).toBe(4000);
    expect(camera.bringIntoView(far)).toBe(false);
  });

  it("treats a point at the edge as outside, so it is never half hidden", () => {
    const camera = new CameraController(400, 300);
    camera.centerOn({ x: 200, y: 150 });
    const zoom = camera.camera.zoom;
    const edge = { x: 200 + (200 - 10) / zoom, y: 150 };
    expect(camera.bringIntoView(edge, 40)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { Engine, resolveStyle } from "@kit/index.js";
import {
  addArea,
  deleteArea,
  moveArea,
  moveAreaVertex,
  setAreaKind,
} from "../src/model/areas.js";
import { runCheck } from "../src/model/check.js";
import type { Document, Pt } from "../src/model/types.js";
import { mountAreaDetails } from "../src/ui/area-details.js";
import { EditorView } from "../src/ui/editor-view.js";
import { hint, selectionText, status } from "../src/voice.js";
import { emptyDocument } from "./generators.js";
import { FakeBox, FakeButton, FakeSelect } from "./fake-dom.js";
import { FakeSurface } from "./fake-canvas.js";

const SQUARE: Pt[] = [
  { x: 100, y: 100 },
  { x: 200, y: 100 },
  { x: 200, y: 200 },
  { x: 100, y: 200 },
];

function withArea(): Document {
  const r = addArea(emptyDocument(), "water", SQUARE);
  if ("error" in r) throw new Error(r.error);
  return r.doc;
}

describe("addArea", () => {
  it("adds an area of the given kind with a new id and leaves the argument alone", () => {
    const before = emptyDocument();
    const r = addArea(before, "mountain", SQUARE);
    if ("error" in r) throw new Error(r.error);
    expect(r.area).toEqual({ id: "a1", kind: "mountain", polygon: SQUARE });
    expect(r.doc.blockedAreas).toHaveLength(1);
    expect(r.doc.counters.area).toBe(2);
    expect(before.blockedAreas).toEqual([]);
  });

  it("gives the same Document and a plain error for fewer than 3 points", () => {
    const doc = emptyDocument();
    for (const n of [0, 1, 2]) {
      const r = addArea(doc, "wall", SQUARE.slice(0, n));
      expect(r).toEqual({ doc, error: "area-needs-three-points" });
      expect(r.doc).toBe(doc);
    }
    expect(hint("area-needs-three-points")).toContain("3 points");
  });

  it("refuses a kind that is not offered and a point that is not a number", () => {
    const doc = emptyDocument();
    expect(addArea(doc, "lava" as never, SQUARE)).toEqual({ doc, error: "bad-kind" });
    const bad = [...SQUARE.slice(0, 2), { x: NaN, y: 1 }];
    expect(addArea(doc, "wall", bad)).toEqual({ doc, error: "bad-number" });
  });

  it("keeps the corners inside the Work_Area_Size", () => {
    const r = addArea(emptyDocument(), "wall", [
      { x: -50, y: 10 },
      { x: 5000, y: 10 },
      { x: 10, y: 9000 },
    ]);
    if ("error" in r) throw new Error(r.error);
    expect(r.area?.polygon).toEqual([
      { x: 0, y: 10 },
      { x: 800, y: 10 },
      { x: 10, y: 600 },
    ]);
  });

  it("gives each new area its own id", () => {
    const twice = addArea(withArea(), "wall", SQUARE);
    if ("error" in twice) throw new Error(twice.error);
    expect(twice.doc.blockedAreas.map((a) => a.id)).toEqual(["a1", "a2"]);
  });
});

describe("area changes", () => {
  it("changes the kind, and the same kind gives the same Document", () => {
    const doc = withArea();
    const changed = setAreaKind(doc, "a1", "wall");
    expect("error" in changed).toBe(false);
    expect(changed.doc.blockedAreas[0]?.kind).toBe("wall");
    expect(setAreaKind(doc, "a1", "water").doc).toBe(doc);
    expect(setAreaKind(doc, "zz", "wall").doc).toBe(doc);
    expect(setAreaKind(doc, "a1", "lava" as never)).toEqual({ doc, error: "bad-kind" });
  });

  it("moves one corner and leaves the others", () => {
    const doc = withArea();
    const r = moveAreaVertex(doc, "a1", 2, { x: 250, y: 260 });
    expect(r.doc.blockedAreas[0]?.polygon).toEqual([SQUARE[0], SQUARE[1], { x: 250, y: 260 }, SQUARE[3]]);
    expect(moveAreaVertex(doc, "a1", 9, { x: 1, y: 1 }).doc).toBe(doc);
    expect(moveAreaVertex(doc, "a1", 0, SQUARE[0]!).doc).toBe(doc);
    expect(moveAreaVertex(doc, "a1", 0, { x: Infinity, y: 0 })).toEqual({ doc, error: "bad-number" });
  });

  it("moves the whole area and keeps its shape, stopping at the border", () => {
    const doc = withArea();
    const r = moveArea(doc, "a1", 30, -20);
    expect(r.doc.blockedAreas[0]?.polygon[0]).toEqual({ x: 130, y: 80 });
    expect(r.doc.blockedAreas[0]?.polygon[2]).toEqual({ x: 230, y: 180 });
    const far = moveArea(doc, "a1", -1000, 1000);
    expect(far.doc.blockedAreas[0]?.polygon[0]).toEqual({ x: 0, y: 500 });
    expect(far.doc.blockedAreas[0]?.polygon[2]).toEqual({ x: 100, y: 600 });
    expect(moveArea(doc, "a1", 0, 0).doc).toBe(doc);
    expect(moveArea(doc, "a1", NaN, 0)).toEqual({ doc, error: "bad-number" });
  });

  it("deletes an area; an unknown id gives the same Document", () => {
    const doc = withArea();
    expect(deleteArea(doc, "a1").doc.blockedAreas).toEqual([]);
    expect(deleteArea(doc, "zz").doc).toBe(doc);
  });

  it("says in words what a selected area and corner are", () => {
    const doc = withArea();
    expect(selectionText(doc, { type: "area", id: "a1" })).toBe("Blocked area a1, water, 4 corners.");
    expect(selectionText(doc, { type: "area", id: "a1", vertex: 1 })).toBe("Corner 2 of water area a1.");
  });
});

function roadDocument(): Document {
  const doc = emptyDocument();
  doc.nodes = [
    { id: "n1", x: 100, y: 150 },
    { id: "n2", x: 300, y: 150 },
  ];
  doc.roads = [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" }];
  doc.counters = { ...doc.counters, node: 3, road: 2 };
  return doc;
}

describe("a road through a blocked area", () => {
  const through = (): Document => {
    const r = addArea(roadDocument(), "wall", [
      { x: 180, y: 100 },
      { x: 220, y: 100 },
      { x: 220, y: 200 },
      { x: 180, y: 200 },
    ]);
    if ("error" in r) throw new Error(r.error);
    return r.doc;
  };

  it("is listed by the Check as a blocked-road Problem, and not before the area", () => {
    expect(runCheck(roadDocument(), () => new Engine()).map((p) => p.code)).not.toContain("blocked-road");
    const found = runCheck(through(), () => new Engine()).filter((p) => p.code === "blocked-road");
    expect(found).toHaveLength(1);
    expect(found[0]?.item).toEqual({ type: "road", id: "r1" });
  });

  it("is drawn in the blocked-road colour (red) by the editor view", () => {
    const doc = through();
    const surface = new FakeSurface();
    const view = new EditorView({ surface, engine: new Engine(), onDirty: () => undefined, onNote: () => undefined }, doc);
    expect(view.loadDocument(doc)).toEqual({ ok: true });
    view.resize(800, 600);
    view.setScene({ doc });
    expect(view.draw()).toBe(true);
    const style = resolveStyle(undefined).resolved;
    const colours = surface.calls.filter((c) => c.op === "setStrokeColor" || c.op === "setFillColor").map((c) => c.args[0]);
    expect(colours).toContain(style.blockedRoadColor);

    // The same view without the area has no red road.
    const plain = roadDocument();
    const other = new FakeSurface();
    const view2 = new EditorView({ surface: other, engine: new Engine(), onDirty: () => undefined, onNote: () => undefined }, plain);
    view2.loadDocument(plain);
    view2.resize(800, 600);
    view2.setScene({ doc: plain });
    view2.draw();
    const colours2 = other.calls.filter((c) => c.op === "setStrokeColor" || c.op === "setFillColor").map((c) => c.args[0]);
    expect(colours2).not.toContain(style.blockedRoadColor);
  });
});

function detailsSetup(start: Document) {
  const form = new FakeBox();
  const kindField = new FakeSelect();
  const deleteButton = new FakeButton();
  const statusLine = { textContent: "" as string | null };
  const steps: Document[] = [];
  let shown = start;
  const details = mountAreaDetails({
    form,
    kindField,
    deleteButton,
    statusLine,
    getDocument: () => shown,
    commit: (doc) => {
      steps.push(doc);
      shown = doc;
    },
  });
  return { form, kindField, deleteButton, statusLine, steps, details, doc: () => shown };
}

describe("area details", () => {
  it("shows the fields for a selected area only, with its kind", () => {
    const doc = withArea();
    const t = detailsSetup(doc);
    expect(t.form.hidden).toBe(true);
    t.details.show(doc, { type: "area", id: "a1" });
    expect(t.form.hidden).toBe(false);
    expect(t.kindField.value).toBe("water");
    t.details.show(doc, { type: "area", id: "a1", vertex: 0 });
    expect(t.form.hidden).toBe(false);
    t.details.show(doc, { type: "road", id: "r1" });
    expect(t.form.hidden).toBe(true);
  });

  it("a new kind is one History step; the same kind is none", () => {
    const doc = withArea();
    const t = detailsSetup(doc);
    t.details.show(doc, { type: "area", id: "a1" });
    t.kindField.choose("water");
    expect(t.steps).toHaveLength(0);
    t.kindField.choose("mountain");
    expect(t.steps).toHaveLength(1);
    expect(t.doc().blockedAreas[0]?.kind).toBe("mountain");
    expect(t.statusLine.textContent).toBe(status.areaChanged);
  });

  it("Delete removes the area as one History step", () => {
    const doc = withArea();
    const t = detailsSetup(doc);
    t.details.show(doc, { type: "area", id: "a1" });
    t.deleteButton.click();
    expect(t.steps).toHaveLength(1);
    expect(t.doc().blockedAreas).toEqual([]);
    expect(t.statusLine.textContent).toBe(status.deleted);
  });
});

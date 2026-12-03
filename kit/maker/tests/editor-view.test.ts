import { describe, expect, it } from "vitest";
import { Engine, MAX_ZOOM, MIN_ZOOM, createCamera, resolveStyle } from "@kit/index.js";
import type { Camera } from "@kit/index.js";
import { blankDocument } from "../src/model/blank.js";
import { documentToText } from "../src/model/serialize.js";
import type { Document, Problem } from "../src/model/types.js";
import { palette } from "../src/palette.js";
import {
  CameraController,
  EDITOR_ROAD_MIN_PX,
  EditorView,
  GRID_MIN_SPACING_PX,
  KEY_ZOOM_FACTOR,
  LEADER_END_RADIUS_PX,
  MARK_OFFSET_PX,
  PanZoomGestures,
  SNAP_RING_RADIUS_PX,
  SNAP_SQUARE_HALF_PX,
  drawGridDots,
  drawKeyboardCursor,
  drawProblemLeaders,
  drawProblemMarks,
  drawSelection,
  drawSnapMarker,
  gridDotPoints,
  markShapeOf,
  mountEditorView,
  placeProblemMarks,
  selectionOutline,
  snapMarkerShape,
  wheelFactor,
} from "../src/ui/editor-view.js";
import { status, statusViewProblem } from "../src/voice.js";
import { FakeCanvasElement, FakeFrames, FakeSurface } from "./fake-canvas.js";

const SIZE = { width: 800, height: 600 };

function camera(init: Partial<Camera> = {}): Camera {
  const made = createCamera({ centerX: 400, centerY: 300, zoom: 1, viewportWidth: 800, viewportHeight: 600, ...init });
  if ("message" in made) throw new Error(made.message);
  return made;
}

function problem(code: Problem["code"], x: number, y: number): Problem {
  return { code, at: { x, y }, params: {} };
}

function documentWithBlockedRoad(): Document {
  const doc = blankDocument(SIZE);
  doc.nodes = [
    { id: "n1", x: 100, y: 100 },
    { id: "n2", x: 500, y: 100 },
  ];
  doc.roads = [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" }];
  doc.places = [{ id: "p1", name: "Bank", category: "shop", x: 120, y: 120 }];
  doc.blockedAreas = [
    {
      id: "a1",
      kind: "wall",
      polygon: [
        { x: 280, y: 50 },
        { x: 320, y: 50 },
        { x: 320, y: 150 },
        { x: 280, y: 150 },
      ],
    },
  ];
  return doc;
}

describe("blank Document", () => {
  it("is accepted by the kit", () => {
    const loaded = new Engine().loadMap(documentToText(blankDocument(SIZE)));
    expect("errors" in loaded).toBe(false);
  });
});

describe("wheelFactor", () => {
  it("zooms in for a wheel turned away, out for one turned toward, within limits", () => {
    expect(wheelFactor(-100, 0)).toBeGreaterThan(1);
    expect(wheelFactor(100, 0)).toBeLessThan(1);
    expect(wheelFactor(-1e9, 0)).toBe(2);
    expect(wheelFactor(1e9, 0)).toBe(0.5);
    expect(wheelFactor(Number.NaN, 0)).toBe(1);
    expect(wheelFactor(-3, 1)).toBeCloseTo(wheelFactor(-48, 0));
  });
});

describe("CameraController", () => {
  it("keeps the world point under the pointer fixed while zooming", () => {
    const c = new CameraController(400, 300);
    c.fit(SIZE);
    const anchor = { x: 100, y: 50 };
    const before = c.toWorld(anchor);
    expect(c.zoomBy(anchor, 2)).toBe(true);
    const after = c.toWorld(anchor);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it("fits the whole Work_Area_Size inside the viewport", () => {
    const c = new CameraController(400, 300);
    c.fit(SIZE);
    const { zoom, centerX, centerY } = c.camera;
    expect(centerX).toBe(400);
    expect(centerY).toBe(300);
    expect(SIZE.width * zoom).toBeLessThanOrEqual(400);
    expect(SIZE.height * zoom).toBeLessThanOrEqual(300);
    expect(c.limit).toBeNull();
  });

  it("stops at the kit zoom range and says which end", () => {
    const c = new CameraController(400, 300);
    for (let i = 0; i < 40 && c.camera.zoom < MAX_ZOOM; i++) c.zoomAtCentre(2);
    expect(c.camera.zoom).toBe(MAX_ZOOM);
    expect(c.limit).toBe("in");
    expect(c.zoomAtCentre(2)).toBe(false);
    expect(c.limit).toBe("in");
    c.zoomAtCentre(0.5);
    expect(c.limit).toBeNull();
    for (let i = 0; i < 60 && c.camera.zoom > MIN_ZOOM; i++) c.zoomAtCentre(0.5);
    expect(c.camera.zoom).toBe(MIN_ZOOM);
    expect(c.limit).toBe("out");
  });

  it("pans by the distance dragged and by one tenth of the viewport per arrow key", () => {
    const c = new CameraController(400, 300);
    const start = c.camera;
    c.panBy(40, -20);
    expect(c.camera.centerX).toBeCloseTo(start.centerX - 40 / start.zoom);
    expect(c.camera.centerY).toBeCloseTo(start.centerY + 20 / start.zoom);
    const mid = c.camera;
    c.panByKeys(1, 0);
    // Right arrow: the view moves right, so the centre moves right.
    expect(c.camera.centerX).toBeCloseTo(mid.centerX + 400 / 10 / mid.zoom);
    c.panByKeys(0, -1);
    expect(c.camera.centerY).toBeCloseTo(mid.centerY - 300 / 10 / mid.zoom);
  });

  it("answers the + - 0 keys and ignores others", () => {
    const c = new CameraController(400, 300);
    c.fit(SIZE);
    const fitted = c.camera.zoom;
    expect(c.zoomKey({ key: "+" }, SIZE)).toBe(true);
    expect(c.camera.zoom).toBeCloseTo(fitted * KEY_ZOOM_FACTOR);
    expect(c.zoomKey({ key: "-" }, SIZE)).toBe(true);
    expect(c.camera.zoom).toBeCloseTo(fitted);
    c.zoomAtCentre(3);
    expect(c.zoomKey({ key: "0" }, SIZE)).toBe(true);
    expect(c.camera.zoom).toBeCloseTo(fitted);
    expect(c.zoomKey({ key: "v" }, SIZE)).toBe(false);
    expect(c.zoomKey({ key: "ArrowLeft" }, SIZE)).toBe(false);
  });
});

describe("PanZoomGestures", () => {
  const plain = { button: 0, spaceHeld: false, primaryPans: false };

  it("pans with a primary drag only when told to, with Space, or with the middle button", () => {
    const c = new CameraController(400, 300);
    const g = new PanZoomGestures(c);
    expect(g.down(1, { x: 10, y: 10 }, plain)).toBe(false);
    expect(g.move(1, { x: 50, y: 10 })).toBe(false);
    g.up(1);

    expect(g.down(2, { x: 10, y: 10 }, { ...plain, primaryPans: true })).toBe(true);
    const before = c.camera.centerX;
    expect(g.move(2, { x: 60, y: 10 })).toBe(true);
    expect(c.camera.centerX).toBeLessThan(before);
    g.up(2);
    expect(g.isPanning).toBe(false);

    expect(g.down(3, { x: 0, y: 0 }, { ...plain, spaceHeld: true })).toBe(true);
    g.up(3);
    expect(g.down(4, { x: 0, y: 0 }, { button: 1, spaceHeld: false, primaryPans: false })).toBe(true);
    g.up(4);
    expect(g.down(5, { x: 0, y: 0 }, { button: 2, spaceHeld: false, primaryPans: true })).toBe(false);
  });

  it("zooms around the middle of two fingers and stops panning when one lifts", () => {
    const c = new CameraController(400, 300);
    const g = new PanZoomGestures(c);
    const zoom0 = c.camera.zoom;
    expect(g.down(1, { x: 100, y: 100 }, plain)).toBe(false);
    expect(g.down(2, { x: 200, y: 100 }, plain)).toBe(true);
    expect(g.pinching).toBe(true);
    const worldAtMid = c.toWorld({ x: 150, y: 100 });
    expect(g.move(2, { x: 300, y: 100 })).toBe(true);
    expect(c.camera.zoom).toBeCloseTo(zoom0 * 2);
    // The point that was under the old middle is now under the new middle.
    const now = c.toWorld({ x: 200, y: 100 });
    expect(now.x).toBeCloseTo(worldAtMid.x, 6);
    expect(now.y).toBeCloseTo(worldAtMid.y, 6);
    g.up(2);
    expect(g.pinching).toBe(false);
    expect(g.move(1, { x: 150, y: 100 })).toBe(false);
  });
});

describe("gridDotPoints", () => {
  it("gives one dot per Grid point inside the Work_Area_Size", () => {
    expect(gridDotPoints(camera(), SIZE, 100)).toHaveLength(9 * 7);
    expect(gridDotPoints(camera(), SIZE, 0)).toEqual([]);
  });

  it("thins the dots out when they would crowd", () => {
    const points = gridDotPoints(camera({ zoom: 0.05 }), SIZE, 100);
    expect(points).toHaveLength(5 * 4);
    const xs = [...new Set(points.map((p) => Math.round(p.x)))].sort((a, b) => a - b);
    expect(xs[1]! - xs[0]!).toBeGreaterThanOrEqual(GRID_MIN_SPACING_PX);
  });

  it("gives only the dots in view when zoomed in", () => {
    const points = gridDotPoints(camera({ zoom: 10 }), SIZE, 100);
    expect(points).toHaveLength(1);
    expect(points[0]!.x).toBeCloseTo(400);
    expect(points[0]!.y).toBeCloseTo(300);
  });
});

describe("Problem marks", () => {
  it("uses a ring for errors and a diamond for hints", () => {
    expect(markShapeOf(problem("kit-error", 0, 0))).toBe("ring");
    expect(markShapeOf(problem("blocked-road", 0, 0))).toBe("ring");
    expect(markShapeOf(problem("same-name", 0, 0))).toBe("diamond");
  });

  it("puts each mark next to its item, numbered as in the list, and moves a mark that would cover another", () => {
    const marks = placeProblemMarks([problem("kit-error", 100, 100), problem("same-name", 100, 100)], camera());
    expect(marks.map((m) => m.number)).toEqual([1, 2]);
    expect(marks[0]).toMatchObject({ x: 100 + MARK_OFFSET_PX, y: 100 - MARK_OFFSET_PX, shape: "ring" });
    expect(marks[1]!.shape).toBe("diamond");
    expect(Math.hypot(marks[1]!.x - marks[0]!.x, marks[1]!.y - marks[0]!.y)).toBeGreaterThan(18);
  });

  it("leaves out marks that are off screen but keeps the list numbers", () => {
    const marks = placeProblemMarks([problem("loose-node", 5000, 5000), problem("loose-node", 50, 50)], camera());
    expect(marks.map((m) => m.number)).toEqual([2]);
  });

  it("ties each mark to its item with a leader line that ends on the item (finding F5)", () => {
    const marks = placeProblemMarks([problem("loose-node", 100, 100), problem("loose-node", 110, 100)], camera());
    expect(marks[0]!.anchor).toEqual({ x: 100, y: 100 });
    expect(marks[1]!.anchor).toEqual({ x: 110, y: 100 });
    const s = new FakeSurface();
    drawProblemLeaders(s, marks);
    const lines = s.of("lineTo").map((c) => c.args);
    expect(lines).toEqual(marks.map((m) => [m.x, m.y]));
    const starts = s.of("moveTo").map((c) => c.args);
    expect(starts).toEqual(marks.map((m) => [m.anchor.x, m.anchor.y]));
    // A ring round the item itself, so the point is clearly the one named.
    expect(s.of("arc").map((c) => c.args.slice(0, 3))).toEqual(marks.map((m) => [m.anchor.x, m.anchor.y, LEADER_END_RADIUS_PX]));
    const none = new FakeSurface();
    drawProblemLeaders(none, []);
    expect(none.calls).toEqual([]);
  });

  it("draws the number, a circle for a ring and no circle for a diamond", () => {
    const ring = new FakeSurface();
    drawProblemMarks(ring, placeProblemMarks([problem("kit-error", 100, 100)], camera()));
    expect(ring.of("arc")).toHaveLength(1);
    expect(ring.of("drawText")[0]!.args[0]).toBe("1");
    expect(ring.of("setStrokeColor")[0]!.args[0]).toBe(palette.red);

    const diamond = new FakeSurface();
    drawProblemMarks(diamond, placeProblemMarks([problem("same-name", 100, 100)], camera()));
    expect(diamond.of("arc")).toHaveLength(0);
    expect(diamond.of("lineTo")).toHaveLength(3);
    expect(diamond.of("setFillColor")[0]!.args[0]).toBe(palette.amber);
    expect(diamond.of("drawText")[0]!.args[0]).toBe("1");
  });
});

describe("selected road", () => {
  it("draws only an edge outside the road, so the road's red stays visible (finding F3)", () => {
    const s = new FakeSurface();
    drawSelection(s, camera(), { kind: "segment", a: { x: 100, y: 100 }, b: { x: 500, y: 100 }, width: 8 });
    expect(s.of("setGlobalAlpha")).toHaveLength(0);
    const widths = s.of("setLineWidth").map((c) => c.args[0] as number);
    expect(Math.max(...widths)).toBeLessThanOrEqual(3);
    const points = [...s.of("moveTo"), ...s.of("lineTo")].map((c) => c.args as [number, number]);
    expect(points.length).toBe(4);
    // Every corner of the line is farther from the middle of the road than the road's half width plus the line.
    for (const [, y] of points) expect(Math.abs(y - 100)).toBeGreaterThan(4 + 1.5);
  });
});

describe("overlay shapes", () => {
  it("marks a node with a ring, a road with a square and the Grid or free ground with a dot", () => {
    expect(snapMarkerShape("node")).toBe("ring");
    expect(snapMarkerShape("road")).toBe("square");
    expect(snapMarkerShape("grid")).toBe("dot");
    expect(snapMarkerShape("free")).toBe("dot");
    const s = new FakeSurface();
    drawSnapMarker(s, camera(), { kind: "node", point: { x: 10, y: 10 } });
    expect(s.of("arc")).toHaveLength(1);
    expect(s.of("stroke")).toHaveLength(1);
    const q = new FakeSurface();
    drawSnapMarker(q, camera(), { kind: "road", point: { x: 10, y: 10 } });
    expect(q.of("arc")).toHaveLength(0);
    expect(q.of("closePath")).toHaveLength(1);
  });

  it("draws a snap marker larger than the node handle, on a road end and on a road (finding F4)", () => {
    const end = new FakeSurface();
    drawSnapMarker(end, camera(), { kind: "node", point: { x: 10, y: 10 } });
    expect(end.of("arc")[0]!.args[2]).toBe(SNAP_RING_RADIUS_PX);
    expect(SNAP_RING_RADIUS_PX).toBeGreaterThanOrEqual(14);
    expect(SNAP_SQUARE_HALF_PX).toBeGreaterThanOrEqual(8);
    expect(end.of("setLineWidth")[0]!.args[0]).toBeGreaterThanOrEqual(3);
    const road = new FakeSurface();
    drawSnapMarker(road, camera(), { kind: "road", point: { x: 10, y: 10 } });
    const xs = road.of("lineTo").map((c) => c.args[0] as number);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(2 * SNAP_SQUARE_HALF_PX);
  });

  it("draws every Grid dot in one fill and nothing for no dots", () => {
    const s = new FakeSurface();
    drawGridDots(s, gridDotPoints(camera(), SIZE, 100));
    expect(s.of("arc")).toHaveLength(63);
    expect(s.of("fill")).toHaveLength(1);
    expect(s.of("setFillColor")[0]!.args[0]).toBe(palette.gridDot);
    const none = new FakeSurface();
    drawGridDots(none, []);
    expect(none.calls).toEqual([]);
  });

  it("draws the keyboard cursor as a cross", () => {
    const s = new FakeSurface();
    drawKeyboardCursor(s, camera(), { x: 50, y: 60 });
    expect(s.of("stroke")).toHaveLength(2);
    expect(s.of("setStrokeColor")[0]!.args[0]).toBe(palette.blue);
  });

  it("describes what a selection looks like, or nothing when the item is gone", () => {
    const doc = documentWithBlockedRoad();
    doc.props = [{ id: "x1", kind: "block", x: 50, y: 50, width: 20, height: 10, rotationDegrees: 90 }];
    expect(selectionOutline(doc, { type: "node", id: "n1" })).toEqual({ kind: "point", at: { x: 100, y: 100 }, vertex: false });
    expect(selectionOutline(doc, { type: "road", id: "r1" })).toMatchObject({ kind: "segment", width: 8 });
    expect(selectionOutline(doc, { type: "place", id: "p1" })).toMatchObject({ kind: "point" });
    expect(selectionOutline(doc, { type: "area", id: "a1" })).toMatchObject({ kind: "polygon" });
    expect(selectionOutline(doc, { type: "area", id: "a1", vertex: 2 })).toEqual({
      kind: "point",
      at: { x: 320, y: 150 },
      vertex: true,
    });
    const prop = selectionOutline(doc, { type: "prop", id: "x1" });
    expect(prop?.kind).toBe("polygon");
    if (prop?.kind === "polygon") {
      // Turned a quarter: the 20 wide side runs up and down.
      const xs = prop.points.map((p) => p.x);
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(10);
    }
    expect(selectionOutline(doc, { type: "road", id: "nope" })).toBeNull();
  });
});

describe("EditorView", () => {
  function make(doc = blankDocument(SIZE)) {
    const surface = new FakeSurface();
    const notes: Array<string | null> = [];
    let dirty = 0;
    const view = new EditorView(
      { surface, engine: new Engine(), onDirty: () => dirty++, onNote: (t) => notes.push(t) },
      doc,
    );
    return { view, surface, notes, dirty: () => dirty };
  }

  it("waits without error while the container has no size, and draws when a size returns", () => {
    const { view, surface, notes } = make();
    view.resize(0, 0);
    expect(view.hasSize).toBe(false);
    expect(view.draw()).toBe(false);
    expect(surface.resizes).toEqual([]);
    expect(surface.calls).toEqual([]);
    expect(notes).toEqual([]);

    view.resize(400, 300);
    expect(view.hasSize).toBe(true);
    expect(surface.resizes).toEqual([[400, 300, 1]]);
    expect(view.draw()).toBe(true);
    expect(surface.calls.length).toBeGreaterThan(0);
    expect(notes).toEqual([]);
  });

  it("draws a road at least EDITOR_ROAD_MIN_PX wide when the view is far out, and keeps its width in the Document", () => {
    const doc: Document = {
      ...blankDocument(SIZE),
      nodes: [
        { id: "n1", x: 100, y: 300 },
        { id: "n2", x: 700, y: 300 },
      ],
      roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 6, kind: "side" }],
    };
    const { view, surface } = make(doc);
    expect(view.loadDocument(doc).ok).toBe(true);
    // The fitted view of an 800 by 600 map in 400 by 300: under half a pixel a unit, a 6 unit road under 3 pixels.
    view.resize(400, 300);
    expect(6 * view.camera.camera.zoom).toBeLessThan(EDITOR_ROAD_MIN_PX);
    surface.clear();
    view.draw();
    // The road's fill: the width set after its colour, in map units under the camera's zoom.
    const fill = resolveStyle(doc.style).resolved.roadColors.side;
    const at = surface.calls.findIndex((c) => c.op === "setStrokeColor" && c.args[0] === fill);
    expect(at).toBeGreaterThanOrEqual(0);
    const width = surface.calls.slice(at).find((c) => c.op === "setLineWidth")!.args[0] as number;
    expect(width * view.camera.camera.zoom).toBeCloseTo(EDITOR_ROAD_MIN_PX, 5);
    // The Document keeps its own width.
    expect(doc.roads[0]!.width).toBe(6);
  });

  it("fits the Work_Area_Size when the first size arrives", () => {
    const { view } = make();
    view.resize(400, 300);
    expect(view.camera.camera.centerX).toBe(400);
    expect(view.camera.camera.zoom).toBeCloseTo(Math.min(352 / 800, 252 / 600));
  });

  it("clears a note it wrote itself when a size returns, and writes none for a zero size", () => {
    const { view, surface, notes } = make();
    surface.resizeResult = { message: "The canvas is too big." };
    view.resize(400, 300);
    expect(notes).toEqual([statusViewProblem("The canvas is too big.")]);
    expect(view.currentNote).toBe(statusViewProblem("The canvas is too big."));
    expect(view.hasSize).toBe(false);

    view.resize(0, 0);
    expect(notes).toHaveLength(1);

    surface.resizeResult = undefined;
    view.resize(400, 300);
    expect(notes).toEqual([statusViewProblem("The canvas is too big."), null]);
    expect(view.currentNote).toBeNull();
  });

  it("reports a zoom limit and clears the report when the zoom moves away", () => {
    const { view, notes } = make();
    view.resize(400, 300);
    view.camera.zoomAtCentre(1e9);
    view.cameraChanged();
    expect(notes).toEqual([status.zoomLimitIn]);
    view.camera.zoomAtCentre(0.5);
    view.cameraChanged();
    expect(notes).toEqual([status.zoomLimitIn, null]);
  });

  it("never clears a note that is not its own", () => {
    const { view, notes } = make();
    view.resize(400, 300);
    view.cameraChanged();
    view.fit();
    expect(notes).toEqual([]);
  });

  it("asks for a frame on every change", () => {
    const { view, dirty } = make();
    view.setScene({ gridStep: 50 });
    view.loadDocument(blankDocument(SIZE));
    expect(dirty()).toBe(0);
    view.resize(400, 300);
    expect(dirty()).toBe(1);
    view.setScene({ gridStep: null });
    view.loadDocument(blankDocument(SIZE));
    view.cameraChanged();
    expect(dirty()).toBe(4);
  });

  it("draws the kit layers, the red mark of a blocked road, the Work_Area border, then names, then Problem marks", () => {
    const doc = documentWithBlockedRoad();
    const { view, surface } = make(doc);
    expect(view.loadDocument(doc)).toEqual({ ok: true });
    view.resize(800, 600);
    view.camera.fit({ width: 800, height: 600 }, 0);
    view.setScene({ doc, problems: [problem("blocked-road", 200, 100)], gridStep: 100 });
    expect(view.draw()).toBe(true);

    const style = resolveStyle(undefined).resolved;
    const colours = surface.calls.filter((c) => c.op === "setStrokeColor" || c.op === "setFillColor").map((c) => c.args[0]);
    expect(colours).toContain(style.roadOutlineColor);
    expect(colours).toContain(style.blockedRoadColor);

    const at = (pred: (c: { op: string; args: unknown[] }) => boolean): number => surface.calls.findIndex(pred);
    const border = at((c) => c.op === "setStrokeColor" && c.args[0] === palette.workBorder);
    const roads = at((c) => c.op === "setStrokeColor" && c.args[0] === style.roadOutlineColor);
    const name = at((c) => c.op === "drawText" && c.args[0] === "Bank");
    const mark = at((c) => c.op === "drawText" && c.args[0] === "1");
    expect(roads).toBeGreaterThanOrEqual(0);
    expect(border).toBeGreaterThan(roads);
    expect(name).toBeGreaterThan(border);
    expect(mark).toBeGreaterThan(name);
  });

  it("keeps drawing the last good map when a load is refused", () => {
    const good = documentWithBlockedRoad();
    const { view, surface } = make(good);
    expect(view.loadDocument(good).ok).toBe(true);
    view.resize(800, 600);
    const broken: Document = { ...good, roads: [{ id: "r9", fromNodeId: "missing", toNodeId: "n2", width: 8, kind: "side" }] };
    const outcome = view.loadDocument(broken);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.length).toBeGreaterThan(0);
    surface.clear();
    expect(view.draw()).toBe(true);
    const style = resolveStyle(undefined).resolved;
    expect(surface.calls.some((c) => c.op === "setStrokeColor" && c.args[0] === style.roadOutlineColor)).toBe(true);
  });
});

describe("mountEditorView", () => {
  function mount() {
    const canvas = new FakeCanvasElement();
    const frames = new FakeFrames();
    const notes: Array<string | null> = [];
    let onSize: () => void = () => undefined;
    let stopped = false;
    const mounted = mountEditorView(canvas, {
      frames,
      document: blankDocument(SIZE),
      onNote: (t) => notes.push(t),
      observeSize: (_target, fn) => {
        onSize = fn;
        return () => void (stopped = true);
      },
    });
    if ("message" in mounted) throw new Error(mounted.message);
    return { canvas, frames, notes, mounted, size: () => onSize(), stopped: () => stopped };
  }

  it("draws nothing while hidden and draws in one frame when shown", () => {
    const { canvas, frames, size } = mount();
    expect(frames.count).toBe(0);
    expect(canvas.ctxCalls).toEqual([]);
    canvas.clientWidth = 400;
    canvas.clientHeight = 300;
    size();
    size();
    expect(frames.count).toBe(1);
    frames.run();
    expect(canvas.width).toBe(400);
    expect(canvas.ctxCalls).toContain("stroke");
    canvas.ctxCalls.length = 0;
    frames.run();
    expect(canvas.ctxCalls).toEqual([]);
  });

  it("learns a new canvas size on a press, before the size watcher reports it", () => {
    const { canvas, frames, mounted } = mount();
    canvas.clientWidth = 400;
    canvas.clientHeight = 300;
    mounted.syncSize();
    frames.run();
    const cam = mounted.view.camera;
    const centre = cam.toWorld({ x: 200, y: 150 });
    // The canvas lost 40 px of height; the watcher has not said so yet.
    canvas.clientHeight = 260;
    expect(mounted.view.isSize(400, 260)).toBe(false);
    canvas.fire("pointerdown", { pointerId: 1, button: 0, clientX: 200, clientY: 130 });
    canvas.fire("pointerup", { pointerId: 1, button: 0, clientX: 200, clientY: 130 });
    expect(mounted.view.isSize(400, 260)).toBe(true);
    // The camera now reads the press as the watcher's report would have it read.
    const after = cam.toWorld({ x: 200, y: 130 });
    mounted.syncSize();
    expect(cam.toWorld({ x: 200, y: 130 })).toEqual(after);
    expect(after).not.toEqual(cam.toWorld({ x: 200, y: 150 }));
    expect(centre.x).toBeCloseTo(after.x, 6);
  });

  it("zooms on the wheel around the pointer and on + - 0", () => {
    const { canvas, mounted } = mount();
    canvas.clientWidth = 400;
    canvas.clientHeight = 300;
    mounted.syncSize();
    const cam = mounted.view.camera;
    const z0 = cam.camera.zoom;
    const anchor = { x: 100, y: 50 };
    const before = cam.toWorld(anchor);
    expect(canvas.fire("wheel", { clientX: 100, clientY: 50, deltaY: -100, deltaMode: 0 })).toBe(true);
    expect(cam.camera.zoom).toBeGreaterThan(z0);
    const after = cam.toWorld(anchor);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(canvas.fire("keydown", { key: "+" })).toBe(true);
    const z1 = cam.camera.zoom;
    expect(canvas.fire("keydown", { key: "-" })).toBe(true);
    expect(cam.camera.zoom).toBeLessThan(z1);
    expect(canvas.fire("keydown", { key: "0" })).toBe(true);
    expect(cam.camera.zoom).toBeCloseTo(z0);
    expect(canvas.fire("keydown", { key: "q" })).toBe(false);
  });

  it("pans by dragging when a primary drag pans, and with Space held otherwise", () => {
    const { canvas, mounted } = mount();
    canvas.clientWidth = 400;
    canvas.clientHeight = 300;
    mounted.syncSize();
    const cam = mounted.view.camera;
    const down = { pointerId: 1, button: 0, clientX: 100, clientY: 100 };

    expect(canvas.fire("pointerdown", down)).toBe(false);
    canvas.fire("pointerup", down);

    const x0 = cam.camera.centerX;
    canvas.fire("keydown", { key: " " });
    expect(canvas.fire("pointerdown", down)).toBe(true);
    expect(canvas.captured.has(1)).toBe(true);
    canvas.fire("pointermove", { ...down, clientX: 140 });
    expect(cam.camera.centerX).toBeLessThan(x0);
    canvas.fire("pointerup", down);
    expect(canvas.captured.has(1)).toBe(false);
    canvas.fire("keyup", { key: " " });
    expect(canvas.fire("pointerdown", down)).toBe(false);
    canvas.fire("pointerup", down);

    mounted.setPrimaryDragPans(true);
    expect(canvas.fire("pointerdown", down)).toBe(true);
    canvas.fire("pointerup", down);
  });

  it("stops listening and watching on destroy", () => {
    const { canvas, mounted, stopped, frames } = mount();
    canvas.clientWidth = 400;
    canvas.clientHeight = 300;
    mounted.syncSize();
    mounted.destroy();
    expect(stopped()).toBe(true);
    expect(frames.count).toBe(0);
    for (const list of canvas.listeners.values()) expect(list).toHaveLength(0);
  });
});

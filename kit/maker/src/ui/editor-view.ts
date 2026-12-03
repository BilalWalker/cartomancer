// The editor canvas. It draws with the kit's own layer functions, so the
// editor shows what the kit's views will show, and adds the editing overlays
// on top: Grid dots, the Work_Area border, Node handles, the selection, the
// snap marker, the keyboard cursor, the road being drawn and Problem marks.
//
// The parts that need no browser are plain functions and classes here
// (`CameraController`, `PanZoomGestures`, `gridDotPoints`, `placeProblemMarks`,
// `selectionOutline`, the `draw...` overlay functions, `EditorView`). They
// take a `CanvasInterface`, so a test can pass a recording stand-in.
// `mountEditorView` is the thin DOM layer: events, the size observer and the
// one animation frame.

import {
  CanvasAdapter,
  Engine,
  MAX_ZOOM,
  MIN_ZOOM,
  createCamera,
  drawAboveGroup,
  drawBelowGroup,
  isViewError,
  panCamera,
  resolveStyle,
  screenToWorld,
  validateCamera,
  worldToScreen,
  zoomCamera,
} from "@kit/index.js";
import type {
  Camera,
  CanvasInterface,
  CanvasLike,
  EngineMap,
  ImageLookup,
  ResizeResult,
  ResolvedStyle,
  ViewError,
} from "@kit/index.js";
import { actionFor } from "../keys.js";
import type { KeyInput } from "../keys.js";
import { documentToText } from "../model/serialize.js";
import type { Document, ItemRef, Problem, Pt, SnapKind, SnapResult, WorkAreaSize } from "../model/types.js";
import { palette } from "../palette.js";
import { status, statusViewProblem } from "../voice.js";
import { RedrawLoop } from "./scheduler.js";
import type { FrameScheduler } from "./scheduler.js";

// --- camera glue ---------------------------------------------------------------

/** One key press of `+` or `-` multiplies the zoom by this. */
export const KEY_ZOOM_FACTOR = 1.25;
/** Space kept free around the Work_Area when it is fitted, in CSS pixels. */
export const FIT_MARGIN_PX = 24;
/** Most the zoom may change in one wheel event. */
const WHEEL_FACTOR_MIN = 0.5;
const WHEEL_FACTOR_MAX = 2;
const WHEEL_SPEED = 0.0015;
const LINE_HEIGHT_PX = 16;
const PAGE_HEIGHT_PX = 400;
const MAX_VIEWPORT = 16384;

/** The zoom factor for one wheel event (`deltaMode` 0 pixels, 1 lines, 2 pages). */
export function wheelFactor(deltaY: number, deltaMode: number): number {
  const pixels = deltaMode === 1 ? deltaY * LINE_HEIGHT_PX : deltaMode === 2 ? deltaY * PAGE_HEIGHT_PX : deltaY;
  if (!Number.isFinite(pixels)) return 1;
  return Math.min(WHEEL_FACTOR_MAX, Math.max(WHEEL_FACTOR_MIN, Math.exp(-pixels * WHEEL_SPEED)));
}

function fromKit(result: Camera | ViewError, fallback: Camera): Camera {
  return isViewError(result) ? fallback : result;
}

function clampViewport(value: number): number {
  return Math.min(MAX_VIEWPORT, Math.max(1, value));
}

/** Which end of the kit camera's zoom range was reached by the last zoom, if any. */
export type ZoomLimit = "in" | "out" | null;

/** The kit `Camera` with the editor's way of moving it. Every change goes through the kit's functions. */
export class CameraController {
  private cam: Camera;
  private limitReached: ZoomLimit = null;

  constructor(viewportWidth = 300, viewportHeight = 300) {
    const made = createCamera({ viewportWidth, viewportHeight });
    if (isViewError(made)) throw new Error(made.message);
    this.cam = made;
  }

  get camera(): Camera {
    return this.cam;
  }

  /** The limit hit by the last `zoomBy`, or null. */
  get limit(): ZoomLimit {
    return this.limitReached;
  }

  /** Keeps the centre and the zoom; only the viewport changes. */
  setViewport(width: number, height: number): void {
    this.cam = { ...this.cam, viewportWidth: clampViewport(width), viewportHeight: clampViewport(height) };
  }

  /** Shows the whole Work_Area_Size in the viewport, with a margin. */
  fit(size: WorkAreaSize, marginPx: number = FIT_MARGIN_PX): void {
    const room = (viewport: number): number => (viewport > 2 * marginPx + 1 ? viewport - 2 * marginPx : viewport);
    const zoom = Math.min(
      room(this.cam.viewportWidth) / Math.max(1, size.width),
      room(this.cam.viewportHeight) / Math.max(1, size.height),
    );
    this.cam = {
      ...this.cam,
      centerX: size.width / 2,
      centerY: size.height / 2,
      zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)),
    };
    this.limitReached = null;
  }

  /** Moves the view so that `world` is at the middle of the viewport. */
  centerOn(world: Pt): void {
    this.cam = { ...this.cam, centerX: world.x, centerY: world.y };
  }

  /**
   * Makes sure `world` is on screen, at least `marginPx` from every edge. A
   * point already there leaves the camera alone; one outside is moved to the
   * middle of the view. Returns true when the camera changed.
   */
  bringIntoView(world: Pt, marginPx = 40): boolean {
    const at = project(this.cam, world);
    const inside =
      at.x >= marginPx &&
      at.y >= marginPx &&
      at.x <= this.cam.viewportWidth - marginPx &&
      at.y <= this.cam.viewportHeight - marginPx;
    if (inside) return false;
    this.centerOn(world);
    return true;
  }

  /** Zooms around a screen point. Returns true when the camera changed. */
  zoomBy(anchor: Pt, factor: number): boolean {
    const before = this.cam;
    const next = fromKit(zoomCamera(before, anchor, factor), before);
    this.cam = next;
    const hitIn = factor > 1 && next.zoom >= MAX_ZOOM;
    const hitOut = factor < 1 && next.zoom <= MIN_ZOOM;
    this.limitReached = hitIn ? "in" : hitOut ? "out" : null;
    return next.zoom !== before.zoom;
  }

  /** Zooms around the middle of the viewport (the `+` and `-` keys). */
  zoomAtCentre(factor: number): boolean {
    return this.zoomBy({ x: this.cam.viewportWidth / 2, y: this.cam.viewportHeight / 2 }, factor);
  }

  /** Moves what is on screen by a distance in CSS pixels. Returns true when the camera changed. */
  panBy(dx: number, dy: number): boolean {
    const before = this.cam;
    const next = fromKit(panCamera(before, { dx, dy }), before);
    this.cam = next;
    return next.centerX !== before.centerX || next.centerY !== before.centerY;
  }

  /** An arrow key: pans by one tenth of the viewport. `dx` and `dy` are -1, 0 or 1 (the arrow's direction). */
  panByKeys(dx: number, dy: number): boolean {
    return this.panBy(-dx * (this.cam.viewportWidth / 10), -dy * (this.cam.viewportHeight / 10));
  }

  /** One wheel event, zooming around the pointer. */
  wheel(anchor: Pt, deltaY: number, deltaMode: number): boolean {
    return this.zoomBy(anchor, wheelFactor(deltaY, deltaMode));
  }

  /** A key of the zoom group (`+ - 0`). Returns true when the key was a zoom key. */
  zoomKey(input: KeyInput, size: WorkAreaSize): boolean {
    const action = actionFor(input);
    if (action === null || action.type !== "zoom") return false;
    if (action.dir === "fit") this.fit(size);
    else this.zoomAtCentre(action.dir === "in" ? KEY_ZOOM_FACTOR : 1 / KEY_ZOOM_FACTOR);
    return true;
  }

  toWorld(screen: Pt): Pt {
    const result = screenToWorld(this.cam, screen);
    return isViewError(result) ? { x: 0, y: 0 } : result;
  }
}

/** Where `world` is on the screen, in CSS pixels. The camera must be valid. */
export function project(camera: Camera, world: Pt): Pt {
  return worldToScreen(camera, world) as Pt;
}

// --- pointer gestures: drag pan and pinch ------------------------------------------

export interface GestureDown {
  /** The mouse button: 0 primary, 1 middle. */
  button: number;
  /** True while Space is held. */
  spaceHeld: boolean;
  /** True when a primary drag pans (the Select tool on empty canvas, or a view-only canvas). */
  primaryPans: boolean;
}

function midpoint(a: Pt, b: Pt): Pt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function gap(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Drag and Space pan, middle-button pan, and two-finger pinch, on a `CameraController`. */
export class PanZoomGestures {
  private readonly pointers = new Map<number, Pt>();
  private panning: number | null = null;

  constructor(private readonly controller: CameraController) {}

  /** True while two fingers are down. */
  get pinching(): boolean {
    return this.pointers.size === 2;
  }

  /** True while one pointer pans. */
  get isPanning(): boolean {
    return this.panning !== null;
  }

  /** Returns true when the gesture takes this pointer, so the tools must not see it. */
  down(id: number, at: Pt, how: GestureDown): boolean {
    this.pointers.set(id, at);
    if (this.pointers.size === 2) {
      this.panning = null;
      return true;
    }
    if (this.pointers.size > 2) return true;
    const wantsPan = how.button === 1 || (how.button === 0 && (how.spaceHeld || how.primaryPans));
    if (!wantsPan) return false;
    this.panning = id;
    return true;
  }

  /** Returns true when the camera changed. */
  move(id: number, at: Pt): boolean {
    const before = this.pointers.get(id);
    if (before === undefined) return false;
    if (this.pointers.size === 2) {
      const other = [...this.pointers.entries()].find(([key]) => key !== id);
      if (other === undefined) return false;
      const fixed = other[1];
      const oldMid = midpoint(before, fixed);
      const newMid = midpoint(at, fixed);
      const oldGap = gap(before, fixed);
      const newGap = gap(at, fixed);
      this.pointers.set(id, at);
      let changed = this.controller.panBy(newMid.x - oldMid.x, newMid.y - oldMid.y);
      if (oldGap > 0 && newGap > 0) changed = this.controller.zoomBy(newMid, newGap / oldGap) || changed;
      return changed;
    }
    this.pointers.set(id, at);
    if (this.panning !== id) return false;
    return this.controller.panBy(at.x - before.x, at.y - before.y);
  }

  up(id: number): void {
    this.pointers.delete(id);
    // A finger left over from a pinch does not start a pan by itself.
    if (this.panning === id) this.panning = null;
  }

  /** Forgets every pointer (focus lost, canvas hidden). */
  cancel(): void {
    this.pointers.clear();
    this.panning = null;
  }
}

// --- overlay shapes ----------------------------------------------------------------

/** Grid dots closer than this on screen are thinned out by doubling the step. */
export const GRID_MIN_SPACING_PX = 8;

/** In the editor a road is drawn at least this many CSS pixels wide, however far out the view is. */
export const EDITOR_ROAD_MIN_PX = 5;
/** Most Grid dots drawn in one frame. */
export const GRID_MAX_DOTS = 20000;

/** The Grid dots in view, in screen coordinates. The step doubles while dots would crowd or be too many. */
export function gridDotPoints(camera: Camera, size: WorkAreaSize, step: number): Pt[] {
  if (!(step > 0) || !Number.isFinite(step)) return [];
  const corners = [
    { x: 0, y: 0 },
    { x: camera.viewportWidth, y: 0 },
    { x: camera.viewportWidth, y: camera.viewportHeight },
    { x: 0, y: camera.viewportHeight },
  ].map((c) => screenToWorld(camera, c) as Pt);
  const x0 = Math.max(0, Math.min(...corners.map((c) => c.x)));
  const x1 = Math.min(size.width, Math.max(...corners.map((c) => c.x)));
  const y0 = Math.max(0, Math.min(...corners.map((c) => c.y)));
  const y1 = Math.min(size.height, Math.max(...corners.map((c) => c.y)));
  if (x1 < x0 || y1 < y0) return [];
  let s = step;
  const largest = Math.max(size.width, size.height);
  const count = (): number => (Math.floor(x1 / s) - Math.ceil(x0 / s) + 1) * (Math.floor(y1 / s) - Math.ceil(y0 / s) + 1);
  while (s < largest && (s * camera.zoom < GRID_MIN_SPACING_PX || count() > GRID_MAX_DOTS)) s *= 2;
  const points: Pt[] = [];
  for (let i = Math.ceil(x0 / s); i <= Math.floor(x1 / s); i++) {
    for (let j = Math.ceil(y0 / s); j <= Math.floor(y1 / s); j++) {
      points.push(project(camera, { x: i * s, y: j * s }));
      if (points.length >= GRID_MAX_DOTS) return points;
    }
  }
  return points;
}

export type MarkShape = "ring" | "diamond";

export interface ProblemMark {
  /** The number in the Problems list (1 for the first). */
  number: number;
  shape: MarkShape;
  /** Screen position of the middle of the mark. */
  x: number;
  y: number;
  /** Screen position of the item the mark names, where its leader line starts. */
  anchor: Pt;
  problem: Problem;
}

export const MARK_RADIUS_PX = 9;
/** A mark sits this far up and to the right of the item it names. */
export const MARK_OFFSET_PX = 12;

/** A hint is an amber diamond; every other Problem is a red ring. */
export function markShapeOf(problem: Problem): MarkShape {
  return problem.code === "same-name" ? "diamond" : "ring";
}

/**
 * Where each Problem's mark goes: next to the item, shifted right when it
 * would cover another mark. The number is the Problem's place in the list,
 * also for marks that are off screen (those are left out).
 */
export function placeProblemMarks(problems: readonly Problem[], camera: Camera): ProblemMark[] {
  const placed: ProblemMark[] = [];
  const spacing = MARK_RADIUS_PX * 2 + 2;
  problems.forEach((problem, index) => {
    const anchor = project(camera, problem.at);
    let x = anchor.x + MARK_OFFSET_PX;
    const y = anchor.y - MARK_OFFSET_PX;
    for (let guard = 0; guard < problems.length; guard++) {
      const crowded = placed.some((m) => Math.hypot(m.x - x, m.y - y) < spacing - 1);
      if (!crowded) break;
      x += spacing;
    }
    const r = MARK_RADIUS_PX;
    if (x < -r || y < -r || x > camera.viewportWidth + r || y > camera.viewportHeight + r) return;
    placed.push({ number: index + 1, shape: markShapeOf(problem), x, y, anchor, problem });
  });
  return placed;
}

export type SnapMarkerShape = "ring" | "square" | "dot";

/** Node: ring. Road: square. Grid or free: small dot. Shape tells the kind, not colour. */
export function snapMarkerShape(kind: SnapKind): SnapMarkerShape {
  return kind === "node" ? "ring" : kind === "road" ? "square" : "dot";
}

export type SelectionOutline =
  | { kind: "point"; at: Pt; vertex: boolean }
  | { kind: "segment"; a: Pt; b: Pt; width: number }
  | { kind: "polygon"; points: Pt[] };

/** The outline to mark a selected item, in world units, or null when the item is gone. */
export function selectionOutline(doc: Document, ref: ItemRef): SelectionOutline | null {
  switch (ref.type) {
    case "node": {
      const node = doc.nodes.find((n) => n.id === ref.id);
      return node ? { kind: "point", at: { x: node.x, y: node.y }, vertex: false } : null;
    }
    case "place": {
      const place = doc.places.find((p) => p.id === ref.id);
      return place ? { kind: "point", at: { x: place.x, y: place.y }, vertex: false } : null;
    }
    case "road": {
      const road = doc.roads.find((r) => r.id === ref.id);
      const a = road ? doc.nodes.find((n) => n.id === road.fromNodeId) : undefined;
      const b = road ? doc.nodes.find((n) => n.id === road.toNodeId) : undefined;
      return road && a && b ? { kind: "segment", a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, width: road.width } : null;
    }
    case "area": {
      const area = doc.blockedAreas.find((a) => a.id === ref.id);
      if (!area) return null;
      const vertex = ref.vertex !== undefined ? area.polygon[ref.vertex] : undefined;
      if (vertex) return { kind: "point", at: { x: vertex.x, y: vertex.y }, vertex: true };
      return { kind: "polygon", points: area.polygon.map((p) => ({ x: p.x, y: p.y })) };
    }
    case "ground": {
      const ground = (doc.groundAreas ?? []).find((g) => g.id === ref.id);
      if (!ground) return null;
      const vertex = ref.vertex !== undefined ? ground.polygon[ref.vertex] : undefined;
      if (vertex) return { kind: "point", at: { x: vertex.x, y: vertex.y }, vertex: true };
      return { kind: "polygon", points: ground.polygon.map((p) => ({ x: p.x, y: p.y })) };
    }
    case "prop": {
      const prop = doc.props.find((p) => p.id === ref.id);
      if (!prop) return null;
      const r = (prop.rotationDegrees * Math.PI) / 180;
      const cos = Math.cos(r);
      const sin = Math.sin(r);
      const hw = prop.width / 2;
      const hh = prop.height / 2;
      const corners: Pt[] = [
        { x: -hw, y: -hh },
        { x: hw, y: -hh },
        { x: hw, y: hh },
        { x: -hw, y: hh },
      ].map((c) => ({ x: prop.x + c.x * cos - c.y * sin, y: prop.y + c.x * sin + c.y * cos }));
      return { kind: "polygon", points: corners };
    }
  }
}

// --- overlay drawing ---------------------------------------------------------------

/** A CSS font value, built from parts so it is not mistaken for a sentence. */
const MARK_FONT = ["bold", "11px", "sans-serif"].join(" ");

function circlePath(canvas: CanvasInterface, x: number, y: number, radius: number): void {
  canvas.beginPath();
  canvas.arc(x, y, radius, 0, Math.PI * 2);
}

function polylinePath(canvas: CanvasInterface, points: readonly Pt[], close: boolean): void {
  canvas.beginPath();
  points.forEach((p, i) => (i === 0 ? canvas.moveTo(p.x, p.y) : canvas.lineTo(p.x, p.y)));
  if (close) canvas.closePath();
}

export function drawGridDots(canvas: CanvasInterface, points: readonly Pt[]): void {
  if (points.length === 0) return;
  const radius = 1.5;
  canvas.save();
  canvas.setFillColor(palette.gridDot);
  canvas.beginPath();
  for (const p of points) {
    canvas.moveTo(p.x + radius, p.y);
    canvas.arc(p.x, p.y, radius, 0, Math.PI * 2);
  }
  canvas.fill();
  canvas.restore();
}

/**
 * Fills the canvas outside the Work_Area_Size in the editor's grey, so the
 * map stands on it as a sheet on a desk: one path of the viewport with the
 * work area turned the other way round, which leaves a hole there.
 */
export function drawOutsideWork(canvas: CanvasInterface, camera: Camera, size: WorkAreaSize): void {
  const work = [
    { x: 0, y: 0 },
    { x: size.width, y: 0 },
    { x: size.width, y: size.height },
    { x: 0, y: size.height },
  ].map((c) => project(camera, c));
  const view = [
    { x: 0, y: 0 },
    { x: camera.viewportWidth, y: 0 },
    { x: camera.viewportWidth, y: camera.viewportHeight },
    { x: 0, y: camera.viewportHeight },
  ];
  const turn = (ps: readonly { x: number; y: number }[]): number =>
    ps.reduce((sum, p, i) => sum + p.x * ps[(i + 1) % ps.length]!.y - ps[(i + 1) % ps.length]!.x * p.y, 0);
  const hole = Math.sign(turn(work)) === Math.sign(turn(view)) ? [...work].reverse() : work;
  canvas.save();
  canvas.setFillColor(palette.outsideMap);
  canvas.beginPath();
  canvas.moveTo(view[0]!.x, view[0]!.y);
  for (const p of view.slice(1)) canvas.lineTo(p.x, p.y);
  canvas.closePath();
  canvas.moveTo(hole[0]!.x, hole[0]!.y);
  for (const p of hole.slice(1)) canvas.lineTo(p.x, p.y);
  canvas.closePath();
  canvas.fill();
  canvas.restore();
}

export function drawWorkBorder(canvas: CanvasInterface, camera: Camera, size: WorkAreaSize): void {
  const corners = [
    { x: 0, y: 0 },
    { x: size.width, y: 0 },
    { x: size.width, y: size.height },
    { x: 0, y: size.height },
  ].map((c) => project(camera, c));
  canvas.save();
  canvas.setStrokeColor(palette.workBorder);
  canvas.setLineWidth(2);
  canvas.setLineDash([]);
  polylinePath(canvas, corners, true);
  canvas.stroke();
  canvas.restore();
}

/** Node handles are small squares, so they show without colour as well. */
export const HANDLE_HALF_PX = 3.5;

/** The frame round the handle of a raised point: half its side and its line width, in CSS pixels. */
export const RAISED_FRAME_HALF_PX = 7;
export const RAISED_FRAME_WIDTH_PX = 1.5;

export function drawNodeHandles(canvas: CanvasInterface, camera: Camera, doc: Document): void {
  if (doc.nodes.length === 0) return;
  canvas.save();
  canvas.setFillColor(palette.nodeHandle);
  canvas.beginPath();
  for (const node of doc.nodes) {
    const p = project(camera, node);
    if (p.x < -HANDLE_HALF_PX || p.y < -HANDLE_HALF_PX) continue;
    if (p.x > camera.viewportWidth + HANDLE_HALF_PX || p.y > camera.viewportHeight + HANDLE_HALF_PX) continue;
    canvas.moveTo(p.x - HANDLE_HALF_PX, p.y - HANDLE_HALF_PX);
    canvas.lineTo(p.x + HANDLE_HALF_PX, p.y - HANDLE_HALF_PX);
    canvas.lineTo(p.x + HANDLE_HALF_PX, p.y + HANDLE_HALF_PX);
    canvas.lineTo(p.x - HANDLE_HALF_PX, p.y + HANDLE_HALF_PX);
    canvas.closePath();
  }
  canvas.fill();
  // A point above the ground has a frame round its square: the flat view
  // shows no height, so this is the only sign of a raised road here.
  const raised = doc.nodes.filter((n) => typeof n.elevation === "number" && n.elevation > 0);
  if (raised.length > 0) {
    canvas.setStrokeColor(palette.nodeHandle);
    canvas.setLineWidth(RAISED_FRAME_WIDTH_PX);
    canvas.setLineDash([]);
    canvas.beginPath();
    for (const node of raised) {
      const p = project(camera, node);
      const h = RAISED_FRAME_HALF_PX;
      if (p.x < -h || p.y < -h || p.x > camera.viewportWidth + h || p.y > camera.viewportHeight + h) continue;
      canvas.moveTo(p.x - h, p.y - h);
      canvas.lineTo(p.x + h, p.y - h);
      canvas.lineTo(p.x + h, p.y + h);
      canvas.lineTo(p.x - h, p.y + h);
      canvas.closePath();
    }
    canvas.stroke();
  }
  canvas.restore();
}

/** Corner handles of the selected blocked area or ground shape: small squares, so they show without colour as well. */
export function drawAreaHandles(canvas: CanvasInterface, camera: Camera, doc: Document, selection: ItemRef | null): void {
  if (selection === null || (selection.type !== "area" && selection.type !== "ground")) return;
  const area =
    selection.type === "area"
      ? doc.blockedAreas.find((a) => a.id === selection.id)
      : (doc.groundAreas ?? []).find((g) => g.id === selection.id);
  if (!area) return;
  canvas.save();
  canvas.setFillColor(palette.blue);
  canvas.beginPath();
  for (const corner of area.polygon) {
    const p = project(camera, corner);
    canvas.moveTo(p.x - HANDLE_HALF_PX, p.y - HANDLE_HALF_PX);
    canvas.lineTo(p.x + HANDLE_HALF_PX, p.y - HANDLE_HALF_PX);
    canvas.lineTo(p.x + HANDLE_HALF_PX, p.y + HANDLE_HALF_PX);
    canvas.lineTo(p.x - HANDLE_HALF_PX, p.y + HANDLE_HALF_PX);
    canvas.closePath();
  }
  canvas.fill();
  canvas.restore();
}

/** Space between a selected road's edge and the selection line, in CSS pixels. */
export const SELECTION_GAP_PX = 3;

/** The four corners of a band around a road, `SELECTION_GAP_PX` outside its drawn width. */
export function selectionBand(a: Pt, b: Pt, drawnWidth: number): Pt[] {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = length > 0 ? (b.x - a.x) / length : 1;
  const uy = length > 0 ? (b.y - a.y) / length : 0;
  const half = Math.max(2, drawnWidth / 2) + SELECTION_GAP_PX;
  const nx = -uy * half;
  const ny = ux * half;
  const ex = ux * SELECTION_GAP_PX;
  const ey = uy * SELECTION_GAP_PX;
  return [
    { x: a.x - ex + nx, y: a.y - ey + ny },
    { x: b.x + ex + nx, y: b.y + ey + ny },
    { x: b.x + ex - nx, y: b.y + ey - ny },
    { x: a.x - ex - nx, y: a.y - ey - ny },
  ];
}

export function drawSelection(canvas: CanvasInterface, camera: Camera, outline: SelectionOutline): void {
  canvas.save();
  canvas.setStrokeColor(palette.blue);
  canvas.setLineWidth(3);
  canvas.setLineJoin("round");
  if (outline.kind === "point") {
    const p = project(camera, outline.at);
    if (outline.vertex) {
      polylinePath(
        canvas,
        [
          { x: p.x - 6, y: p.y - 6 },
          { x: p.x + 6, y: p.y - 6 },
          { x: p.x + 6, y: p.y + 6 },
          { x: p.x - 6, y: p.y + 6 },
        ],
        true,
      );
    } else {
      circlePath(canvas, p.x, p.y, 11);
    }
    canvas.stroke();
  } else if (outline.kind === "segment") {
    // Only the edge is drawn, outside the road, so the road's own colour
    // (the red of a blocked road) stays visible inside it.
    polylinePath(canvas, selectionBand(project(camera, outline.a), project(camera, outline.b), outline.width * camera.zoom), true);
    canvas.stroke();
  } else {
    canvas.setLineDash([6, 4]);
    polylinePath(
      canvas,
      outline.points.map((p) => project(camera, p)),
      true,
    );
    canvas.stroke();
  }
  canvas.restore();
}

/** Snap marker sizes in CSS pixels: a ring on a point (also a road end), a square on a road, a dot elsewhere. */
export const SNAP_RING_RADIUS_PX = 15;
export const SNAP_SQUARE_HALF_PX = 9;
export const SNAP_DOT_RADIUS_PX = 5;

export function drawSnapMarker(canvas: CanvasInterface, camera: Camera, snap: SnapResult): void {
  const p = project(camera, snap.point);
  const shape = snapMarkerShape(snap.kind);
  canvas.save();
  canvas.setStrokeColor(palette.snapMarker);
  canvas.setFillColor(palette.snapMarker);
  canvas.setLineWidth(3);
  if (shape === "ring") {
    circlePath(canvas, p.x, p.y, SNAP_RING_RADIUS_PX);
    canvas.stroke();
  } else if (shape === "square") {
    const h = SNAP_SQUARE_HALF_PX;
    polylinePath(
      canvas,
      [
        { x: p.x - h, y: p.y - h },
        { x: p.x + h, y: p.y - h },
        { x: p.x + h, y: p.y + h },
        { x: p.x - h, y: p.y + h },
      ],
      true,
    );
    canvas.stroke();
  } else {
    circlePath(canvas, p.x, p.y, SNAP_DOT_RADIUS_PX);
    canvas.fill();
  }
  canvas.restore();
}

export function drawKeyboardCursor(canvas: CanvasInterface, camera: Camera, at: Pt): void {
  const p = project(camera, at);
  canvas.save();
  canvas.setStrokeColor(palette.blue);
  canvas.setLineWidth(2);
  canvas.setLineDash([3, 3]);
  polylinePath(canvas, [{ x: p.x - 10, y: p.y }, { x: p.x + 10, y: p.y }], false);
  canvas.stroke();
  polylinePath(canvas, [{ x: p.x, y: p.y - 10 }, { x: p.x, y: p.y + 10 }], false);
  canvas.stroke();
  canvas.restore();
}

/** The road being drawn: the points so far, and a line on to the pointer. */
export function drawInProgress(
  canvas: CanvasInterface,
  camera: Camera,
  points: readonly SnapResult[],
  pointer: SnapResult | null,
): void {
  if (points.length === 0) return;
  const screen = points.map((s) => project(camera, s.point));
  const line = pointer ? [...screen, project(camera, pointer.point)] : screen;
  canvas.save();
  canvas.setStrokeColor(palette.drawing);
  canvas.setFillColor(palette.drawing);
  canvas.setLineWidth(3);
  canvas.setLineJoin("round");
  canvas.setLineCap("round");
  canvas.setLineDash([8, 6]);
  polylinePath(canvas, line, false);
  canvas.stroke();
  canvas.setLineDash([]);
  for (const p of screen) {
    circlePath(canvas, p.x, p.y, 4);
    canvas.fill();
  }
  canvas.restore();
}

/** A thin line from each item to its mark, so a mark in a crowded place still shows which item it names. Drawn before the marks. */
export function drawProblemLeaders(canvas: CanvasInterface, marks: readonly ProblemMark[]): void {
  if (marks.length === 0) return;
  canvas.save();
  canvas.setLineWidth(2);
  canvas.setLineDash([]);
  for (const mark of marks) {
    canvas.setStrokeColor(mark.shape === "ring" ? palette.red : palette.amber);
    polylinePath(canvas, [mark.anchor, { x: mark.x, y: mark.y }], false);
    canvas.stroke();
    circlePath(canvas, mark.anchor.x, mark.anchor.y, LEADER_END_RADIUS_PX);
    canvas.stroke();
  }
  canvas.restore();
}

/** The small ring at the item's end of a leader line. */
export const LEADER_END_RADIUS_PX = 6;

export function drawProblemMarks(canvas: CanvasInterface, marks: readonly ProblemMark[]): void {
  for (const mark of marks) {
    const r = MARK_RADIUS_PX;
    canvas.save();
    canvas.setLineWidth(3);
    canvas.setLineDash([]);
    if (mark.shape === "ring") {
      canvas.setFillColor(palette.onRed);
      canvas.setStrokeColor(palette.red);
      circlePath(canvas, mark.x, mark.y, r);
      canvas.fill();
      canvas.stroke();
      canvas.setFillColor(palette.red);
    } else {
      canvas.setFillColor(palette.amber);
      canvas.setStrokeColor(palette.onAmber);
      polylinePath(
        canvas,
        [
          { x: mark.x, y: mark.y - r - 3 },
          { x: mark.x + r + 3, y: mark.y },
          { x: mark.x, y: mark.y + r + 3 },
          { x: mark.x - r - 3, y: mark.y },
        ],
        true,
      );
      canvas.fill();
      canvas.stroke();
      canvas.setFillColor(palette.onAmber);
    }
    canvas.drawText(String(mark.number), mark.x, mark.y, MARK_FONT, "center");
    canvas.restore();
  }
}

// --- the view ----------------------------------------------------------------------

/** A drawing surface the view can resize: the kit's `CanvasAdapter` is one. */
export interface Surface extends CanvasInterface {
  resize(cssWidth: number, cssHeight: number, pixelRatio: number): ResizeResult | ViewError;
}

/** The part of the Engine the view uses, as the scratch copy of the map. */
export type SceneEngine = Pick<Engine, "loadMap" | "getMap">;

/** What the overlays show. Everything but `doc` is optional. */
export interface EditorScene {
  doc: Document;
  selection: ItemRef | null;
  /** The road or area being drawn. */
  drawing: readonly SnapResult[];
  /** What the pointer would snap to. */
  pointer: SnapResult | null;
  /** The keyboard cursor, or null when it is not shown. */
  cursor: Pt | null;
  problems: readonly Problem[];
  /** Grid step in world units, or null when the Grid is off. */
  gridStep: number | null;
  /** Loaded pictures for the background and picture props. */
  images?: ImageLookup;
}

export type NoteKind = "zoom" | "draw";

export interface EditorViewOptions {
  surface: Surface;
  engine: SceneEngine;
  /** Called when something changed that needs a new frame. */
  onDirty: () => void;
  /** The view's own note for the status line. Null clears it. */
  onNote: (text: string | null) => void;
  /** Device pixel ratio, read at each resize. */
  pixelRatio?: () => number;
}

export type LoadOutcome = { ok: true } | { ok: false; errors: string[] };

export function emptyScene(doc: Document): EditorScene {
  return { doc, selection: null, drawing: [], pointer: null, cursor: null, problems: [], gridStep: null };
}

/** Every item of the map, so the kit draws all of it. */
function everything(map: EngineMap): {
  roadIds: Set<string>;
  blockedAreaIds: Set<string>;
  propIds: Set<string>;
  placeIds: Set<string>;
  roadsTested: number;
} {
  return {
    roadIds: new Set(map.roads.map((r) => r.id)),
    blockedAreaIds: new Set(map.blockedAreas.map((a) => a.id)),
    propIds: new Set(map.props.map((p) => p.id)),
    placeIds: new Set(map.places.map((p) => p.id)),
    roadsTested: 0,
  };
}

/**
 * Draws the editor. A size of zero (hidden panel, tab not shown) is waited
 * out: nothing is drawn, nothing is resized, no note is shown. When a size
 * returns the view draws again and clears a note it wrote itself.
 */
export class EditorView {
  readonly camera = new CameraController();
  private scene: EditorScene;
  private map: EngineMap | undefined;
  /** The map as drawn at one zoom: its roads at least `EDITOR_ROAD_MIN_PX` wide. */
  private drawn: { from: EngineMap; zoom: number; map: EngineMap } | undefined;
  private style: ResolvedStyle | undefined;
  private visible: ReturnType<typeof everything> | undefined;
  private width = 0;
  private height = 0;
  private fitted = false;
  private note: { kind: NoteKind; text: string } | null = null;
  private lastNoticeCount = 0;

  constructor(private readonly options: EditorViewOptions, doc: Document) {
    this.scene = emptyScene(doc);
  }

  /** True while the view has a size to draw in. */
  get hasSize(): boolean {
    return this.width >= 1 && this.height >= 1;
  }

  /** True when the view already works with this size. */
  isSize(cssWidth: number, cssHeight: number): boolean {
    return this.width === cssWidth && this.height === cssHeight;
  }

  /** The note the view is showing, or null. */
  get currentNote(): string | null {
    return this.note === null ? null : this.note.text;
  }

  /** How many notices the kit returned from the last frame (the kit leaves out what it cannot draw). */
  get noticeCount(): number {
    return this.lastNoticeCount;
  }

  getScene(): EditorScene {
    return this.scene;
  }

  /** Replaces the parts of the scene that are given. */
  setScene(change: Partial<EditorScene>): void {
    this.scene = { ...this.scene, ...change };
    this.invalidate();
  }

  /** Loads the Document into the scratch Engine. On errors the last good map stays drawn. */
  loadDocument(doc: Document): LoadOutcome {
    const loaded = this.options.engine.loadMap(documentToText(doc));
    if ("errors" in loaded) return { ok: false, errors: loaded.errors.map((e) => e.message) };
    const map = this.options.engine.getMap();
    if (map === undefined) return { ok: false, errors: [] };
    this.map = map;
    this.visible = everything(map);
    this.style = resolveStyle(map.style).resolved;
    this.invalidate();
    return { ok: true };
  }

  /** Fits the Work_Area_Size in the view at the next chance. */
  fit(): void {
    if (this.hasSize) {
      this.camera.fit(this.scene.doc.size);
      this.fitted = true;
      this.syncZoomNote();
      this.invalidate();
    } else {
      this.fitted = false;
    }
  }

  /** Reports the size of the container in CSS pixels. A size below one pixel is waited out. */
  resize(cssWidth: number, cssHeight: number): void {
    if (!(cssWidth >= 1) || !(cssHeight >= 1)) {
      this.width = 0;
      this.height = 0;
      return;
    }
    const ratio = this.options.pixelRatio ? this.options.pixelRatio() : 1;
    const result = this.options.surface.resize(cssWidth, cssHeight, ratio);
    if (isViewError(result)) {
      this.width = 0;
      this.height = 0;
      this.setNote("draw", statusViewProblem(result.message));
      return;
    }
    this.width = cssWidth;
    this.height = cssHeight;
    this.clearNote("draw");
    this.camera.setViewport(cssWidth, cssHeight);
    if (!this.fitted) {
      this.camera.fit(this.scene.doc.size);
      this.fitted = true;
    }
    this.options.onDirty();
  }

  /** Zoom and pan changed through the camera: ask for a frame and report a zoom limit. */
  cameraChanged(): void {
    this.syncZoomNote();
    this.invalidate();
  }

  /** Asks for a frame, but not while there is no size: the size's return asks for one. */
  private invalidate(): void {
    if (this.hasSize) this.options.onDirty();
  }

  private syncZoomNote(): void {
    const limit = this.camera.limit;
    if (limit === null) this.clearNote("zoom");
    else this.setNote("zoom", limit === "in" ? status.zoomLimitIn : status.zoomLimitOut);
  }

  private setNote(kind: NoteKind, text: string): void {
    if (this.note !== null && this.note.kind === kind && this.note.text === text) return;
    this.note = { kind, text };
    this.options.onNote(text);
  }

  private clearNote(kind: NoteKind): void {
    if (this.note === null || this.note.kind !== kind) return;
    this.note = null;
    this.options.onNote(null);
  }

  /** Draws one frame. Returns false when nothing was drawn (no size, or a camera the kit refuses). */
  draw(): boolean {
    if (!this.hasSize) return false;
    const camera = this.camera.camera;
    const bad = validateCamera(camera);
    if (bad !== undefined) {
      this.setNote("draw", statusViewProblem(bad.message));
      return false;
    }
    this.clearNote("draw");
    const canvas = this.options.surface;
    const { doc, problems } = this.scene;
    const groundColor = this.style?.groundColor ?? palette.canvasGround;
    this.lastNoticeCount = 0;

    if (this.map !== undefined && this.style !== undefined && this.visible !== undefined) {
      const input = {
        map: this.mapAtZoom(this.map, camera.zoom),
        style: this.style,
        camera,
        visible: this.visible,
        position: { x: 0, y: 0, headingDegrees: 0 },
        ...(this.scene.images !== undefined ? { images: this.scene.images } : {}),
      };
      this.lastNoticeCount += drawBelowGroup(canvas, input).length;
      this.drawGroundOverlays(canvas, camera);
      this.lastNoticeCount += drawAboveGroup(canvas, input).length;
    } else {
      canvas.save();
      canvas.setFillColor(groundColor);
      polylinePath(
        canvas,
        [
          { x: 0, y: 0 },
          { x: camera.viewportWidth, y: 0 },
          { x: camera.viewportWidth, y: camera.viewportHeight },
          { x: 0, y: camera.viewportHeight },
        ],
        true,
      );
      canvas.fill();
      canvas.restore();
      this.drawGroundOverlays(canvas, camera);
    }

    drawNodeHandles(canvas, camera, doc);
    drawAreaHandles(canvas, camera, doc, this.scene.selection);
    if (this.scene.selection !== null) {
      const outline = selectionOutline(doc, this.scene.selection);
      if (outline !== null) drawSelection(canvas, camera, outline);
    }
    const marks = placeProblemMarks(problems, camera);
    drawProblemLeaders(canvas, marks);
    drawProblemMarks(canvas, marks);
    drawInProgress(canvas, camera, this.scene.drawing, this.scene.pointer);
    if (this.scene.pointer !== null) drawSnapMarker(canvas, camera, this.scene.pointer);
    if (this.scene.cursor !== null) drawKeyboardCursor(canvas, camera, this.scene.cursor);
    return true;
  }

  /**
   * The map with every road at least `EDITOR_ROAD_MIN_PX` wide on the screen
   * at this zoom. Only the drawing uses it: the Document, the saved file and
   * the hit tests keep the real widths. The same map when no road is thinner.
   */
  private mapAtZoom(map: EngineMap, zoom: number): EngineMap {
    const known = this.drawn;
    if (known !== undefined && known.from === map && known.zoom === zoom) return known.map;
    const least = EDITOR_ROAD_MIN_PX / zoom;
    const widened = map.roads.some((r) => Number.isFinite(r.width) && r.width > 0 && r.width < least)
      ? { ...map, roads: map.roads.map((r) => (Number.isFinite(r.width) && r.width > 0 && r.width < least ? { ...r, width: least } : r)) }
      : map;
    this.drawn = { from: map, zoom, map: widened };
    return widened;
  }

  private drawGroundOverlays(canvas: CanvasInterface, camera: Camera): void {
    const { doc, gridStep } = this.scene;
    drawOutsideWork(canvas, camera, doc.size);
    if (gridStep !== null) drawGridDots(canvas, gridDotPoints(camera, doc.size, gridStep));
    drawWorkBorder(canvas, camera, doc.size);
  }
}

// --- DOM layer -----------------------------------------------------------------------

/** The parts of a canvas element that `mountEditorView` uses. */
export interface EditorCanvasElement extends CanvasLike {
  clientWidth: number;
  clientHeight: number;
  tabIndex: number;
  getBoundingClientRect(): { left: number; top: number };
  setPointerCapture(id: number): void;
  releasePointerCapture(id: number): void;
  addEventListener(type: string, listener: (event: never) => void, options?: { passive: boolean }): void;
  removeEventListener(type: string, listener: (event: never) => void): void;
}

export interface MountOptions {
  frames: FrameScheduler;
  onNote: (text: string | null) => void;
  document: Document;
  pixelRatio?: () => number;
  /** Makes the offscreen canvases the kit may ask for. */
  createOffscreen?: (width: number, height: number) => CanvasLike | null;
  /** Watches the canvas for size changes. The default uses `ResizeObserver`. */
  observeSize?: (target: EditorCanvasElement, onSize: () => void) => () => void;
}

export interface MountedEditor {
  view: EditorView;
  gestures: PanZoomGestures;
  /** When true, a primary-button drag pans (view-only canvas, or the Select tool on empty ground). */
  setPrimaryDragPans(value: boolean): void;
  /** Reads the container size again and draws. */
  syncSize(): void;
  /** Reads the container size again only when it is not the size the view works with. */
  ensureSize(): void;
  destroy(): void;
}

interface PointerLike {
  pointerId: number;
  button: number;
  clientX: number;
  clientY: number;
  preventDefault(): void;
}
interface WheelLike {
  clientX: number;
  clientY: number;
  deltaY: number;
  deltaMode: number;
  preventDefault(): void;
}
interface KeyLike extends KeyInput {
  preventDefault(): void;
}

/** Mounts the editor on a canvas. Returns the error of the kit in words when the canvas has no 2D context. */
export function mountEditorView(canvas: EditorCanvasElement, options: MountOptions): MountedEditor | ViewError {
  const adapter = CanvasAdapter.mount(
    canvas,
    options.createOffscreen ? { createOffscreen: options.createOffscreen } : undefined,
  );
  if (isViewError(adapter)) return adapter;

  const loop: { current: RedrawLoop | undefined } = { current: undefined };
  const view = new EditorView(
    {
      surface: adapter,
      engine: new Engine(),
      onDirty: () => loop.current?.markDirty(),
      onNote: options.onNote,
      ...(options.pixelRatio ? { pixelRatio: options.pixelRatio } : {}),
    },
    options.document,
  );
  loop.current = new RedrawLoop(options.frames, () => {
    view.draw();
  });
  const gestures = new PanZoomGestures(view.camera);
  let primaryPans = false;
  let spaceHeld = false;

  const local = (event: { clientX: number; clientY: number }): Pt => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const syncSize = (): void => {
    view.resize(canvas.clientWidth, canvas.clientHeight);
    if (!view.hasSize) gestures.cancel();
  };

  // The size watcher reports a frame late. A press straight after the canvas
  // changed size (a tool with a row of choices was picked or left) must not
  // be read with the old size, or it lands some pixels off.
  const ensureSize = (): void => {
    if (canvas.clientWidth >= 1 && canvas.clientHeight >= 1 && !view.isSize(canvas.clientWidth, canvas.clientHeight)) syncSize();
  };

  const onPointerDown = (event: PointerLike): void => {
    ensureSize();
    const took = gestures.down(event.pointerId, local(event), { button: event.button, spaceHeld, primaryPans });
    if (!took) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerLike): void => {
    if (gestures.move(event.pointerId, local(event))) view.cameraChanged();
  };
  const onPointerEnd = (event: PointerLike): void => {
    gestures.up(event.pointerId);
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
      // The pointer was not captured; nothing to release.
    }
  };
  const onWheel = (event: WheelLike): void => {
    event.preventDefault();
    if (view.camera.wheel(local(event), event.deltaY, event.deltaMode)) view.cameraChanged();
    else if (view.camera.limit !== null) view.cameraChanged();
  };
  const onKeyDown = (event: KeyLike): void => {
    if (event.key === " ") {
      spaceHeld = true;
      event.preventDefault();
      return;
    }
    if (view.camera.zoomKey(event, view.getScene().doc.size)) {
      event.preventDefault();
      view.cameraChanged();
    }
  };
  const onKeyUp = (event: KeyLike): void => {
    if (event.key === " ") spaceHeld = false;
  };
  const onBlur = (): void => {
    spaceHeld = false;
    gestures.cancel();
  };

  const listeners: Array<[string, (event: never) => void, { passive: boolean }?]> = [
    ["pointerdown", onPointerDown],
    ["pointermove", onPointerMove],
    ["pointerup", onPointerEnd],
    ["pointercancel", onPointerEnd],
    ["wheel", onWheel, { passive: false }],
    ["keydown", onKeyDown],
    ["keyup", onKeyUp],
    ["blur", onBlur],
  ];
  for (const [type, fn, opts] of listeners) canvas.addEventListener(type, fn, opts);

  const observe =
    options.observeSize ??
    ((target: EditorCanvasElement, onSize: () => void): (() => void) => {
      const observer = new ResizeObserver(onSize);
      observer.observe(target as unknown as Element);
      return () => observer.disconnect();
    });
  const stopObserving = observe(canvas, syncSize);

  view.loadDocument(options.document);
  syncSize();

  return {
    view,
    gestures,
    setPrimaryDragPans(value: boolean): void {
      primaryPans = value;
    },
    syncSize,
    ensureSize,
    destroy(): void {
      stopObserving();
      for (const [type, fn] of listeners) canvas.removeEventListener(type, fn);
      loop.current?.dispose();
    },
  };
}

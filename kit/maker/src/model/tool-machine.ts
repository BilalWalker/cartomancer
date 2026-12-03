// Tool state machine for the Select, Road and Place Tools.
//
// `step(state, event) -> { state, commands, hints }` is pure: no clock, no
// DOM, no storage. Events carry world points already converted by the view.
// The state holds the Document the machine works on; a command of type
// `commit` is one History step, `working` is a drag preview that is not in
// the History. After an undo or redo the caller gives the machine the
// Document back with `withDocument`.

import type { BlockedAreaKind, RoadKind } from "@kit/index.js";
import { actionFor, WIRED_TOOLS } from "../keys.js";
import type { KeyAction, KeyInput, ToolId } from "../keys.js";
import { curvedSnaps } from "./curve-road.js";
import {
  addGround,
  groundAt,
  insertGroundVertex,
  isGroundColour,
  moveGround,
  moveGroundVertex,
  moveGroundWith,
  removeGroundVertex,
} from "./ground.js";
import {
  addArea,
  DEFAULT_AREA_KIND,
  insertAreaVertex,
  isAreaKind,
  moveArea,
  moveAreaVertex,
  MIN_AREA_POINTS,
  removeAreaVertex,
} from "./areas.js";
import type { AreaErrorCode } from "./areas.js";
import { deleteItem, moveNode } from "./edit.js";
import { addBlock, DEFAULT_BLOCK_KIND, deleteBlock, isBlockKind, isBlockProp, moveBlock } from "./props.js";
import type { BlockKind, PropErrorCode } from "./props.js";
import { distance, EPS, projectToSegment } from "./geometry.js";
import { addDesignedBuilding, checkDesign } from "./designs.js";
import type { BuildingDesign } from "./designs.js";
import { addStyledBuilding, isFillStyle } from "./fill-buildings.js";
import type { FillStyle } from "./fill-buildings.js";
import { addLandmark, isLandmarkKind } from "./landmarks.js";
import type { LandmarkKind } from "./landmarks.js";
import { addBridgePath } from "./bridge-road.js";
import { addRoadPath } from "./junction.js";
import { addPlace, movePlace } from "./places.js";
import type { PlaceErrorCode } from "./places.js";
import { clampToSize, snapPoint } from "./snap.js";
import type { Document, ItemRef, Pt, SnapResult } from "./types.js";

/** Grid_Step used for the arrow keys when the Grid is off. */
export const DEFAULT_KEY_STEP = 10;

export interface ToolOptions {
  /** Snap and hit radius in world units (the view converts 12 px). */
  radiusWorld: number;
  /** Grid step in world units, or null when the Grid is off. */
  gridStep: number | null;
}

export interface DragState {
  item: ItemRef;
  start: Pt;
  /** The Document when the pointer went down; Escape restores it. */
  startDoc: Document;
  moved: boolean;
}

export interface ToolState {
  doc: Document;
  options: ToolOptions;
  tool: ToolId;
  selection: ItemRef | null;
  /** The road being drawn. */
  drawing: SnapResult[];
  /** What the pointer would snap to, for the marker. */
  pointer: SnapResult | null;
  drag: DragState | null;
  /** The keyboard cursor, in world units. */
  cursor: Pt;
  roadKind: RoadKind;
  /** null: the default width of the kind. */
  roadWidth: number | null;
  /** True: the next road drawn through three or more points is a smooth curve. */
  roadCurved: boolean;
  /** The Road tool draws a bridge: the new road passes over the roads it crosses instead of joining them. */
  roadBridge: boolean;
  /** The kind the next blocked area gets. */
  areaKind: BlockedAreaKind;
  /** A colour: the Blocked area tool draws a ground shape of it instead of a blocked area. null: a blocked area. */
  areaGround: string | null;
  /** The kind the next block gets. */
  blockKind: BlockKind;
  /** A ground shape that is moved takes along what lies on it. */
  groundCarries: boolean;
  /** The landmark the Block tool drops instead of one block, or null for a block. */
  blockLandmark: LandmarkKind | null;
  /** The style of the building the Building tool puts down: the one chosen in the Buildings list. */
  buildingStyle: FillStyle;
  /** A design the Building tool puts down instead of a building of `buildingStyle`; null: the style. */
  buildingDesign: BuildingDesign | null;
}

export type ToolEvent =
  | { type: "pointerDown" | "pointerMove" | "pointerUp" | "doubleClick"; point: Pt }
  | ({ type: "key" } & KeyInput)
  | { type: "choose"; choice: Choice }
  /** The page's answer to `askPlace`: the name and category the user gave. */
  | { type: "addPlace"; at: Pt; name: string; category: string };

export type Choice =
  | { tool: ToolId }
  | { roadKind: RoadKind }
  | { roadWidth: number | null }
  | { roadCurved: boolean }
  | { roadBridge: boolean }
  | { areaGround: string | null }
  | { areaKind: BlockedAreaKind }
  | { blockKind: BlockKind }
  | { blockLandmark: LandmarkKind | null }
  | { groundCarries: boolean }
  | { buildingStyle: FillStyle }
  | { buildingDesign: BuildingDesign | null }
  | { gridStep: number | null }
  | { radiusWorld: number };

export type CommitLabel = "road" | "move" | "delete" | "place" | "area" | "block" | "corner-added" | "corner-removed" | "landmark";

export type ToolCommand =
  | { type: "commit"; doc: Document; label: CommitLabel }
  /** The Place Tool was used at `at`: the page asks for a name and a category. */
  | { type: "askPlace"; at: Pt }
  | { type: "working"; doc: Document }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "zoom"; dir: "in" | "out" | "fit" }
  | { type: "pan"; dx: number; dy: number }
  | { type: "help" };

export type HintCode =
  | "doubled-point"
  | "overlap"
  | "outside-area"
  | "road-needs-two-points"
  | "bad-number"
  | PlaceErrorCode
  | AreaErrorCode
  | PropErrorCode
  /** The last three corners of a shape: none of them can be taken away. */
  | "shape-keeps-three-corners"
  /** A Prop that is not a block was chosen for a change or a delete; it is kept as it is. */
  | "prop-kept";

export interface Hint {
  code: HintCode;
  at?: Pt;
}

export interface StepResult {
  state: ToolState;
  commands: ToolCommand[];
  hints: Hint[];
}

export function createToolState(doc: Document, options?: Partial<ToolOptions>): ToolState {
  return {
    doc,
    options: { radiusWorld: options?.radiusWorld ?? 12, gridStep: options?.gridStep ?? null },
    tool: "select",
    selection: null,
    drawing: [],
    pointer: null,
    drag: null,
    cursor: { x: doc.size.width / 2, y: doc.size.height / 2 },
    roadKind: "side",
    roadWidth: null,
    roadCurved: false,
    roadBridge: false,
    areaKind: DEFAULT_AREA_KIND,
    areaGround: null,
    blockKind: DEFAULT_BLOCK_KIND,
    blockLandmark: null,
    groundCarries: false,
    buildingStyle: "plain",
    buildingDesign: null,
  };
}

/** The same machine on a new Document (after undo, redo, new or open). */
export function withDocument(state: ToolState, doc: Document): ToolState {
  const selection = state.selection && itemExists(doc, state.selection) ? state.selection : null;
  return { ...state, doc, selection, drawing: [], drag: null, pointer: null };
}

export function itemExists(doc: Document, ref: ItemRef): boolean {
  return itemsOf(doc).some((r) => r.type === ref.type && r.id === ref.id);
}

/** Every item in the order Tab visits them. */
export function itemsOf(doc: Document): ItemRef[] {
  return [
    ...doc.nodes.map((x): ItemRef => ({ type: "node", id: x.id })),
    ...doc.places.map((x): ItemRef => ({ type: "place", id: x.id })),
    ...doc.props.map((x): ItemRef => ({ type: "prop", id: x.id })),
    ...(doc.groundAreas ?? []).map((x): ItemRef => ({ type: "ground", id: x.id })),
    ...doc.roads.map((x): ItemRef => ({ type: "road", id: x.id })),
    ...doc.blockedAreas.map((x): ItemRef => ({ type: "area", id: x.id })),
  ];
}

function inArea(doc: Document, p: Pt): boolean {
  return p.x >= 0 && p.x <= doc.size.width && p.y >= 0 && p.y <= doc.size.height;
}

function samePoint(a: Pt, b: Pt): boolean {
  return a.x === b.x && a.y === b.y;
}

function snapAt(state: ToolState, p: Pt): SnapResult {
  return snapPoint(state.doc, p, { ...state.options, size: state.doc.size });
}

/** Where a Place goes: on the Grid when it is on, else where the pointer is. It does not snap to Nodes or Roads. */
function placeSnapAt(state: ToolState, p: Pt): SnapResult {
  return snapPoint({ ...state.doc, nodes: [], roads: [] }, p, { ...state.options, size: state.doc.size });
}

function askPlaceAt(state: ToolState, snap: SnapResult): StepResult {
  return {
    state: { ...state, cursor: snap.point, pointer: snap },
    commands: [{ type: "askPlace", at: snap.point }],
    hints: [],
  };
}

function isBlockSelection(doc: Document, ref: ItemRef): boolean {
  const prop = doc.props.find((x) => x.id === ref.id);
  return prop !== undefined && isBlockProp(prop);
}

/** The Block Tool drops a block of the chosen kind where the pointer or cursor is; the tool stays on. */
function addBlockAt(state: ToolState, snap: SnapResult): StepResult {
  const next = { ...state, cursor: snap.point, pointer: snap };
  if (state.blockLandmark !== null) {
    const made = addLandmark(state.doc, state.blockLandmark, snap.point);
    if ("error" in made) return none(next, [{ code: made.error }]);
    // The landmark is many parts: none is selected, so the next click drops another.
    return {
      state: { ...next, doc: made.doc, selection: null },
      commands: [{ type: "commit", doc: made.doc, label: "landmark" }],
      hints: [],
    };
  }
  const result = addBlock(state.doc, state.blockKind, snap.point);
  if ("error" in result) return none(next, [{ code: result.error }]);
  const prop = result.prop;
  if (!prop) return none(next);
  return {
    state: { ...next, doc: result.doc, selection: { type: "prop", id: prop.id } },
    commands: [{ type: "commit", doc: result.doc, label: "block" }],
    hints: [],
  };
}

function addBuildingAt(state: ToolState, snap: SnapResult): StepResult {
  const next = { ...state, cursor: snap.point, pointer: snap };
  const result =
    state.buildingDesign === null
      ? addStyledBuilding(state.doc, state.buildingStyle, snap.point)
      : addDesignedBuilding(state.doc, state.buildingDesign, snap.point);
  const prop = result.prop;
  if (!prop) return none(next);
  return {
    state: { ...next, doc: result.doc, selection: { type: "prop", id: prop.id } },
    commands: [{ type: "commit", doc: result.doc, label: "block" }],
    hints: [],
  };
}

function addPlaceFromPage(state: ToolState, at: Pt, name: string, category: string): StepResult {
  const result = addPlace(state.doc, at, name, category);
  if ("error" in result) return none(state, [{ code: result.error }]);
  const place = result.place;
  if (!place) return none(state);
  return {
    state: { ...state, doc: result.doc, selection: { type: "place", id: place.id } },
    commands: [{ type: "commit", doc: result.doc, label: "place" }],
    hints: [],
  };
}

// --- hit test for Select -----------------------------------------------

/** The blocked area or ground shape a selection names, or undefined. */
function shapeOf(doc: Document, ref: ItemRef): { id: string; polygon: readonly Pt[] } | undefined {
  if (ref.type === "area") return doc.blockedAreas.find((a) => a.id === ref.id);
  if (ref.type === "ground") return (doc.groundAreas ?? []).find((g) => g.id === ref.id);
  return undefined;
}

/** The nearest corner handle of the selected area or ground shape within the hit radius, or null. */
function vertexHit(state: ToolState, p: Pt): ItemRef | null {
  const sel = state.selection;
  if (!sel) return null;
  const area = shapeOf(state.doc, sel);
  if (!area) return null;
  let best: { vertex: number; d: number } | null = null;
  area.polygon.forEach((v, i) => {
    const d = distance(p, v);
    if (d <= state.options.radiusWorld && (!best || d < best.d)) best = { vertex: i, d };
  });
  return best ? { type: sel.type, id: area.id, vertex: (best as { vertex: number }).vertex } : null;
}

/**
 * The side of the selected area or ground shape nearest to `p` within the
 * hit radius: the shape, the corner the side starts at, and the point of the
 * side nearest to `p`. Null when no shape is selected or no side is near.
 */
function edgeHit(state: ToolState, p: Pt): { ref: ItemRef; after: number; point: Pt } | null {
  const sel = state.selection;
  if (!sel) return null;
  const area = shapeOf(state.doc, sel);
  if (!area) return null;
  let best: { after: number; point: Pt; d: number } | null = null;
  area.polygon.forEach((a, i) => {
    const near = projectToSegment(p, a, area.polygon[(i + 1) % area.polygon.length] as Pt);
    if (near.distance <= state.options.radiusWorld && (!best || near.distance < best.d)) {
      best = { after: i, point: near.point, d: near.distance };
    }
  });
  if (!best) return null;
  const found = best as { after: number; point: Pt };
  return { ref: { type: sel.type, id: area.id }, after: found.after, point: found.point };
}

const PRIORITY: Record<ItemRef["type"], number> = { node: 0, place: 1, prop: 2, road: 3, area: 4, ground: 5 };

function insidePolygon(p: Pt, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The nearest item within `radius` of `p`; equal distances go by type, then id. */
export function hitTest(doc: Document, p: Pt, radius: number): ItemRef | null {
  let best: { ref: ItemRef; d: number } | null = null;
  const offer = (ref: ItemRef, d: number): void => {
    if (!(d <= radius)) return;
    if (
      !best ||
      d < best.d ||
      (d === best.d &&
        (PRIORITY[ref.type] < PRIORITY[best.ref.type] ||
          (ref.type === best.ref.type && ref.id < best.ref.id)))
    ) {
      best = { ref, d };
    }
  };
  for (const n of doc.nodes) offer({ type: "node", id: n.id }, distance(p, n));
  for (const x of doc.places) offer({ type: "place", id: x.id }, distance(p, x));
  for (const x of doc.props) offer({ type: "prop", id: x.id }, distance(p, x));
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  for (const r of doc.roads) {
    const a = nodes.get(r.fromNodeId);
    const b = nodes.get(r.toNodeId);
    if (a && b) offer({ type: "road", id: r.id }, projectToSegment(p, a, b).distance);
  }
  for (const area of doc.blockedAreas) {
    const poly = area.polygon;
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) {
      d = Math.min(d, projectToSegment(p, poly[i]!, poly[(i + 1) % poly.length]!).distance);
    }
    offer({ type: "area", id: area.id }, insidePolygon(p, poly) ? 0 : d);
  }
  if (best) return (best as { ref: ItemRef }).ref;
  // The ground lies under everything: a ground shape is hit only where nothing else is.
  const ground = groundAt(doc, p);
  return ground ? { type: "ground", id: ground.id } : null;
}

// --- step ----------------------------------------------------------------

const none = (state: ToolState, hints: Hint[] = []): StepResult => ({ state, commands: [], hints });

export function step(state: ToolState, event: ToolEvent): StepResult {
  switch (event.type) {
    case "pointerDown":
      return pointerDown(state, event.point);
    case "pointerMove":
      return pointerMove(state, event.point);
    case "pointerUp":
      return pointerUp(state);
    case "doubleClick":
      if (state.tool === "select") return addCornerAt(state, event.point);
      // The click before a double click already finished the drawing: nothing is left to say.
      if (state.drawing.length === 0) return none(state);
      return finishDrawing(state);
    case "choose":
      return choose(state, event.choice);
    case "addPlace":
      return addPlaceFromPage(state, event.at, event.name, event.category);
    case "key": {
      const action = actionFor(event);
      return action ? onAction(state, action) : none(state);
    }
  }
}

function choose(state: ToolState, choice: Choice): StepResult {
  if ("tool" in choice) return setTool(state, choice.tool);
  if ("roadKind" in choice) return none({ ...state, roadKind: choice.roadKind });
  if ("roadCurved" in choice) return none({ ...state, roadCurved: choice.roadCurved === true });
  if ("roadBridge" in choice) return none({ ...state, roadBridge: choice.roadBridge === true });
  if ("areaGround" in choice) {
    if (choice.areaGround !== null && !isGroundColour(choice.areaGround)) return none(state);
    return none({ ...state, areaGround: choice.areaGround });
  }
  if ("areaKind" in choice) {
    if (!isAreaKind(choice.areaKind)) return none(state);
    return none({ ...state, areaKind: choice.areaKind });
  }
  if ("groundCarries" in choice) return none({ ...state, groundCarries: choice.groundCarries === true });
  if ("buildingDesign" in choice) {
    if (choice.buildingDesign === null) return none({ ...state, buildingDesign: null });
    const checked = checkDesign(choice.buildingDesign);
    return checked === undefined ? none(state) : none({ ...state, buildingDesign: checked });
  }
  if ("buildingStyle" in choice) {
    if (!isFillStyle(choice.buildingStyle)) return none(state);
    return none({ ...state, buildingStyle: choice.buildingStyle });
  }
  if ("blockLandmark" in choice) {
    if (choice.blockLandmark !== null && !isLandmarkKind(choice.blockLandmark)) return none(state);
    return none({ ...state, blockLandmark: choice.blockLandmark });
  }
  if ("blockKind" in choice) {
    if (!isBlockKind(choice.blockKind)) return none(state);
    // Choosing a kind of block also leaves the landmarks.
    return none({ ...state, blockKind: choice.blockKind, blockLandmark: null });
  }
  if ("roadWidth" in choice) {
    const w = choice.roadWidth;
    if (w !== null && !(Number.isFinite(w) && w > 0)) return none(state, [{ code: "bad-number" }]);
    return none({ ...state, roadWidth: w });
  }
  if ("gridStep" in choice) {
    const g = choice.gridStep;
    if (g !== null && !(Number.isFinite(g) && g > 0)) return none(state, [{ code: "bad-number" }]);
    return none({ ...state, options: { ...state.options, gridStep: g } });
  }
  if (!(Number.isFinite(choice.radiusWorld) && choice.radiusWorld > 0)) return none(state, [{ code: "bad-number" }]);
  return none({ ...state, options: { ...state.options, radiusWorld: choice.radiusWorld } });
}

function setTool(state: ToolState, tool: ToolId): StepResult {
  if (!WIRED_TOOLS.includes(tool) || state.drag) return none(state);
  // A road or an area being drawn is finished, not thrown away, when the user picks a tool:
  // picking the next tool is how many people end a drawing.
  if (canFinish(state)) {
    const done = finishDrawing(state);
    return { ...done, state: { ...done.state, tool, drawing: [], pointer: null } };
  }
  return none({ ...state, tool, drawing: [], pointer: null });
}

/** True when the drawing in progress has enough points to make a road (two) or an area (three). */
function canFinish(state: ToolState): boolean {
  if (state.tool === "road") return state.drawing.length >= 2;
  if (state.tool === "area") return state.drawing.length >= 3;
  return false;
}

function addDrawingPoint(state: ToolState, snap: SnapResult): StepResult {
  const last = state.drawing[state.drawing.length - 1];
  const next = { ...state, cursor: snap.point, pointer: snap };
  if (last && distance(last.point, snap.point) < EPS) {
    // A second click on the last point finishes the drawing, as a double click does.
    if (canFinish(state)) return finishDrawing(next);
    return none(next, [{ code: "doubled-point", at: snap.point }]);
  }
  return none({ ...next, drawing: [...state.drawing, snap] });
}

function pointerDown(state: ToolState, p: Pt): StepResult {
  if (state.drag) return none(state);
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !inArea(state.doc, p)) {
    return none(state, [{ code: "outside-area" }]);
  }
  if (state.tool === "road") return addDrawingPoint(state, snapAt(state, p));
  if (state.tool === "place") return askPlaceAt(state, placeSnapAt(state, p));
  // An area's corners are not snapped to Nodes or Roads, as for a Place.
  if (state.tool === "area") return addDrawingPoint(state, placeSnapAt(state, p));
  if (state.tool === "block") return addBlockAt(state, placeSnapAt(state, p));
  if (state.tool === "building") return addBuildingAt(state, placeSnapAt(state, p));
  if (state.tool !== "select") return none(state);
  const found = vertexHit(state, p) ?? hitTest(state.doc, p, state.options.radiusWorld);
  // A press on a side of the selected shape may lie just outside it: it
  // still means that shape, not the open ground or the ground shape under it.
  const side = edgeHit(state, p);
  const hit =
    side && (found === null || (found.type === "ground" && found.vertex === undefined && found.id !== side.ref.id))
      ? side.ref
      : found;
  const next: ToolState = { ...state, selection: hit, cursor: p };
  const hitBlock = hit?.type === "prop" && isBlockSelection(state.doc, hit);
  // The ground lies under the whole map: the first press on a ground shape
  // only selects it. A press on a corner of the selected shape, or on the
  // selected shape itself, takes hold of it.
  const sel = state.selection;
  const heldGround =
    hit?.type === "ground" && (hit.vertex !== undefined || (sel?.type === "ground" && sel.id === hit.id));
  if (hit && (hit.type === "node" || hit.type === "place" || hit.type === "area" || hitBlock || heldGround)) {
    return none({ ...next, drag: { item: hit, start: p, startDoc: state.doc, moved: false } });
  }
  return none(next);
}

function pointerMove(state: ToolState, p: Pt): StepResult {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return none(state);
  if (state.tool === "road") return none({ ...state, pointer: snapAt(state, p) });
  if (state.tool === "place" || state.tool === "area" || state.tool === "block" || state.tool === "building") {
    return none({ ...state, pointer: placeSnapAt(state, p) });
  }
  const drag = state.drag;
  if (!drag) return none(state);
  if (drag.item.type === "place") return dragPlace(state, drag, p);
  if (drag.item.type === "prop") return dragBlock(state, drag, p);
  if (drag.item.type === "area" || drag.item.type === "ground") return dragArea(state, drag, p);
  // Snap to the other Nodes and Roads, not to the Node being moved.
  const others: Document = {
    ...drag.startDoc,
    nodes: drag.startDoc.nodes.filter((n) => n.id !== drag.item.id),
    roads: drag.startDoc.roads.filter((r) => r.fromNodeId !== drag.item.id && r.toNodeId !== drag.item.id),
  };
  const target = snapPoint(others, p, { ...state.options, size: state.doc.size });
  const moved = moveNode(drag.startDoc, drag.item.id, target.point);
  if ("error" in moved) return none(state, [{ code: moved.error }]);
  const origin = drag.startDoc.nodes.find((n) => n.id === drag.item.id);
  const isMoved = !!origin && !samePoint(origin, target.point);
  return {
    state: { ...state, doc: moved.doc, pointer: target, drag: { ...drag, moved: isMoved } },
    commands: [{ type: "working", doc: moved.doc }],
    hints: [],
  };
}

function dragPlace(state: ToolState, drag: DragState, p: Pt): StepResult {
  const target = placeSnapAt({ ...state, doc: drag.startDoc }, p);
  const moved = movePlace(drag.startDoc, drag.item.id, target.point);
  if ("error" in moved) return none(state, [{ code: moved.error }]);
  const origin = drag.startDoc.places.find((x) => x.id === drag.item.id);
  const isMoved = !!origin && !samePoint(origin, target.point);
  return {
    state: { ...state, doc: moved.doc, pointer: target, drag: { ...drag, moved: isMoved } },
    commands: [{ type: "working", doc: moved.doc }],
    hints: [],
  };
}

function dragBlock(state: ToolState, drag: DragState, p: Pt): StepResult {
  const target = placeSnapAt({ ...state, doc: drag.startDoc }, p);
  const moved = moveBlock(drag.startDoc, drag.item.id, target.point);
  if ("error" in moved) return none(state, [{ code: moved.error }]);
  return {
    state: { ...state, doc: moved.doc, pointer: target, drag: { ...drag, moved: moved.doc !== drag.startDoc } },
    commands: [{ type: "working", doc: moved.doc }],
    hints: [],
  };
}

/**
 * A corner (item has a `vertex`) follows the pointer; without one the whole
 * area moves by the pointer's travel. A ground shape is moved the same way.
 */
function dragArea(state: ToolState, drag: DragState, p: Pt): StepResult {
  const item = drag.item;
  const moveCorner = item.type === "ground" ? moveGroundVertex : moveAreaVertex;
  const moveWhole = item.type === "ground" ? (state.groundCarries ? moveGroundWith : moveGround) : moveArea;
  let moved;
  if (item.vertex !== undefined) {
    const target = placeSnapAt({ ...state, doc: drag.startDoc }, p);
    moved = moveCorner(drag.startDoc, item.id, item.vertex, target.point);
  } else {
    const grid = state.options.gridStep;
    const snapDelta = (d: number): number => (grid !== null ? Math.round(d / grid) * grid : d);
    moved = moveWhole(drag.startDoc, item.id, snapDelta(p.x - drag.start.x), snapDelta(p.y - drag.start.y));
  }
  if ("error" in moved) return none(state, [{ code: moved.error }]);
  return {
    state: { ...state, doc: moved.doc, drag: { ...drag, moved: moved.doc !== drag.startDoc } },
    commands: [{ type: "working", doc: moved.doc }],
    hints: [],
  };
}

function pointerUp(state: ToolState): StepResult {
  const drag = state.drag;
  if (!drag) return none(state);
  const next = { ...state, drag: null };
  if (!drag.moved) return none({ ...next, doc: drag.startDoc });
  return { state: next, commands: [{ type: "commit", doc: state.doc, label: "move" }], hints: [] };
}

function finishRoad(state: ToolState): StepResult {
  if (state.drawing.length < 2) return none(state, [{ code: "road-needs-two-points" }]);
  const path = state.roadCurved ? curvedSnaps(state.drawing) : state.drawing;
  const result = (state.roadBridge ? addBridgePath : addRoadPath)(state.doc, path, {
    kind: state.roadKind,
    ...(state.roadWidth !== null ? { width: state.roadWidth } : {}),
  });
  const cleared = { ...state, drawing: [] as SnapResult[], pointer: null };
  if ("error" in result) return none(cleared, [{ code: result.error }]);
  const hints: Hint[] = result.notes.map((n) => ({ code: n.code, at: n.at }));
  if (result.doc === state.doc) return none(cleared, hints);
  return {
    state: { ...cleared, doc: result.doc },
    commands: [{ type: "commit", doc: result.doc, label: "road" }],
    hints,
  };
}

function finishArea(state: ToolState): StepResult {
  if (state.drawing.length < MIN_AREA_POINTS) return none(state, [{ code: "area-needs-three-points" }]);
  if (state.areaGround !== null) {
    const made = addGround(
      state.doc,
      state.areaGround,
      state.drawing.map((s) => s.point),
    );
    const clearedGround = { ...state, drawing: [] as SnapResult[], pointer: null };
    if ("error" in made || !made.ground) return none(clearedGround);
    return {
      state: { ...clearedGround, doc: made.doc, selection: { type: "ground", id: made.ground.id } },
      commands: [{ type: "commit", doc: made.doc, label: "area" }],
      hints: [],
    };
  }
  const result = addArea(
    state.doc,
    state.areaKind,
    state.drawing.map((s) => s.point),
  );
  const cleared = { ...state, drawing: [] as SnapResult[], pointer: null };
  if ("error" in result) return none(cleared, [{ code: result.error }]);
  const area = result.area;
  if (!area) return none(cleared);
  return {
    state: { ...cleared, doc: result.doc, selection: { type: "area", id: area.id } },
    commands: [{ type: "commit", doc: result.doc, label: "area" }],
    hints: [],
  };
}

function finishDrawing(state: ToolState): StepResult {
  if (state.tool === "road") return finishRoad(state);
  if (state.tool === "area") return finishArea(state);
  return none(state);
}

/** The model commands for a corner of a blocked area or of a ground shape. */
function cornerCommands(type: ItemRef["type"]) {
  return type === "ground"
    ? { insert: insertGroundVertex, remove: removeGroundVertex }
    : { insert: insertAreaVertex, remove: removeAreaVertex };
}

function addCorner(state: ToolState, ref: ItemRef, after: number, at: Pt): StepResult {
  const added = cornerCommands(ref.type).insert(state.doc, ref.id, after, at);
  if ("error" in added) return none(state, [{ code: "bad-number" }]);
  if (added.doc === state.doc) return none(state);
  return {
    state: { ...state, doc: added.doc, selection: { type: ref.type, id: ref.id, vertex: after + 1 } },
    commands: [{ type: "commit", doc: added.doc, label: "corner-added" }],
    hints: [],
  };
}

/** A double click on a side of the selected shape adds a corner there; on a corner, or away from the sides, nothing. */
function addCornerAt(state: ToolState, p: Pt): StepResult {
  if (state.drag || !Number.isFinite(p.x) || !Number.isFinite(p.y) || vertexHit(state, p)) return none(state);
  const side = edgeHit(state, p);
  return side ? addCorner(state, side.ref, side.after, side.point) : none(state);
}

/** Insert adds a corner half way between the selected corner and the next one. */
function insertCorner(state: ToolState): StepResult {
  const sel = state.selection;
  if (state.tool !== "select" || state.drag || !sel || sel.vertex === undefined) return none(state);
  const area = shapeOf(state.doc, sel);
  const a = area?.polygon[sel.vertex];
  if (!area || !a) return none(state);
  const b = area.polygon[(sel.vertex + 1) % area.polygon.length] as Pt;
  return addCorner(state, sel, sel.vertex, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
}

/** Delete with a corner selected takes that corner away; the shape keeps three. */
function removeCorner(state: ToolState, sel: ItemRef, vertex: number): StepResult {
  const removed = cornerCommands(sel.type).remove(state.doc, sel.id, vertex);
  if ("error" in removed) return none(state, [{ code: "shape-keeps-three-corners" }]);
  if (removed.doc === state.doc) return none(state);
  const left = shapeOf(removed.doc, sel)?.polygon.length ?? 1;
  return {
    state: { ...state, doc: removed.doc, selection: { ...sel, vertex: Math.min(vertex, left - 1) } },
    commands: [{ type: "commit", doc: removed.doc, label: "corner-removed" }],
    hints: [],
  };
}

function cancel(state: ToolState): StepResult {
  if (state.drawing.length > 0) return none({ ...state, drawing: [], pointer: null });
  if (state.drag) {
    const doc = state.drag.startDoc;
    return { state: { ...state, doc, drag: null }, commands: [{ type: "working", doc }], hints: [] };
  }
  if (state.tool !== "select") return none({ ...state, tool: "select", pointer: null });
  return none({ ...state, selection: null });
}

function keyStep(state: ToolState): number {
  return state.options.gridStep ?? DEFAULT_KEY_STEP;
}

function onAction(state: ToolState, action: KeyAction): StepResult {
  switch (action.type) {
    case "tool":
      return setTool(state, action.tool);
    case "point":
      if (state.drag) return none(state);
      if (state.tool === "road") return addDrawingPoint(state, snapAt(state, state.cursor));
      if (state.tool === "place") return askPlaceAt(state, placeSnapAt(state, state.cursor));
      if (state.tool === "area") return addDrawingPoint(state, placeSnapAt(state, state.cursor));
      if (state.tool === "block") return addBlockAt(state, placeSnapAt(state, state.cursor));
      if (state.tool === "building") return addBuildingAt(state, placeSnapAt(state, state.cursor));
      return none(state);
    case "finish":
      return finishDrawing(state);
    case "cancel":
      return cancel(state);
    case "arrow":
      return arrow(state, action);
    case "next":
      return nextItem(state, action.backwards);
    case "delete":
      return deleteSelection(state);
    case "insert":
      return insertCorner(state);
    case "undo":
      return { state, commands: [{ type: "undo" }], hints: [] };
    case "redo":
      return { state, commands: [{ type: "redo" }], hints: [] };
    case "zoom":
      return { state, commands: [{ type: "zoom", dir: action.dir }], hints: [] };
    case "help":
      return { state, commands: [{ type: "help" }], hints: [] };
  }
}

function arrow(state: ToolState, a: Extract<KeyAction, { type: "arrow" }>): StepResult {
  if (state.drag) return none(state);
  const d = keyStep(state) * a.steps;
  if (state.tool === "road") {
    const cursor = clampToSize({ x: state.cursor.x + a.dx * d, y: state.cursor.y + a.dy * d }, state.doc.size);
    return none({ ...state, cursor, pointer: snapAt(state, cursor) });
  }
  if (state.tool === "place" || state.tool === "area" || state.tool === "block" || state.tool === "building") {
    const cursor = clampToSize({ x: state.cursor.x + a.dx * d, y: state.cursor.y + a.dy * d }, state.doc.size);
    return none({ ...state, cursor, pointer: placeSnapAt(state, cursor) });
  }
  const sel = state.selection;
  if (!sel) return { state, commands: [{ type: "pan", dx: a.dx * d, dy: a.dy * d }], hints: [] };
  if (sel.type === "area" || sel.type === "ground") return arrowArea(state, sel, a.dx * d, a.dy * d);
  if (sel.type === "prop") return arrowBlock(state, sel, a.dx * d, a.dy * d);
  if (sel.type !== "node" && sel.type !== "place") return none(state);
  const item = sel.type === "node" ? state.doc.nodes.find((n) => n.id === sel.id) : state.doc.places.find((n) => n.id === sel.id);
  if (!item) return none(state);
  const to = clampToSize({ x: item.x + a.dx * d, y: item.y + a.dy * d }, state.doc.size);
  if (samePoint(item, to)) return none(state);
  const moved = sel.type === "node" ? moveNode(state.doc, item.id, to) : movePlace(state.doc, item.id, to);
  if ("error" in moved) return none(state, [{ code: moved.error }]);
  return {
    state: { ...state, doc: moved.doc, cursor: to },
    commands: [{ type: "commit", doc: moved.doc, label: "move" }],
    hints: [],
  };
}

function arrowBlock(state: ToolState, sel: ItemRef, dx: number, dy: number): StepResult {
  const prop = state.doc.props.find((x) => x.id === sel.id);
  if (!prop) return none(state);
  if (!isBlockProp(prop)) return none(state, [{ code: "prop-kept" }]);
  const moved = moveBlock(state.doc, prop.id, { x: prop.x + dx, y: prop.y + dy });
  if ("error" in moved) return none(state, [{ code: moved.error }]);
  if (moved.doc === state.doc) return none(state);
  return {
    state: { ...state, doc: moved.doc },
    commands: [{ type: "commit", doc: moved.doc, label: "move" }],
    hints: [],
  };
}

function arrowArea(state: ToolState, sel: ItemRef, dx: number, dy: number): StepResult {
  const area = shapeOf(state.doc, sel);
  if (!area) return none(state);
  const moveCorner = sel.type === "ground" ? moveGroundVertex : moveAreaVertex;
  const moveWhole = sel.type === "ground" ? (state.groundCarries ? moveGroundWith : moveGround) : moveArea;
  const corner = sel.vertex !== undefined ? area.polygon[sel.vertex] : undefined;
  const moved =
    sel.vertex !== undefined
      ? corner
        ? moveCorner(state.doc, area.id, sel.vertex, { x: corner.x + dx, y: corner.y + dy })
        : { doc: state.doc }
      : moveWhole(state.doc, area.id, dx, dy);
  if ("error" in moved) return none(state, [{ code: moved.error }]);
  if (moved.doc === state.doc) return none(state);
  return {
    state: { ...state, doc: moved.doc },
    commands: [{ type: "commit", doc: moved.doc, label: "move" }],
    hints: [],
  };
}

/**
 * The items Tab visits. When a blocked area or a ground shape (or one of its
 * corners) is selected, its corners follow it in the list, so Tab reaches
 * each corner.
 */
export function tabList(doc: Document, selection: ItemRef | null): ItemRef[] {
  const items = itemsOf(doc);
  if (selection === null) return items;
  const area = shapeOf(doc, selection);
  if (!area) return items;
  const kind = selection.type;
  const at = items.findIndex((r) => r.type === kind && r.id === area.id);
  const corners = area.polygon.map((_, vertex): ItemRef => ({ type: kind, id: area.id, vertex }));
  return [...items.slice(0, at + 1), ...corners, ...items.slice(at + 1)];
}

/** The position of `ref` in a tab list, or -1. */
export function tabIndexOf(items: readonly ItemRef[], ref: ItemRef): number {
  return items.findIndex((r) => r.type === ref.type && r.id === ref.id && r.vertex === ref.vertex);
}

function nextItem(state: ToolState, backwards: boolean): StepResult {
  if (state.tool !== "select" || state.drag) return none(state);
  const sel = state.selection;
  const items = tabList(state.doc, sel);
  if (items.length === 0) return none(state);
  const at = sel ? tabIndexOf(items, sel) : -1;
  const to = at < 0 ? (backwards ? items.length - 1 : 0) : (at + (backwards ? -1 : 1) + items.length) % items.length;
  return none({ ...state, selection: items[to]! });
}

function deleteSelection(state: ToolState): StepResult {
  const sel = state.selection;
  if (!sel || state.drag || state.drawing.length > 0) return none(state);
  if ((sel.type === "area" || sel.type === "ground") && sel.vertex !== undefined) {
    return removeCorner(state, sel, sel.vertex);
  }
  if (sel.type === "prop") {
    const prop = state.doc.props.find((x) => x.id === sel.id);
    if (prop && !isBlockProp(prop)) return none(state, [{ code: "prop-kept" }]);
    const removed = deleteBlock(state.doc, sel.id);
    return {
      state: { ...state, doc: removed.doc, selection: null },
      commands: [{ type: "commit", doc: removed.doc, label: "delete" }],
      hints: [],
    };
  }
  const result = deleteItem(state.doc, sel);
  return {
    state: { ...state, doc: result.doc, selection: null },
    commands: [{ type: "commit", doc: result.doc, label: "delete" }],
    hints: [],
  };
}

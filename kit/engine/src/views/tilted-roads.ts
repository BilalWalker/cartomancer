// Roads of the Tilted_View under the Perspective_Projection. A Road is a
// stroke of world width `w`, so its screen width `w * zoom * f / z` falls with
// depth. Each Road is cut at the near clip and the far depth, then into depth
// pieces (the depth ratio of a piece is at most 1.1, at most 24 pieces per
// Road). Every piece gets a pixel width from the scale at its middle depth,
// rounded to 0.5 px with a floor of 1 px. The pieces are handed to
// `road-batching.ts` as the roads of a small screen-space map, so paths stay
// batched by kind and pixel width and the number of paths does not depend on
// the number of Roads. Everything is drawn under the identity transform.

import type { EngineMap, NodeData, RoadData } from "../types.js";
import { validateCamera, type Camera } from "./camera.js";
import type { CanvasInterface, LineCap } from "./canvas-interface.js";
import {
  batchBlockedRoads,
  batchUsableRoads,
  drawRoadPass,
  segmentOf,
  MAIN_MIN_WIDTH_PX,
  SIDE_OUTLINE_MIN_WIDTH_PX,
} from "./road-batching.js";
import { hasElevation, roadEndElevations } from "./elevation.js";
import { CENTER_LINE_SHARE, drawCenterLines } from "./layers-roads.js";
import type { ResolvedStyle } from "./style.js";
import { FAR_CLIP_FRACTION, groundProjector, type TiltedGroundView } from "./tilted-ground.js";
import {
  focalDistanceFor,
  NEAR_CLIP_FRACTION,
  PLAYER_ROW_FRACTION,
  projectTilted,
  validateFocalDistance,
  validateTilt,
} from "./tilted-projection.js";
import { isViewError, notice, type Notice } from "./view-errors.js";

/** The depth ratio of one piece is at most this. */
const MAX_PIECE_DEPTH_RATIO = 1.1;
/** A Road is cut into at most this many pieces. */
const MAX_PIECES = 24;
/** Piece widths are rounded to this step, so Roads at different depths share paths. */
const PIECE_WIDTH_STEP_PX = 0.5;
/** The clip lies this much (relative) inside the near clip so that a clipped end still projects. */
const NEAR_CLIP_MARGIN = 1e-9;

/** The roads of a screen-space map made of depth pieces, ready for `road-batching.ts`. */
export interface TiltedRoadPieces {
  /** A map whose nodes are screen points (CSS pixels) and whose road widths are pixel widths. */
  pieceMap: EngineMap;
  pieceIds: string[];
  notices: Notice[];
}

/** The camera that `road-batching.ts` needs for pieces: one unit is one CSS pixel. */
const PIXEL_CAMERA: Camera = {
  centerX: 0,
  centerY: 0,
  zoom: 1,
  rotationDegrees: 0,
  viewportWidth: 1,
  viewportHeight: 1,
};

const roadLookups = new WeakMap<EngineMap, Map<string, RoadData>>();

function roadsById(map: EngineMap): Map<string, RoadData> {
  let found = roadLookups.get(map);
  if (found === undefined || found.size !== map.roads.length) {
    found = new Map(map.roads.map((r) => [r.id, r]));
    roadLookups.set(map, found);
  }
  return found;
}

interface Lens {
  f: number;
  sin: number;
  cos: number;
  gNear: number;
  gFar: number;
  halfW: number;
  halfH: number;
  row: number;
  camSin: number;
  camCos: number;
}

function makeLens(view: TiltedGroundView): Lens | Notice {
  const cameraError = validateCamera(view.camera);
  const tiltError = cameraError ?? validateTilt(view.tiltAngleDegrees);
  if (tiltError) return notice(`${tiltError.message} The roads were not drawn.`);
  const f =
    view.focalDistancePx === undefined
      ? focalDistanceFor(view.tiltAngleDegrees, view.camera.viewportHeight)
      : view.focalDistancePx;
  if (isViewError(f)) return notice(`${f.message} The roads were not drawn.`);
  if (view.focalDistancePx !== undefined) {
    const focalError = validateFocalDistance(f, view.tiltAngleDegrees, view.camera.viewportHeight);
    if (focalError) return notice(`${focalError.message} The roads were not drawn.`);
  }
  const radians = (view.tiltAngleDegrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const rotation = ((view.camera.rotationDegrees % 360) * Math.PI) / 180;
  return {
    f,
    sin: Math.sin(radians),
    cos,
    gNear: (f * NEAR_CLIP_FRACTION * (1 + NEAR_CLIP_MARGIN) - f) / cos,
    gFar: (f * FAR_CLIP_FRACTION - f) / cos,
    halfW: view.camera.viewportWidth / 2,
    halfH: view.camera.viewportHeight / 2,
    row: PLAYER_ROW_FRACTION * view.camera.viewportHeight,
    camSin: Math.sin(rotation),
    camCos: Math.cos(rotation),
  };
}

function isNotice(value: Lens | Notice): value is Notice {
  return "message" in value;
}

function pieceWidthPx(roadWidth: number, zoom: number, f: number, z: number): number {
  const raw = (roadWidth * zoom * f) / z;
  return Math.max(1, Math.round(raw / PIECE_WIDTH_STEP_PX) * PIECE_WIDTH_STEP_PX);
}

/**
 * Cuts the roads at the clips and into depth pieces, and returns the pieces as
 * the roads of a screen-space map. `usable` chooses the usable roads (true) or
 * the blocked roads (false) among the given ids. A road with a width that is not
 * finite and above 0 is kept as one piece with its bad width, so that
 * `road-batching.ts` leaves it out with its usual Notice.
 */
export function tiltedRoadPieces(
  map: EngineMap,
  roadIds: Iterable<string>,
  view: TiltedGroundView,
  usable: boolean,
): TiltedRoadPieces {
  const lens = makeLens(view);
  const nodes: NodeData[] = [];
  const roads: RoadData[] = [];
  const usableRoadIds = new Set<string>();
  const pieceIds: string[] = [];
  const result = (notices: Notice[]): TiltedRoadPieces => ({
    pieceMap: {
      formatVersion: 1,
      nodes,
      roads,
      places: [],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
      usableRoadIds,
      blockedRoads: [],
    },
    pieceIds,
    notices,
  });
  if (isNotice(lens)) return result([lens]);
  const byId = roadsById(map);
  const zoom = view.camera.zoom;
  const raised = hasElevation(map);
  const add = (id: string, road: RoadData, width: number, a: [number, number], b: [number, number]) => {
    nodes.push({ id: `${id}:a`, x: a[0], y: a[1] }, { id: `${id}:b`, x: b[0], y: b[1] });
    const piece: RoadData = { id, fromNodeId: `${id}:a`, toNodeId: `${id}:b`, width, kind: road.kind };
    if (road.centerLine !== undefined) piece.centerLine = road.centerLine;
    roads.push(piece);
    if (usable) usableRoadIds.add(id);
    pieceIds.push(id);
  };
  for (const id of roadIds) {
    if (map.usableRoadIds.has(id) !== usable) continue;
    const road = byId.get(id);
    if (road === undefined) continue;
    const s = segmentOf(map, id);
    if (s === undefined) continue;
    if (!Number.isFinite(road.width) || road.width <= 0) {
      add(id, road, road.width, [0, 0], [0, 0]);
      continue;
    }
    // Lateral offset X and forward offset g (CSS pixels) of both ends.
    const toLens = (x: number, y: number): [number, number] => {
      const dx = (x - view.camera.centerX) * zoom;
      const dy = (y - view.camera.centerY) * zoom;
      return [lens.camCos * dx - lens.camSin * dy, -(lens.camSin * dx + lens.camCos * dy)];
    };
    let [xa, ga] = toLens(s.x1, s.y1);
    let [xb, gb] = toLens(s.x2, s.y2);
    // The height of both ends above the ground, in CSS pixels at the camera's zoom.
    let [ha, hb] = raised ? roadEndElevations(map, id).map((e) => e * zoom) as [number, number] : [0, 0];
    if (ga < lens.gNear && gb < lens.gNear) continue;
    if (ga > lens.gFar && gb > lens.gFar) continue;
    // Moves the end that lies outside `bound` onto it (both ends are not outside on the same side).
    const cut = (bound: number, outsideA: boolean): void => {
      const t = (bound - ga) / (gb - ga);
      const x = xa + (xb - xa) * t;
      const h = ha + (hb - ha) * t;
      if (outsideA) {
        xa = x;
        ga = bound;
        ha = h;
      } else {
        xb = x;
        gb = bound;
        hb = h;
      }
    };
    if (ga < lens.gNear) cut(lens.gNear, true);
    else if (gb < lens.gNear) cut(lens.gNear, false);
    if (ga > lens.gFar) cut(lens.gFar, true);
    else if (gb > lens.gFar) cut(lens.gFar, false);
    const za = lens.f + ga * lens.cos;
    const zb = lens.f + gb * lens.cos;
    const ratio = Math.max(za, zb) / Math.min(za, zb);
    const n =
      Math.abs(zb - za) < 1e-9 * za
        ? 1
        : Math.min(MAX_PIECES, Math.max(1, Math.ceil(Math.log(ratio) / Math.log(MAX_PIECE_DEPTH_RATIO))));
    let previousT = 0;
    for (let k = 1; k <= n; k++) {
      const t = k === n ? 1 : (za * Math.pow(zb / za, k / n) - za) / (zb - za);
      const x0 = xa + (xb - xa) * previousT;
      const g0 = ga + (gb - ga) * previousT;
      const x1 = xa + (xb - xa) * t;
      const g1 = ga + (gb - ga) * t;
      const z0 = lens.f + g0 * lens.cos;
      const z1 = lens.f + g1 * lens.cos;
      const widthPx = pieceWidthPx(road.width, zoom, lens.f, (z0 + z1) / 2);
      const h0 = ha + (hb - ha) * previousT;
      const h1 = ha + (hb - ha) * t;
      // A road on the ground keeps the plain formula, so its pixels are what they always were.
      const y0 = h0 === 0 ? lens.row - (lens.f * g0 * lens.sin) / z0 : lens.row - (lens.f * (g0 * lens.sin + h0 * lens.cos)) / z0;
      const y1 = h1 === 0 ? lens.row - (lens.f * g1 * lens.sin) / z1 : lens.row - (lens.f * (g1 * lens.sin + h1 * lens.cos)) / z1;
      const p0: [number, number] = [lens.halfW + (lens.f * x0) / z0, y0];
      const p1: [number, number] = [lens.halfW + (lens.f * x1) / z1, y1];
      add(k === 1 ? id : `${id}#${k}`, road, widthPx, p0, p1);
      previousT = t;
    }
  }
  return result([]);
}

/** The road ids in two lists: those on the ground, and those with an end above it. */
function splitByHeight(map: EngineMap, roadIds: Iterable<string>): { ground: string[]; up: string[] } {
  const ground: string[] = [];
  const up: string[] = [];
  for (const id of roadIds) {
    const [from, to] = roadEndElevations(map, id);
    if (from > 0 || to > 0) up.push(id);
    else ground.push(id);
  }
  return { ground, up };
}

/**
 * Draws the outline of every visible usable road, one path per kind and pixel
 * width. On a map with raised roads only the roads on the ground are drawn
 * here: the raised ones follow in `drawTiltedRoadFills`, after every fill on
 * the ground, so a deck covers the road it crosses.
 */
export function drawTiltedRoadOutlines(
  canvas: CanvasInterface,
  map: EngineMap,
  roadIds: Iterable<string>,
  view: TiltedGroundView,
  style: ResolvedStyle,
): Notice[] {
  if (!hasElevation(map)) return strokeRoadOutlines(canvas, map, roadIds, view, style);
  return strokeRoadOutlines(canvas, map, splitByHeight(map, roadIds).ground, view, style);
}

function strokeRoadOutlines(
  canvas: CanvasInterface,
  map: EngineMap,
  roadIds: Iterable<string>,
  view: TiltedGroundView,
  style: ResolvedStyle,
  cap: LineCap = "round",
): Notice[] {
  const { pieceMap, pieceIds, notices } = tiltedRoadPieces(map, roadIds, view, true);
  const batched = batchUsableRoads(pieceIds, pieceMap, PIXEL_CAMERA, style);
  drawRoadPass(
    canvas,
    batched.outlines,
    (id) => segmentOf(pieceMap, id),
    (batch) => {
      canvas.setStrokeColor(style.roadOutlineColor);
      canvas.setLineWidth(batch.widthPx);
      canvas.setLineDash([]);
    },
    cap,
  );
  return [...notices, ...batched.notices];
}

/**
 * Draws the fill of every visible usable road, one path per kind and pixel
 * width. On a map with raised roads the roads on the ground come first, then
 * the raised roads, outline and fill (see `drawTiltedRoadOutlines`).
 */
export function drawTiltedRoadFills(
  canvas: CanvasInterface,
  map: EngineMap,
  roadIds: Iterable<string>,
  view: TiltedGroundView,
  style: ResolvedStyle,
): Notice[] {
  if (!hasElevation(map)) return strokeRoadFills(canvas, map, roadIds, view, style);
  const { ground, up } = splitByHeight(map, roadIds);
  const notices = strokeRoadFills(canvas, map, ground, view, style);
  if (up.length > 0) {
    // The outline of the raised roads with square ends: a round end would reach past the foot
    // of a ramp and show as a dark arc on the ground road it runs into.
    notices.push(...strokeRoadOutlines(canvas, map, up, view, style, "butt"));
    notices.push(...strokeRoadFills(canvas, map, up, view, style));
  }
  return notices;
}

function strokeRoadFills(
  canvas: CanvasInterface,
  map: EngineMap,
  roadIds: Iterable<string>,
  view: TiltedGroundView,
  style: ResolvedStyle,
): Notice[] {
  const { pieceMap, pieceIds, notices } = tiltedRoadPieces(map, roadIds, view, true);
  const batched = batchUsableRoads(pieceIds, pieceMap, PIXEL_CAMERA, style);
  drawRoadPass(
    canvas,
    batched.fills,
    (id) => segmentOf(pieceMap, id),
    (batch) => {
      canvas.setStrokeColor(style.roadColors[batch.kind]);
      canvas.setLineWidth(batch.widthPx);
      canvas.setLineDash(style.roadLineStyles[batch.kind].dash?.slice() ?? []);
    },
  );
  drawCenterLines(canvas, pieceMap, pieceIds, 1);
  return [...notices, ...batched.notices];
}

/** Draws the visible blocked roads in the blocked colour with a dash, one path per pixel width. */
export function drawTiltedBlockedRoadMarks(
  canvas: CanvasInterface,
  map: EngineMap,
  roadIds: Iterable<string>,
  view: TiltedGroundView,
  style: ResolvedStyle,
): Notice[] {
  const { pieceMap, pieceIds, notices } = tiltedRoadPieces(map, roadIds, view, false);
  const batched = batchBlockedRoads(pieceIds, pieceMap, PIXEL_CAMERA);
  drawRoadPass(
    canvas,
    batched.batches,
    (id) => segmentOf(pieceMap, id),
    (batch) => {
      canvas.setStrokeColor(style.blockedRoadColor);
      canvas.setLineWidth(batch.widthPx);
      canvas.setLineDash(style.blockedRoadStyle.dash?.slice() ?? []);
    },
  );
  return [...notices, ...batched.notices];
}

/** A road shape reaches this share of the road's width past each end, so two pieces overlap at a bend. */
export const ROAD_SHAPE_REACH = 0.5;

/** Adds a polygon to the current path, always the same way round, so overlapping shapes of one fill never cancel. */
function traceSameWay(canvas: CanvasInterface, points: readonly { x: number; y: number }[]): void {
  let turn = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const q = points[(i + 1) % points.length]!;
    turn += p.x * q.y - q.x * p.y;
  }
  const n = points.length;
  const at = (i: number): { x: number; y: number } => points[turn >= 0 ? i : n - 1 - i]!;
  canvas.moveTo(at(0).x, at(0).y);
  for (let i = 1; i < n; i++) canvas.lineTo(at(i).x, at(i).y);
  // No closePath: these shapes are only filled, and a fill closes every part of its path itself.
  // In a path of a thousand road pieces each closePath was slow (a fifth of a dragged frame).
}

/**
 * Draws the visible usable roads as exact shapes: the four corners of each
 * road (its two edges, a little past both ends) are projected and filled, so
 * a road narrows smoothly with depth and its edges are straight lines. One
 * path and one fill per colour. `pass` is "outlines" (every road in the
 * outline colour, wider by the outline width) or "fills" (each road in the
 * colour of its kind, then the centre lines). A dashed kind is drawn in
 * dashes of its style's lengths. A raised road is drawn at its height, and
 * after every road on the ground, so a deck covers the road it crosses.
 */
export function drawTiltedRoadShapes(
  canvas: CanvasInterface,
  map: EngineMap,
  roadIds: Iterable<string>,
  view: TiltedGroundView,
  style: ResolvedStyle,
  pass: "outlines" | "fills",
): Notice[] {
  if (!hasElevation(map)) return drawRoadShapeSet(canvas, map, roadIds, view, style, pass);
  // A raised road lies over the roads on the ground: where a deck crosses a
  // road below it, the deck's outline and fill must both come after the
  // lower road's fill. So the roads on the ground are drawn in the two
  // passes as always, and the raised roads follow, outline then fill, at the
  // end of the "fills" pass.
  const { ground, up } = splitByHeight(map, roadIds);
  const notices = drawRoadShapeSet(canvas, map, ground, view, style, pass);
  if (pass === "fills" && up.length > 0) {
    // The slab of the deck: the outline once more, a little lower, so the near edge of a raised
    // road shows a dark band under it and the road reads as a deck with a thickness.
    notices.push(...drawRoadShapeSet(canvas, map, up, view, style, "outlines", DECK_THICKNESS));
    notices.push(...drawRoadShapeSet(canvas, map, up, view, style, "outlines"));
    notices.push(...drawRoadShapeSet(canvas, map, up, view, style, "fills"));
  }
  return notices;
}

/** How thick the deck of a raised road is drawn, in world units. */
export const DECK_THICKNESS = 1.6;

/**
 * Draws one set of roads in one pass; see `drawTiltedRoadShapes`. With
 * `drop` every road is drawn that much lower (not below the ground).
 */
function drawRoadShapeSet(
  canvas: CanvasInterface,
  map: EngineMap,
  roadIds: Iterable<string>,
  view: TiltedGroundView,
  style: ResolvedStyle,
  pass: "outlines" | "fills",
  drop = 0,
): Notice[] {
  const project = groundProjector(view);
  if (isViewError(project)) return [notice(`${project.message} The roads were not drawn.`)];
  const zoom = view.camera.zoom;
  const raised = hasElevation(map);
  const byId = roadsById(map);
  const notices: Notice[] = [];
  const groups = new Map<string, { x: number; y: number }[][]>();
  const put = (color: string, shape: { x: number; y: number }[] | undefined): void => {
    if (shape === undefined || shape.length < 3) return;
    const group = groups.get(color);
    if (group === undefined) groups.set(color, [shape]);
    else group.push(shape);
  };
  /** The screen shape of the stretch from `from` to `to` (distances along the road) with the given half width. */
  const stretch = (
    s: { x1: number; y1: number; x2: number; y2: number },
    length: number,
    from: number,
    to: number,
    half: number,
    heights: [number, number],
  ): { x: number; y: number }[] | undefined => {
    const ux = (s.x2 - s.x1) / length;
    const uy = (s.y2 - s.y1) / length;
    const corner = (along: number, side: number): { x: number; y: number } => ({
      x: s.x1 + ux * along - uy * side * half,
      y: s.y1 + uy * along + ux * side * half,
    });
    const world = [corner(from, 1), corner(to, 1), corner(to, -1), corner(from, -1)];
    if (heights[0] === 0 && heights[1] === 0) return project(world);
    const heightAt = (along: number): number =>
      heights[0] + (heights[1] - heights[0]) * Math.min(1, Math.max(0, along / length));
    const out: { x: number; y: number }[] = [];
    for (const [point, along] of [[world[0]!, from], [world[1]!, to], [world[2]!, to], [world[3]!, from]] as const) {
      const placed = projectTilted(point, heightAt(along), view.tiltAngleDegrees, view.camera, view.focalDistancePx);
      if (isViewError(placed) || !Number.isFinite(placed.x) || !Number.isFinite(placed.y)) return undefined;
      out.push(placed);
    }
    return out;
  };

  const outlineWorld = style.roadOutlineStyle.widthPx / zoom;
  const lines: { color: string; shape: { x: number; y: number }[] | undefined }[] = [];
  for (const kind of ROAD_SHAPE_ORDER) {
    for (const id of roadIds) {
      const road = byId.get(id);
      if (road === undefined || road.kind !== kind || !map.usableRoadIds.has(id)) continue;
      const s = segmentOf(map, id);
      if (s === undefined) continue;
      if (!Number.isFinite(road.width) || road.width <= 0) {
        if (pass === "fills") notices.push(notice(`The road "${id}" has a width that must be greater than 0, so it was not drawn.`));
        continue;
      }
      const length = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      if (!(length > 0)) continue;
      const ends: [number, number] = raised ? roadEndElevations(map, id) : [0, 0];
      const heights: [number, number] = drop === 0 ? ends : [Math.max(0, ends[0] - drop), Math.max(0, ends[1] - drop)];
      const reach = road.width * ROAD_SHAPE_REACH;
      const dash = style.roadLineStyles[kind].dash;
      // Zoomed far out a main road keeps a least width on the screen, and a side road that has
      // become a fine line loses its outline (see MAIN_MIN_WIDTH_PX in road-batching.ts).
      const wide = kind === "main" ? Math.max(road.width, MAIN_MIN_WIDTH_PX / zoom) : road.width;
      if (pass === "outlines") {
        if (dash !== undefined && dash.length >= 2) continue;
        if (kind === "side" && road.width * zoom < SIDE_OUTLINE_MIN_WIDTH_PX) continue;
        put(style.roadOutlineColor, stretch(s, length, -reach, length + reach, (wide + outlineWorld) / 2, heights));
        continue;
      }
      const color = style.roadColors[kind];
      if (dash !== undefined && dash.length >= 2 && dash[0]! > 0) {
        // Dashes of the style's lengths (CSS pixels at the camera's zoom), from the road's start.
        const on = dash[0]! / zoom;
        const off = Math.max(0, dash[1]!) / zoom;
        for (let at = 0; at < length; at += on + off) put(color, stretch(s, length, at, Math.min(length, at + on), road.width / 2, heights));
      } else {
        put(color, stretch(s, length, -reach, length + reach, wide / 2, heights));
      }
      if (typeof road.centerLine === "string" && road.centerLine !== "") {
        const half = Math.max(0.5 / zoom, (road.width * CENTER_LINE_SHARE) / 2);
        lines.push({ color: road.centerLine, shape: stretch(s, length, -half, length + half, half, heights) });
      }
    }
  }
  const fillGroups = (): void => {
    for (const [color, shapes] of groups) {
      canvas.beginPath();
      for (const shape of shapes) traceSameWay(canvas, shape);
      canvas.setFillColor(color);
      canvas.fill();
    }
    groups.clear();
  };
  fillGroups();
  // Centre lines lie on every road fill.
  for (const line of lines) put(line.color, line.shape);
  fillGroups();
  return notices;
}

/** The order the kinds are drawn in: a wider, more important road lies on a lesser one where they meet. */
const ROAD_SHAPE_ORDER = ["footpath", "corridor", "side", "main"] as const;

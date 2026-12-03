// Ground layers of the Tilted_View under the Perspective_Projection: the ground
// fill, blocked areas, flat props, route line and markers. Each is drawn point
// by point in screen space (CSS pixels): the caller has set the identity
// transform on the canvas. World geometry is clipped at the near clip and at
// the far depth (the Far_Edge side) before it is projected, so no point is
// divided by a depth near 0 or a negative depth. Ground clipped away lies
// outside the Viewport and gives no Notice. A prop with a footprint corner
// under the near clip is not drawn and gets one Notice naming the prop.
//
// The projection is `projectTilted`.

import type { BlockedAreaData, EngineMap, GroundAreaData, Position, PropData, PlaceData, Route } from "../types.js";
import { elevationAt, hasElevation, roadElevationAt } from "./elevation.js";
import { validateCamera, type Camera, type Point } from "./camera.js";
import type { CanvasInterface } from "./canvas-interface.js";
import { pictureRefOfKind } from "./image-lookup.js";
import { fillPlaceIcon, ICON_BADGE_RADIUS_PX, isPlaceIcon } from "./place-icons.js";
import {
  PLAYER_MARKER_DEFAULT_PX,
  PLAYER_MARKER_MAX_PX,
  PLAYER_MARKER_MIN_PX,
  ROUTE_LINE_MAX_WIDTH_PX,
  ROUTE_LINE_MIN_WIDTH_PX,
  validatePosition,
  validateRoute,
} from "./layers-route.js";
import { vehicleGeometry, type PlayerMarker } from "./player-marker.js";
import type { LineStyle, ResolvedStyle } from "./style.js";
import {
  depthOf,
  eyeGroundPoint,
  focalDistanceFor,
  groundLens,
  NEAR_CLIP_FRACTION,
  projectTilted,
  type GroundLens,
  tiltedFootprint,
  validateFocalDistance,
  validateTilt,
} from "./tilted-projection.js";
import { isViewError, notice, type Notice, type ViewError } from "./view-errors.js";

/** Ground farther than this share of the Focal_Distance (by depth) is clipped. */
export const FAR_CLIP_FRACTION = 2.2;

/** The clip lies this much (relative) inside the near clip so that a clipped point still projects. */
const NEAR_CLIP_MARGIN = 1e-9;
/** Destination marker radius, place marker radius and marker outline widths, in CSS pixels. */
const DESTINATION_RADIUS_PX = 7;
const PLACE_MARKER_RADIUS_PX = 5;
/** Sides of the polygon that stands for a circle. */
const CIRCLE_SIDES = 16;

/** What the ground layers need to project: the camera, the tilt and the lens. */
export interface TiltedGroundView {
  camera: Camera;
  tiltAngleDegrees: number;
  /** In CSS pixels; the default rule of `focalDistanceFor` when absent. */
  focalDistancePx?: number;
}

interface Frame {
  view: TiltedGroundView;
  f: number;
  /** The projection with its checks made once; every point of the frame goes through it. */
  lens: GroundLens;
  /** Forward offset (CSS pixels, up the screen) of the near and far clip. */
  gNear: number;
  gFar: number;
}

/** A world point with its forward offset. */
interface DepthPoint extends Point {
  g: number;
}

function makeFrame(view: TiltedGroundView): Frame | ViewError {
  const cameraError = validateCamera(view.camera);
  if (cameraError) return cameraError;
  const tiltError = validateTilt(view.tiltAngleDegrees);
  if (tiltError) return tiltError;
  const f =
    view.focalDistancePx === undefined
      ? focalDistanceFor(view.tiltAngleDegrees, view.camera.viewportHeight)
      : view.focalDistancePx;
  if (isViewError(f)) return f;
  if (view.focalDistancePx !== undefined) {
    const focalError = validateFocalDistance(f, view.tiltAngleDegrees, view.camera.viewportHeight);
    if (focalError) return focalError;
  }
  const cos = Math.cos((view.tiltAngleDegrees * Math.PI) / 180);
  const lens = groundLens(view.camera, view.tiltAngleDegrees, f);
  if (isViewError(lens)) return lens;
  return {
    view,
    f,
    lens,
    gNear: (f * NEAR_CLIP_FRACTION * (1 + NEAR_CLIP_MARGIN) - f) / cos,
    gFar: (f * FAR_CLIP_FRACTION - f) / cos,
  };
}

function depthPoints(frame: Frame, points: readonly Point[]): DepthPoint[] | undefined {
  const result: DepthPoint[] = [];
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return undefined;
    result.push({ x: p.x, y: p.y, g: frame.lens.depth(p.x, p.y) });
  }
  return result;
}

function cross(a: DepthPoint, b: DepthPoint, g: number): DepthPoint {
  const t = (g - a.g) / (b.g - a.g);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, g };
}

/** One Sutherland-Hodgman pass against `g >= bound` (keepAbove) or `g <= bound`. */
function clipPass(points: DepthPoint[], bound: number, keepAbove: boolean): DepthPoint[] {
  const inside = (p: DepthPoint): boolean => (keepAbove ? p.g >= bound : p.g <= bound);
  const out: DepthPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const cur = points[i]!;
    const prev = points[(i + points.length - 1) % points.length]!;
    if (inside(cur)) {
      if (!inside(prev)) out.push(cross(prev, cur, bound));
      out.push(cur);
    } else if (inside(prev)) {
      out.push(cross(prev, cur, bound));
    }
  }
  return out;
}

function clipPolygon(frame: Frame, points: DepthPoint[]): DepthPoint[] {
  const near = clipPass(points, frame.gNear, true);
  if (near.length === 0) return near;
  return clipPass(near, frame.gFar, false);
}

/** The part of a segment between the near and far clip, or undefined when none. */
function clipSegment(
  frame: Frame,
  a: DepthPoint,
  b: DepthPoint,
): [DepthPoint, DepthPoint] | undefined {
  let start = a;
  let end = b;
  if (start.g < frame.gNear && end.g < frame.gNear) return undefined;
  if (start.g > frame.gFar && end.g > frame.gFar) return undefined;
  if (start.g < frame.gNear) start = cross(start, end, frame.gNear);
  else if (end.g < frame.gNear) end = cross(start, end, frame.gNear);
  if (start.g > frame.gFar) start = cross(start, end, frame.gFar);
  else if (end.g > frame.gFar) end = cross(start, end, frame.gFar);
  return [start, end];
}

/** Projects a clipped world point; undefined when the result is not a finite point. */
function project(frame: Frame, p: Point, height = 0): Point | undefined {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(height)) return undefined;
  return frame.lens.project(p.x, p.y, height);
}

function projectAll(frame: Frame, points: readonly Point[]): Point[] | undefined {
  const result: Point[] = [];
  for (const p of points) {
    const s = project(frame, p);
    if (s === undefined) return undefined;
    result.push(s);
  }
  return result;
}

function tracePolygon(canvas: CanvasInterface, points: readonly Point[]): void {
  canvas.beginPath();
  canvas.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) canvas.lineTo(points[i]!.x, points[i]!.y);
  canvas.closePath();
}

function applyLine(canvas: CanvasInterface, line: LineStyle): void {
  canvas.setLineWidth(line.widthPx);
  canvas.setLineDash(line.dash === undefined ? [] : line.dash.slice());
  canvas.setLineJoin("round");
  canvas.setLineCap("round");
}

function frameNotice(error: ViewError, what: string): Notice {
  return notice(`${error.message} ${what} was not drawn.`);
}

/**
 * The world polygon clipped to the depth range and projected, or undefined
 * when nothing of it lies in range. `tooNear` is true when a corner is nearer
 * than the near clip.
 */
function clippedScreenPolygon(
  frame: Frame,
  world: readonly Point[],
): { screen: Point[] | undefined; tooNear: boolean } {
  // Most polygons lie wholly between the near and the far clip. Those need no clipping: their
  // points are projected as they are, which is what the two clip passes would hand on.
  let inRange = world.length >= 3;
  for (const p of world) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return { screen: undefined, tooNear: false };
    const g = frame.lens.depth(p.x, p.y);
    if (!(g >= frame.gNear && g <= frame.gFar)) {
      inRange = false;
      break;
    }
  }
  if (inRange) {
    const screen: Point[] = [];
    for (const p of world) {
      const s = frame.lens.project(p.x, p.y, 0);
      if (s === undefined) return { screen: undefined, tooNear: false };
      screen.push(s);
    }
    return { screen, tooNear: false };
  }
  const withDepth = depthPoints(frame, world);
  if (withDepth === undefined) return { screen: undefined, tooNear: false };
  const tooNear = withDepth.some((p) => p.g < frame.gNear);
  const clipped = clipPolygon(frame, withDepth);
  if (clipped.length < 3) return { screen: undefined, tooNear };
  return { screen: projectAll(frame, clipped), tooNear };
}

/**
 * A world polygon clipped to the depth range and projected to screen points,
 * with the Focal_Distance in use. `screen` is undefined when nothing of the
 * polygon lies in range; `tooNear` is true when a corner is nearer than the
 * near clip. A view that cannot project returns a ViewError.
 */
export function projectGroundPolygon(
  world: readonly Point[],
  view: TiltedGroundView,
): { screen: Point[] | undefined; tooNear: boolean; focalDistancePx: number } | ViewError {
  const frame = makeFrame(view);
  if (isViewError(frame)) return frame;
  return { ...clippedScreenPolygon(frame, world), focalDistancePx: frame.f };
}

/**
 * A function that clips and projects world polygons on the ground for one
 * view, made once for many polygons; undefined for a polygon wholly out of
 * range. A view that cannot project returns a ViewError.
 */
export function groundProjector(view: TiltedGroundView): ((world: readonly Point[]) => Point[] | undefined) | ViewError {
  const frame = makeFrame(view);
  if (isViewError(frame)) return frame;
  return (world) => clippedScreenPolygon(frame, world).screen;
}

/** Fills the ground under the whole Viewport with the ground colour. */
export function drawTiltedGround(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  view: TiltedGroundView,
): Notice[] {
  const frame = makeFrame(view);
  if (isViewError(frame)) return [frameNotice(frame, "The ground")];
  const footprint = tiltedFootprint(view.camera, view.tiltAngleDegrees, frame.f);
  if (isViewError(footprint)) return [frameNotice(footprint, "The ground")];
  const { screen } = clippedScreenPolygon(frame, footprint);
  if (screen === undefined) return [notice("The ground could not be placed on the screen, so it was not drawn.")];
  canvas.setFillColor(style.groundColor);
  tracePolygon(canvas, screen);
  canvas.fill();
  return [];
}

interface AreaBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The box of each ground area's outline, worked out once per outline. */
const areaBoxes = new WeakMap<readonly Point[], AreaBox>();

/** The box around some points; a point that is not finite makes the box not finite. */
function boxOf(points: readonly Point[]): AreaBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return { minX: NaN, minY: NaN, maxX: NaN, maxY: NaN };
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Fills each ground area clipped and projected, in its own colour, in list
 * order, with no outline. An area that cannot be drawn is left out without a
 * Notice: it is decoration.
 */
export function drawTiltedGroundAreas(
  canvas: CanvasInterface,
  areas: readonly GroundAreaData[] | undefined,
  view: TiltedGroundView,
): void {
  if (areas === undefined || areas.length === 0) return;
  const frame = makeFrame(view);
  if (isViewError(frame)) return;
  // The box around the ground the view can see: an area wholly outside it is skipped unprojected.
  const footprint = tiltedFootprint(view.camera, view.tiltAngleDegrees, frame.f);
  const seen = isViewError(footprint) ? undefined : boxOf(footprint);
  for (const area of areas) {
    const points = area.polygon;
    if (!Array.isArray(points) || points.length < 3) continue;
    if (typeof area.color !== "string" || area.color === "") continue;
    let box = areaBoxes.get(points);
    if (box === undefined) {
      box = boxOf(points);
      areaBoxes.set(points, box);
    }
    if (![box.minX, box.minY, box.maxX, box.maxY].every(Number.isFinite)) continue;
    if (seen !== undefined && (box.minX > seen.maxX || box.maxX < seen.minX || box.minY > seen.maxY || box.maxY < seen.minY)) continue;
    const { screen } = clippedScreenPolygon(frame, points);
    if (screen === undefined) continue;
    tracePolygon(canvas, screen);
    canvas.setFillColor(area.color);
    canvas.fill();
  }
}

/** Draws each blocked area clipped and projected, in the colour of its kind, with an outline. */
export function drawTiltedBlockedAreas(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  areas: readonly BlockedAreaData[],
  view: TiltedGroundView,
): Notice[] {
  const frame = makeFrame(view);
  if (isViewError(frame)) return [frameNotice(frame, "The blocked areas")];
  const notices: Notice[] = [];
  for (const area of areas) {
    const points = area.polygon;
    if (!Array.isArray(points) || points.length < 3) {
      notices.push(
        notice(
          `The blocked area "${area.id}" has too few points; a polygon needs at least 3 points, so it was not drawn.`,
        ),
      );
      continue;
    }
    if (!points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) {
      notices.push(
        notice(`The blocked area "${area.id}" has a point that is not finite, so it was not drawn.`),
      );
      continue;
    }
    const { screen } = clippedScreenPolygon(frame, points);
    if (screen === undefined) continue;
    tracePolygon(canvas, screen);
    canvas.setFillColor(style.blockedAreaColors[area.kind] ?? style.propColor);
    canvas.fill();
    canvas.setStrokeColor(style.roadOutlineColor);
    applyLine(canvas, style.blockedAreaOutlineStyle);
    canvas.stroke();
  }
  return notices;
}

/** The four ground corners of a prop's footprint, turned by its rotation about its centre. */
export function propFootprintCorners(prop: PropData): Point[] {
  const r = (prop.rotationDegrees * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const hw = prop.width / 2;
  const hh = prop.height / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([lx, ly]) => ({
    x: prop.x + lx! * cos - ly! * sin,
    y: prop.y + lx! * sin + ly! * cos,
  }));
}

/**
 * True when a footprint corner of the prop is nearer than the near clip. Such a
 * prop is not drawn. Returns false for a prop or view that cannot be placed.
 */
export function footprintUnderNearClip(prop: PropData, view: TiltedGroundView): boolean {
  const frame = makeFrame(view);
  if (isViewError(frame)) return false;
  const corners = depthPoints(frame, propFootprintCorners(prop));
  return corners !== undefined && corners.some((p) => p.g < frame.gNear);
}

/** The Notice for a prop that is under the near clip. */
export function nearClipPropNotice(propId: string): Notice {
  return notice(`The prop "${propId}" is too near the viewer to be placed on the screen, so it was not drawn.`);
}

const ROUND_KINDS = new Set(["tree", "bush"]);
const DIAMOND_KINDS = new Set(["marker", "pin"]);

function propBadField(prop: PropData): string | undefined {
  if (!Number.isFinite(prop.width) || prop.width <= 0) return "width";
  if (!Number.isFinite(prop.height) || prop.height <= 0) return "height";
  if (!Number.isFinite(prop.rotationDegrees)) return "rotation";
  if (!Number.isFinite(prop.x) || !Number.isFinite(prop.y)) return "position";
  return undefined;
}

/** The Notice for a prop with a width, height, rotation or position that cannot be drawn. */
export function badPropNotice(prop: PropData): Notice | undefined {
  const bad = propBadField(prop);
  if (bad === undefined) return undefined;
  const rule = bad === "width" || bad === "height" ? "must be a finite number above 0" : "must be finite";
  return notice(`The prop "${prop.id}" has a ${bad} that ${rule}, so it was not drawn.`);
}

/** The world outline of a flat prop: a rectangle, a diamond or a circle by kind. */
function propOutline(prop: PropData): Point[] {
  const r = (prop.rotationDegrees * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const at = (lx: number, ly: number): Point => ({
    x: prop.x + lx * cos - ly * sin,
    y: prop.y + lx * sin + ly * cos,
  });
  const hw = prop.width / 2;
  const hh = prop.height / 2;
  if (ROUND_KINDS.has(prop.kind)) {
    const radius = Math.min(prop.width, prop.height) / 2;
    const points: Point[] = [];
    for (let i = 0; i < CIRCLE_SIDES; i++) {
      const a = (i / CIRCLE_SIDES) * Math.PI * 2;
      points.push(at(Math.cos(a) * radius, Math.sin(a) * radius));
    }
    return points;
  }
  if (DIAMOND_KINDS.has(prop.kind)) return [at(0, -hh), at(hw, 0), at(0, hh), at(-hw, 0)];
  return [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)];
}

/**
 * Draws props flat on the ground as plain shapes chosen by kind. A prop whose
 * kind is a picture reference is drawn as the same plain rectangle: the
 * placeholder. Drawing the picture itself and the missing-picture Notice belong
 * to the picture layer.
 */
export function drawTiltedFlatProps(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  props: readonly PropData[],
  view: TiltedGroundView,
): Notice[] {
  const frame = makeFrame(view);
  if (isViewError(frame)) return [frameNotice(frame, "The props")];
  const notices: Notice[] = [];
  for (const prop of props) {
    const bad = propBadField(prop);
    if (bad !== undefined) {
      const rule = bad === "width" || bad === "height" ? "must be a finite number above 0" : "must be finite";
      notices.push(notice(`The prop "${prop.id}" has a ${bad} that ${rule}, so it was not drawn.`));
      continue;
    }
    const corners = depthPoints(frame, propFootprintCorners(prop));
    if (corners === undefined) continue;
    if (corners.some((p) => p.g < frame.gNear)) {
      notices.push(nearClipPropNotice(prop.id));
      continue;
    }
    const outline =
      pictureRefOfKind(prop.kind) !== undefined
        ? propFootprintCorners(prop)
        : propOutline(prop);
    const { screen } = clippedScreenPolygon(frame, outline);
    if (screen === undefined) continue;
    tracePolygon(canvas, screen);
    canvas.setFillColor(prop.color ?? style.propColor);
    canvas.fill();
    canvas.setStrokeColor(style.roadOutlineColor);
    applyLine(canvas, style.propOutlineStyle);
    canvas.stroke();
  }
  return notices;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** A clipped point of a route part projected at the road's height there. */
function projectOnRoad(frame: Frame, map: EngineMap, roadId: string, p: Point): Point | undefined {
  const s = projectTilted(p, roadElevationAt(map, roadId, p), frame.view.tiltAngleDegrees, frame.view.camera, frame.f);
  if (isViewError(s) || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return undefined;
  return s;
}

/**
 * The clipped, projected pieces of the route, each a run of connected screen
 * points. With a map that has raised roads the route lies on them.
 */
function routeRuns(frame: Frame, route: Route, map?: EngineMap): Point[][] {
  const raised = map !== undefined && hasElevation(map);
  const runs: Point[][] = [];
  let current: Point[] | undefined;
  let lastEnd: Point | undefined;
  for (const part of route.parts) {
    const pair = depthPoints(frame, [part.start, part.end]);
    const clipped = pair === undefined ? undefined : clipSegment(frame, pair[0]!, pair[1]!);
    const place = (p: Point): Point | undefined =>
      raised ? projectOnRoad(frame, map, part.roadId, p) : project(frame, p);
    const a = clipped === undefined ? undefined : place(clipped[0]);
    const b = clipped === undefined ? undefined : place(clipped[1]);
    if (a === undefined || b === undefined) {
      current = undefined;
      lastEnd = undefined;
      continue;
    }
    const joined =
      current !== undefined &&
      lastEnd !== undefined &&
      Math.abs(lastEnd.x - a.x) < 1e-9 &&
      Math.abs(lastEnd.y - a.y) < 1e-9;
    if (!joined) {
      current = [a];
      runs.push(current);
    }
    current!.push(b);
    lastEnd = b;
  }
  return runs;
}

function traceRuns(canvas: CanvasInterface, runs: readonly Point[][]): void {
  canvas.beginPath();
  for (const run of runs) {
    canvas.moveTo(run[0]!.x, run[0]!.y);
    for (let i = 1; i < run.length; i++) canvas.lineTo(run[i]!.x, run[i]!.y);
  }
}

/**
 * Draws the remaining route as a line of constant screen width: an outline
 * stroke below, a fill stroke above. Parts beyond the clips are cut away.
 */
export function drawTiltedRouteLine(
  canvas: CanvasInterface,
  remaining: Route | undefined,
  style: ResolvedStyle,
  view: TiltedGroundView,
  map?: EngineMap,
): Notice[] {
  if (remaining === undefined || remaining.parts.length === 0) return [];
  const frame = makeFrame(view);
  if (isViewError(frame)) return [frameNotice(frame, "The route")];
  const bad = validateRoute(remaining);
  if (bad !== undefined) return [bad];
  const runs = routeRuns(frame, remaining, map);
  if (runs.length === 0) return [];
  const fillPx = clamp(style.routeLineStyle.widthPx, ROUTE_LINE_MIN_WIDTH_PX, ROUTE_LINE_MAX_WIDTH_PX);
  const outlinePx = fillPx + 2 * style.routeLineOutlineStyle.widthPx;
  canvas.setLineJoin("round");
  canvas.setLineCap("round");
  canvas.setLineDash([]);
  canvas.setStrokeColor(style.routeLineOutlineColor);
  canvas.setLineWidth(outlinePx);
  traceRuns(canvas, runs);
  canvas.stroke();
  canvas.setStrokeColor(style.routeLineColor);
  canvas.setLineWidth(fillPx);
  traceRuns(canvas, runs);
  canvas.stroke();
  return [];
}

/** The screen point of a world point inside the depth range, or undefined. */
function projectInRange(frame: Frame, p: Point, height = 0): Point | undefined {
  const d = depthPoints(frame, [p]);
  if (d === undefined) return undefined;
  const g = d[0]!.g;
  if (g < frame.gNear || g > frame.gFar) return undefined;
  return project(frame, p, height);
}

/**
 * Draws the destination marker at the end of the remaining route; nothing
 * without a route. With the `map` the marker stands at the height of the
 * road the route ends on, so it sits on a bridge deck, not under it.
 */
export function drawTiltedDestinationMarker(
  canvas: CanvasInterface,
  remaining: Route | undefined,
  style: ResolvedStyle,
  view: TiltedGroundView,
  map?: EngineMap,
): Notice[] {
  if (remaining === undefined || remaining.parts.length === 0) return [];
  const frame = makeFrame(view);
  if (isViewError(frame)) return [frameNotice(frame, "The destination marker")];
  const bad = validateRoute(remaining);
  if (bad !== undefined) return [bad];
  const last = remaining.parts[remaining.parts.length - 1]!;
  const end = last.end;
  const s = projectInRange(frame, end, map === undefined ? 0 : roadElevationAt(map, last.roadId, end));
  if (s === undefined) return [];
  canvas.setFillColor(style.destinationMarkerColor);
  canvas.setStrokeColor(style.routeLineOutlineColor);
  canvas.setLineWidth(2);
  canvas.setLineDash([]);
  canvas.beginPath();
  canvas.arc(s.x, s.y, DESTINATION_RADIUS_PX, 0, Math.PI * 2);
  canvas.fill();
  canvas.stroke();
  return [];
}

/**
 * Draws the player marker: a pointer triangle whose tip shows the heading,
 * `sizePx` across at the player (kept between 10 and 24 CSS pixels).
 */
export function drawTiltedPlayerMarker(
  canvas: CanvasInterface,
  position: Position,
  style: ResolvedStyle,
  view: TiltedGroundView,
  sizePx: number = PLAYER_MARKER_DEFAULT_PX,
  marker: PlayerMarker = "arrow",
  liftWorldUnits = 0,
): Notice[] {
  const frame = makeFrame(view);
  if (isViewError(frame)) return [frameNotice(frame, "The player marker")];
  const bad = validatePosition(position);
  if (bad !== undefined) return [notice(bad.message)];
  const size =
    clamp(
      Number.isFinite(sizePx) ? sizePx : PLAYER_MARKER_DEFAULT_PX,
      PLAYER_MARKER_MIN_PX,
      PLAYER_MARKER_MAX_PX,
    ) / view.camera.zoom;
  if (marker === "vehicle") return drawTiltedVehicle(canvas, position, style, view, size, liftWorldUnits);
  const heading = (position.headingDegrees * Math.PI) / 180;
  const ux = Math.cos(heading);
  const uy = Math.sin(heading);
  const half = size / 2;
  const world: Point[] = [
    { x: position.x + ux * half, y: position.y + uy * half },
    { x: position.x - ux * half - uy * half * 0.8, y: position.y - uy * half + ux * half * 0.8 },
    { x: position.x - ux * half + uy * half * 0.8, y: position.y - uy * half - ux * half * 0.8 },
  ];
  const { screen, tooNear } = clippedScreenPolygon(frame, world);
  if (screen === undefined) {
    return tooNear
      ? [notice("The player marker is too near the viewer to be placed on the screen, so it was not drawn.")]
      : [];
  }
  canvas.setFillColor(style.playerMarkerColor);
  canvas.setStrokeColor(style.routeLineOutlineColor);
  canvas.setLineWidth(1.5);
  canvas.setLineDash([]);
  canvas.setLineJoin("round");
  tracePolygon(canvas, screen);
  canvas.fill();
  canvas.stroke();
  return [];
}

/** The raised height of the vehicle marker, as a share of its length. */
const VEHICLE_HEIGHT_SHARE = 0.35;
/** Line segments per rounded corner of the vehicle body. */
const VEHICLE_CORNER_STEPS = 4;

/**
 * The "vehicle" marker in the tilted view: a small raised rounded body with
 * the side faces that look towards the eye (farther first), a top face and a
 * wedge on the front of the top face, turned to the heading. Nothing is drawn,
 * and one Notice says so, when a corner is too near the viewer to be placed.
 */
function drawTiltedVehicle(
  canvas: CanvasInterface,
  position: Position,
  style: ResolvedStyle,
  view: TiltedGroundView,
  size: number,
  ground = 0,
): Notice[] {
  const tooNear = [notice("The player marker is too near the viewer to be placed on the screen, so it was not drawn.")];
  const g = vehicleGeometry(position.x, position.y, position.headingDegrees, size);
  const body: Point[] = [];
  for (const corner of g.corners) {
    for (let k = 0; k <= VEHICLE_CORNER_STEPS; k++) {
      const angle = corner.startRadians + ((Math.PI / 2) * k) / VEHICLE_CORNER_STEPS;
      body.push({
        x: corner.centre.x + Math.cos(angle) * g.cornerRadius,
        y: corner.centre.y + Math.sin(angle) * g.cornerRadius,
      });
    }
  }
  const lift = size * VEHICLE_HEIGHT_SHARE;
  const { camera, tiltAngleDegrees, focalDistancePx } = view;
  const lens = (p: Point, h: number): Point | undefined => {
    const s = projectTilted(p, h, tiltAngleDegrees, camera, focalDistancePx);
    return isViewError(s) || !Number.isFinite(s.x) || !Number.isFinite(s.y) ? undefined : s;
  };
  const base: Point[] = [];
  const top: Point[] = [];
  for (const p of body) {
    const b = lens(p, ground);
    const t = lens(p, ground + lift);
    if (b === undefined || t === undefined) return tooNear;
    base.push(b);
    top.push(t);
  }
  const wedge = g.wedge.map((p) => lens(p, ground + lift));
  if (wedge.some((p) => p === undefined)) return tooNear;
  const eye = eyeGroundPoint(camera, tiltAngleDegrees, focalDistancePx);
  if (isViewError(eye)) return [frameNotice(eye, "The player marker")];

  // The outward side of an edge follows from the sign of the body's area.
  let area = 0;
  for (let i = 0; i < body.length; i++) {
    const a = body[i]!;
    const b = body[(i + 1) % body.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  const side = area >= 0 ? 1 : -1;
  const faces: { index: number; depth: number }[] = [];
  for (let i = 0; i < body.length; i++) {
    const a = body[i]!;
    const b = body[(i + 1) % body.length]!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (side * (b.y - a.y) * (eye.x - mid.x) - side * (b.x - a.x) * (eye.y - mid.y) > 0) {
      const depth = depthOf(mid, camera);
      faces.push({ index: i, depth: typeof depth === "number" ? depth : 0 });
    }
  }
  faces.sort((a, b) => a.depth - b.depth);

  canvas.setStrokeColor(style.routeLineOutlineColor);
  canvas.setLineWidth(1.5);
  canvas.setLineDash([]);
  canvas.setLineJoin("round");
  canvas.setFillColor(style.raisedBlockSideColor);
  for (const face of faces) {
    const j = (face.index + 1) % body.length;
    tracePolygon(canvas, [base[face.index]!, base[j]!, top[j]!, top[face.index]!]);
    canvas.fill();
    canvas.stroke();
  }
  canvas.setFillColor(style.playerMarkerColor);
  tracePolygon(canvas, top);
  canvas.fill();
  canvas.stroke();
  canvas.setFillColor(style.routeLineOutlineColor);
  tracePolygon(canvas, wedge as Point[]);
  canvas.fill();
  return [];
}

/**
 * Draws one round marker per place that lies inside the depth range. With
 * the `map` a place that lies on a raised road stands at the road's height.
 */
export function drawTiltedPlaceMarkers(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  places: readonly PlaceData[],
  view: TiltedGroundView,
  map?: EngineMap,
): Notice[] {
  const frame = makeFrame(view);
  if (isViewError(frame)) return [frameNotice(frame, "The place markers")];
  const notices: Notice[] = [];
  canvas.setFillColor(style.placeLabelTextColor);
  canvas.setStrokeColor(style.placeLabelBackgroundColor);
  canvas.setLineWidth(1.5);
  canvas.setLineDash([]);
  for (const place of places) {
    if (!Number.isFinite(place.x) || !Number.isFinite(place.y)) {
      notices.push(
        notice(`The place "${place.id}" has a position that is not finite, so it was not drawn.`),
      );
      continue;
    }
    const s = projectInRange(frame, place, map === undefined ? 0 : elevationAt(map, place));
    if (s === undefined) continue;
    if (isPlaceIcon(place.icon)) {
      canvas.setFillColor(place.color ?? style.placeLabelTextColor);
      canvas.beginPath();
      canvas.arc(s.x, s.y, ICON_BADGE_RADIUS_PX, 0, Math.PI * 2);
      canvas.fill();
      canvas.stroke();
      canvas.setFillColor(style.placeLabelBackgroundColor);
      fillPlaceIcon(canvas, place.icon, s.x, s.y, ICON_BADGE_RADIUS_PX);
      canvas.setFillColor(style.placeLabelTextColor);
      continue;
    }
    canvas.beginPath();
    canvas.arc(s.x, s.y, PLACE_MARKER_RADIUS_PX, 0, Math.PI * 2);
    canvas.fill();
    canvas.stroke();
  }
  return notices;
}

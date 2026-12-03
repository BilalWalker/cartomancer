// Block_Drawing: the one shared drawing code for raised blocks (buildings and
// similar props) under the Perspective_Projection. Blocks are drawn farther
// before nearer; blocks that touch, or whose screen shapes overlap, are ordered
// by which side of a line between their footprints the projection centre lies
// on, and a wall completely covered by a touching block is not drawn. Each shows the side faces whose outward normal
// looks towards the eye (back faces are culled), the farther face first, then
// the top face.
// The detail options (windows, roof rim, shadow) are all off by default; each
// adds drawing calls only when it is on. No browser code.

import type { PropData } from "../types.js";
import { screenToWorld, type Camera, type Point } from "./camera.js";
import type { CanvasInterface } from "./canvas-interface.js";
import type { ResolvedStyle } from "./style.js";
import {
  footprintUnderNearClip,
  nearClipPropNotice,
  propFootprintCorners,
  type TiltedGroundView,
} from "./tilted-ground.js";
import { depthOf, eyeGroundPoint, focalDistanceFor, projectTilted, sortByDepth, unprojectTilted } from "./tilted-projection.js";
import { isViewError, notice, type Notice, type ViewError } from "./view-errors.js";

/**
 * The detail options of the raised-block look. `windows`, `roofRim` and
 * `shadow` add detail and default to false; `outline` defaults to true.
 */
export interface BlockDetailOptions {
  /** Rows of small marks on the side faces. */
  windows?: boolean;
  /** A rim inset from the edge of the roof. */
  roofRim?: boolean;
  /** A shadow on the ground behind each block. */
  shadow?: boolean;
  /**
   * The thin line around every wall and roof. On by default; `false` leaves
   * it off, which draws a town of many blocks with far fewer strokes. The
   * walls and the roof then need colours that differ.
   */
  outline?: boolean;
  /**
   * How a tilted view draws the roads. Off by default: each road is a run of
   * straight strokes, whose width steps with depth. `true` draws each road as
   * one exact shape (its two edges projected), with smooth edges at any zoom.
   */
  roadShapes?: boolean;
  /**
   * Walls lit by the sun. Off by default: every wall of a block has the same
   * colour. `true` makes a wall lighter the more it faces the sun and darker
   * the more it faces away. The sun stands in the north-west like the one
   * that casts the shadows, a little more to the west (`SUN_DIRECTION`), so
   * that the four sides of a building on a north-south grid all differ. Only colours written as `#rgb` or
   * `#rrggbb` are shaded; any other colour is drawn as it is.
   */
  shading?: boolean;
  /**
   * Pitched roofs. Off by default: every block has a flat roof. `true` gives
   * each block of the kind "house" with a four-cornered footprint a gabled
   * roof: a ridge along its longer side, two slopes in shades of the roof
   * colour and a gable in the wall colour at each end. Other kinds keep a
   * flat roof.
   */
  roofs?: boolean;
  /**
   * Facades for the graphics card drawing (option `renderer` "webgl"). Off
   * by default. `true` gives each block more than plain faces: walls darker
   * towards the ground, a row of glass panes on each floor of each wall
   * long enough for one, a rim round each flat roof, small boxes on the
   * large roofs of tall blocks, and a narrower top on tall wide blocks.
   * Canvas 2D drawing does not use it, so a machine
   * without a graphics card draws no more than before.
   */
  facades?: boolean;
  /**
   * Standing trees for the graphics card drawing (option `renderer`
   * "webgl"). Off by default. `true` makes every prop of the kind "tree" or
   * "bush" a trunk and a rounded crown lit by the sun, as high as about one
   * and a third times its width. Canvas 2D drawing does not use it: there
   * the prop stays a flat circle.
   */
  trees?: boolean;
  /**
   * Standing hills for the graphics card drawing (option `renderer`
   * "webgl"). Off by default. `true` raises every blocked area of the kind
   * "mountain" into a rounded hill on its outline, lit by the sun, from a
   * grey-green foot to pale rock and snow at the top. Canvas 2D drawing does
   * not use it.
   */
  hills?: boolean;
}

/** The detail options with every field present; what `drawRaisedBlocks` takes. */
export interface ResolvedBlockDetail {
  windows: boolean;
  roofRim: boolean;
  shadow: boolean;
  /** Present, and false, only when the caller turned the outline off. */
  outline?: false;
  /** Present, and true, only when the caller asked for roads as exact shapes. */
  roadShapes?: true;
  /** Present, and true, only when the caller asked for walls lit by the sun. */
  shading?: true;
  /** Present, and true, only when the caller asked for pitched roofs on houses. */
  roofs?: true;
  /** Present, and true, only when the caller asked for facades on the graphics card. */
  facades?: true;
  /** Present, and true, only when the caller asked for standing trees on the graphics card. */
  trees?: true;
  /** Present, and true, only when the caller asked for standing hills on the graphics card. */
  hills?: true;
}

export const DEFAULT_BLOCK_DETAIL: ResolvedBlockDetail = { windows: false, roofRim: false, shadow: false };

/** Fills in absent fields with false; the outline stays on unless it is `false`. */
export function resolveBlockDetail(options: BlockDetailOptions | undefined): ResolvedBlockDetail {
  const resolved: ResolvedBlockDetail = {
    windows: options?.windows === true,
    roofRim: options?.roofRim === true,
    shadow: options?.shadow === true,
  };
  if (options?.outline === false) resolved.outline = false;
  if (options?.roadShapes === true) resolved.roadShapes = true;
  if (options?.shading === true) resolved.shading = true;
  if (options?.roofs === true) resolved.roofs = true;
  if (options?.facades === true) resolved.facades = true;
  if (options?.trees === true) resolved.trees = true;
  if (options?.hills === true) resolved.hills = true;
  return resolved;
}

/**
 * A canonical string of the detail options for a cache key, for example
 * "w1r0s1", "w1r0s1o0" with the outline off, "w1r0s1p1" with roads as shapes,
 * "w1r0s1l1" with walls lit by the sun, "w1r0s1g1" with pitched roofs,
 * "w1r0s1f1" with facades, "w1r0s1t1" with standing trees, "w1r0s1h1" with standing hills.
 */
export function blockDetailKey(detail: ResolvedBlockDetail): string {
  return `w${detail.windows ? 1 : 0}r${detail.roofRim ? 1 : 0}s${detail.shadow ? 1 : 0}${detail.outline === false ? "o0" : ""}${detail.roadShapes === true ? "p1" : ""}${detail.shading === true ? "l1" : ""}${detail.roofs === true ? "g1" : ""}${detail.facades === true ? "f1" : ""}${detail.trees === true ? "t1" : ""}${detail.hills === true ? "h1" : ""}`;
}

/** One block ready to draw: the prop it came from, its ground point and its height. */
export interface RaisedBlock {
  id: string;
  ground: Point;
  prop: PropData;
  height: number;
}

/**
 * Draws the raised blocks, farther before nearer. Each block shows the side
 * faces whose outward normal looks towards the eye (back faces are culled),
 * the farther face first, then the top face. A block with a footprint corner
 * under the near clip is not drawn and one Notice names the prop.
 */
export function drawRaisedBlocks(
  canvas: CanvasInterface,
  blocks: readonly RaisedBlock[],
  view: TiltedGroundView,
  style: ResolvedStyle,
  detail: ResolvedBlockDetail,
): Notice[] {
  if (blocks.length === 0) return [];
  const { camera } = view;
  const tiltDegrees = view.tiltAngleDegrees;
  const ordered = sortByDepth(blocks, camera);
  if (isViewError(ordered)) return [notice(`${ordered.message} The raised blocks were not drawn.`)];
  const eye = eyeGroundPoint(camera, tiltDegrees);
  if (isViewError(eye)) return [notice(`${eye.message} The raised blocks were not drawn.`)];
  const centre = projectionCentre(camera, tiltDegrees);
  if (isViewError(centre)) return [notice(`${centre.message} The raised blocks were not drawn.`)];
  const footprints = ordered.map((block) => propFootprintCorners(block.prop));
  // Project every block first: the order needs the screen shapes.
  const placed: (Placed | "near-clip" | "off-screen")[] = ordered.map((block, index) => {
    if (footprintUnderNearClip(block.prop, view)) return "near-clip";
    const base: Point[] = [];
    const top: Point[] = [];
    for (const corner of footprints[index]!) {
      const b = projectTilted(corner, 0, tiltDegrees, camera);
      const t = projectTilted(corner, block.height, tiltDegrees, camera);
      if (isViewError(b) || isViewError(t)) return "off-screen";
      base.push(b);
      top.push(t);
    }
    return { base, top };
  });
  const hulls = placed.map((p) => (typeof p === "string" ? undefined : convexHull([...p.base, ...p.top])));
  const { order, touching } = orderBlocks(footprints, hulls, centre);
  const rank: number[] = new Array<number>(ordered.length).fill(0);
  order.forEach((sortedIndex, position) => {
    rank[sortedIndex] = position;
  });
  const notices: Notice[] = [];
  // One shadow pass for all blocks, before any wall or roof is drawn.
  if (detail.shadow) drawBlockShadows(canvas, blocks, view, style, detail);
  const outlined = detail.outline !== false;
  canvas.save();
  canvas.setStrokeColor(style.roadOutlineColor);
  canvas.setLineWidth(style.propOutlineStyle.widthPx);
  canvas.setLineDash([]);
  canvas.setLineJoin("round");
  for (const sortedIndex of order) {
    const block = ordered[sortedIndex]!;
    const shape = placed[sortedIndex]!;
    if (shape === "near-clip") {
      notices.push(nearClipPropNotice(block.id));
      continue;
    }
    if (shape === "off-screen") {
      notices.push(notice(`The prop "${block.id}" could not be placed on the screen, so it was not drawn.`));
      continue;
    }
    const corners = footprints[sortedIndex]!;
    const { base, top } = shape;
    const sideColor = block.prop.sideColor ?? style.raisedBlockSideColor;
    const lit = detail.shading === true ? wallLights(corners) : undefined;
    if (block.height > 0) {
      canvas.setFillColor(sideColor);
      // Only a touching block drawn later (and in view) can cover a wall.
      const neighbours: Cover[] = [];
      for (const k of touching.get(sortedIndex) ?? []) {
        if (rank[k]! > rank[sortedIndex]! && placed[k] !== "near-clip") {
          neighbours.push({ corners: footprints[k]!, height: ordered[k]!.height });
        }
      }
      for (const i of facesTowardsEye(corners, eye, camera)) {
        const j = (i + 1) % base.length;
        if (neighbours.length > 0 && faceHiddenByNeighbour(corners, i, block.height, neighbours)) continue;
        if (lit !== undefined) canvas.setFillColor(shadeColor(sideColor, lit[i]!));
        tracePolygon(canvas, [base[i]!, base[j]!, top[j]!, top[i]!]);
        canvas.fill();
        if (outlined) canvas.stroke();
        if (detail.windows && drawWindowRows(canvas, style, corners, i, base, top, block.height)) {
          canvas.setFillColor(sideColor);
        }
      }
    }
    const roofColor = block.prop.color ?? style.raisedBlockTopColor;
    if (detail.roofs === true && block.height > 0 && drawGabledRoof(canvas, block, corners, top, view, roofColor, sideColor, lit, outlined)) {
      continue;
    }
    canvas.setFillColor(roofColor);
    tracePolygon(canvas, top);
    canvas.fill();
    if (outlined) canvas.stroke();
    if (detail.roofRim) drawRoofRim(canvas, style, block, corners, top, view);
  }
  canvas.restore();
  return notices;
}

/** The kind of block that gets a pitched roof when `blockDetail.roofs` is on. */
export const PITCHED_ROOF_KIND = "house";

/** The ridge of a pitched roof stands this share of the shorter side above the walls. */
export const ROOF_RISE_SHARE = 0.38;

/** The ridge never stands higher above the walls than this, in world units. */
export const ROOF_RISE_MAX = 5;

/** How high the ridge of a pitched roof stands above the walls of a footprint with these four corners. */
export function roofRise(corners: readonly Point[]): number {
  if (corners.length !== 4) return 0;
  const a = Math.hypot(corners[1]!.x - corners[0]!.x, corners[1]!.y - corners[0]!.y);
  const b = Math.hypot(corners[2]!.x - corners[1]!.x, corners[2]!.y - corners[1]!.y);
  return Math.min(ROOF_RISE_MAX, Math.min(a, b) * ROOF_RISE_SHARE);
}

/**
 * Draws a gabled roof on a house with a four-cornered footprint: the ridge
 * runs along the longer side, half way between the two long walls. The two
 * slopes are filled in shades of the roof colour (the slope that faces the
 * sun lighter), the two gables in the wall colour, far faces first. Returns
 * false, and draws nothing, when the block is not such a house or a point
 * of the roof cannot be put on the screen; the caller then draws a flat roof.
 */
function drawGabledRoof(
  canvas: CanvasInterface,
  block: RaisedBlock,
  corners: readonly Point[],
  top: readonly Point[],
  view: TiltedGroundView,
  roofColor: string,
  wallColor: string,
  lit: readonly number[] | undefined,
  outlined: boolean,
): boolean {
  if (block.prop.kind !== PITCHED_ROOF_KIND || corners.length !== 4 || top.length !== 4) return false;
  const rise = roofRise(corners);
  if (!(rise > 0)) return false;
  const length = (i: number): number => Math.hypot(corners[(i + 1) % 4]!.x - corners[i]!.x, corners[(i + 1) % 4]!.y - corners[i]!.y);
  // `first` is a long side: the eaves are sides first and first + 2, the gables the other two.
  const first = length(0) >= length(1) ? 0 : 1;
  const at = (i: number): number => (first + i) % 4;
  const middle = (i: number, j: number): Point => ({ x: (corners[i]!.x + corners[j]!.x) / 2, y: (corners[i]!.y + corners[j]!.y) / 2 });
  const ridgeWorld = [middle(at(1), at(2)), middle(at(3), at(0))];
  const ridge: Point[] = [];
  for (const point of ridgeWorld) {
    const placed = projectTilted(point, block.height + rise, view.tiltAngleDegrees, view.camera);
    if (isViewError(placed) || !Number.isFinite(placed.x) || !Number.isFinite(placed.y)) return false;
    ridge.push(placed);
  }
  const lights = lit ?? wallLights(corners);
  const faces: { shape: Point[]; color: string; ground: Point }[] = [
    { shape: [top[at(0)]!, top[at(1)]!, ridge[0]!, ridge[1]!], color: shadeColor(roofColor, lights[at(0)]!), ground: middle(at(0), at(1)) },
    { shape: [top[at(2)]!, top[at(3)]!, ridge[1]!, ridge[0]!], color: shadeColor(roofColor, lights[at(2)]!), ground: middle(at(2), at(3)) },
    { shape: [top[at(1)]!, top[at(2)]!, ridge[0]!], color: lit === undefined ? wallColor : shadeColor(wallColor, lights[at(1)]!), ground: ridgeWorld[0]! },
    { shape: [top[at(3)]!, top[at(0)]!, ridge[1]!], color: lit === undefined ? wallColor : shadeColor(wallColor, lights[at(3)]!), ground: ridgeWorld[1]! },
  ];
  // Far faces first, so a near slope covers the far one where they overlap on the screen.
  const depth = (p: Point): number => {
    const d = depthOf(p, view.camera);
    return typeof d === "number" ? d : 0;
  };
  faces.sort((a, b) => depth(a.ground) - depth(b.ground));
  for (const face of faces) {
    canvas.setFillColor(face.color);
    tracePolygon(canvas, face.shape);
    canvas.fill();
    if (outlined) canvas.stroke();
  }
  return true;
}

/** How much lighter the wall that faces the sun squarely is, and how much darker the one that faces away. */
export const WALL_LIGHT_SHARE = 0.22;

/**
 * Where the light on the walls comes from: the unit vector from a wall to
 * the sun, in map coordinates (x right, y down). North-west, 30 degrees
 * above due west.
 */
export const SUN_DIRECTION: Readonly<Point> = { x: -Math.cos(Math.PI / 6), y: -Math.sin(Math.PI / 6) };

/** The steps of light a wall can have between facing away (0) and facing the sun (`WALL_LIGHT_STEPS`). */
export const WALL_LIGHT_STEPS = 8;

/**
 * For each wall of a footprint (wall i runs from corner i to the next), how
 * much it faces the sun, as a whole step from 0 (faces away) to
 * `WALL_LIGHT_STEPS` (faces it squarely), for the sun at `SUN_DIRECTION`.
 * The order of the corners does not matter.
 */
export function wallLights(corners: readonly Point[]): number[] {
  let area = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  const side = area >= 0 ? 1 : -1;
  return corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const nx = side * (b.y - a.y);
    const ny = -side * (b.x - a.x);
    const length = Math.hypot(nx, ny);
    if (!(length > 0)) return WALL_LIGHT_STEPS / 2;
    const facing = (nx * SUN_DIRECTION.x + ny * SUN_DIRECTION.y) / length;
    return Math.round(((facing + 1) / 2) * WALL_LIGHT_STEPS);
  });
}

const shaded = new Map<string, string>();

/**
 * A wall colour at a step of light: the middle step gives the colour itself,
 * higher steps mix it towards white, lower ones towards black, by at most
 * `WALL_LIGHT_SHARE`. A colour not written as `#rgb` or `#rrggbb` is returned
 * as it is.
 */
export function shadeColor(color: string, step: number): string {
  const key = `${color}|${step}`;
  const known = shaded.get(key);
  if (known !== undefined) return known;
  let result = color;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (hex !== undefined) {
    const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex;
    const amount = ((step - WALL_LIGHT_STEPS / 2) / (WALL_LIGHT_STEPS / 2)) * WALL_LIGHT_SHARE;
    const part = (at: number): string => {
      const value = parseInt(full.slice(at, at + 2), 16);
      const mixed = amount >= 0 ? value + (255 - value) * amount : value * (1 + amount);
      return Math.round(Math.min(255, Math.max(0, mixed))).toString(16).padStart(2, "0");
    };
    result = `#${part(0)}${part(2)}${part(4)}`;
  }
  if (shaded.size < 4096) shaded.set(key, result);
  return result;
}

/** The height of one floor in world units; a row of marks is drawn per whole floor. */
export const FLOOR_HEIGHT = 4;

/** A side face narrower than this on the screen, in CSS pixels, gets no marks. */
export const MIN_MARK_FACE_PX = 6;

/** A roof whose shorter screen extent is below this, in CSS pixels, gets no rim. */
export const MIN_ROOF_RIM_PX = 6;

/** The roof rim sits this many world units inside the roof edge, or a quarter of the shorter side if less. */
export const ROOF_RIM_INSET = 1;

/** A shadow is as long as this fraction of the block height. */
export const SHADOW_LENGTH_FRACTION = 0.5;

/** The ground direction every shadow points to, whatever the camera turn: (+1, +1) made unit length. */
export const SHADOW_DIRECTION: Readonly<Point> = { x: Math.SQRT1_2, y: Math.SQRT1_2 };

/** The world width of one column of marks on a side face. */
const MARK_CELL_WORLD = 4;

/**
 * Draws one ground shadow per block (when `detail.shadow` is true): the shape
 * the footprint sweeps when it moves `SHADOW_LENGTH_FRACTION` times the block
 * height towards `SHADOW_DIRECTION`, filled with `raisedBlockShadowColor`. A
 * block of height 0, or one that cannot be placed on the screen, casts none.
 * `drawRaisedBlocks` calls this itself; a caller that must put the shadows
 * below its route line calls it first and passes the detail with `shadow`
 * false to `drawRaisedBlocks`.
 */
/**
 * The outline of the shadow a block throws on the ground, in map
 * coordinates: the shape its footprint sweeps when it moves
 * `SHADOW_LENGTH_FRACTION` times the height towards `SHADOW_DIRECTION`.
 */
export function shadowOutline(prop: PropData, height: number): Point[] {
  const corners = propFootprintCorners(prop);
  const length = SHADOW_LENGTH_FRACTION * height;
  const dx = SHADOW_DIRECTION.x * length;
  const dy = SHADOW_DIRECTION.y * length;
  return convexHull([...corners, ...corners.map((c) => ({ x: c.x + dx, y: c.y + dy }))]);
}

export function drawBlockShadows(
  canvas: CanvasInterface,
  blocks: readonly RaisedBlock[],
  view: TiltedGroundView,
  style: ResolvedStyle,
  detail: ResolvedBlockDetail,
): void {
  if (!detail.shadow || blocks.length === 0) return;
  canvas.save();
  canvas.setFillColor(style.raisedBlockShadowColor);
  for (const block of blocks) {
    if (!(block.height > 0)) continue;
    if (footprintUnderNearClip(block.prop, view)) continue;
    const corners = propFootprintCorners(block.prop);
    const length = SHADOW_LENGTH_FRACTION * block.height;
    const dx = SHADOW_DIRECTION.x * length;
    const dy = SHADOW_DIRECTION.y * length;
    const swept = convexHull([...corners, ...corners.map((c) => ({ x: c.x + dx, y: c.y + dy }))]);
    const points: Point[] = [];
    for (const p of swept) {
      const s = projectTilted(p, 0, view.tiltAngleDegrees, view.camera);
      if (isViewError(s)) break;
      points.push(s);
    }
    if (points.length !== swept.length || points.length < 3) continue;
    tracePolygon(canvas, points);
    canvas.fill();
  }
  canvas.restore();
}

/**
 * The shadows of raised blocks in a flat view, seen from straight above: for
 * each block the shape its footprint sweeps when it moves
 * `SHADOW_LENGTH_FRACTION` times the block height towards `SHADOW_DIRECTION`,
 * in map coordinates (the caller has set the camera transform). All shadows
 * are one path and one fill in `raisedBlockShadowColor`, so two shadows that
 * overlap are not darker than one. A taller block throws a longer shadow,
 * which is what tells the heights apart from above.
 */
export function drawFlatBlockShadows(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  blocks: readonly { prop: PropData; height: number }[],
): void {
  let begun = false;
  for (const block of blocks) {
    if (!(block.height > 0)) continue;
    const corners = propFootprintCorners(block.prop);
    const length = SHADOW_LENGTH_FRACTION * block.height;
    const dx = SHADOW_DIRECTION.x * length;
    const dy = SHADOW_DIRECTION.y * length;
    const swept = convexHull([...corners, ...corners.map((c) => ({ x: c.x + dx, y: c.y + dy }))]);
    if (swept.length < 3) continue;
    if (!begun) {
      canvas.setFillColor(style.raisedBlockShadowColor);
      canvas.beginPath();
      begun = true;
    }
    // Every outline runs the same way round (convexHull's), so the one fill is the union of them all.
    canvas.moveTo(swept[0]!.x, swept[0]!.y);
    for (let i = 1; i < swept.length; i++) canvas.lineTo(swept[i]!.x, swept[i]!.y);
    // No closePath: the shadows are only filled, and a fill closes every part of its path itself.
    // In one path of thousands of shadows closePath took nearly all of a frame.
  }
  if (begun) canvas.fill();
}

/**
 * Draws the rows of marks on side face `i` (from corner `i` to corner `i+1`):
 * one row per whole floor, each row one filled path of small rectangles. The
 * rectangles are placed by interpolation between the four projected corners
 * of the face, with the interpolation values kept strictly inside 0 to 1, so
 * every mark lies inside the face. Returns true when it drew anything (and so
 * changed the fill colour).
 */
function drawWindowRows(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  corners: readonly Point[],
  i: number,
  base: readonly Point[],
  top: readonly Point[],
  height: number,
): boolean {
  const rows = Math.floor(height / FLOOR_HEIGHT);
  if (rows < 1) return false;
  const j = (i + 1) % base.length;
  const b0 = base[i]!;
  const b1 = base[j]!;
  const t0 = top[i]!;
  const t1 = top[j]!;
  if (Math.hypot(b1.x - b0.x, b1.y - b0.y) < MIN_MARK_FACE_PX) return false;
  const a = corners[i]!;
  const b = corners[j]!;
  const columns = Math.max(1, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / MARK_CELL_WORLD));
  const at = (u: number, v: number): Point => {
    const bx = b0.x + (b1.x - b0.x) * u;
    const by = b0.y + (b1.y - b0.y) * u;
    const tx = t0.x + (t1.x - t0.x) * u;
    const ty = t0.y + (t1.y - t0.y) * u;
    return { x: bx + (tx - bx) * v, y: by + (ty - by) * v };
  };
  canvas.setFillColor(style.raisedBlockWindowColor);
  for (let row = 0; row < rows; row++) {
    const v0 = (row * FLOOR_HEIGHT + 1) / height;
    const v1 = (row * FLOOR_HEIGHT + 3) / height;
    canvas.beginPath();
    for (let column = 0; column < columns; column++) {
      const u0 = (column + 0.25) / columns;
      const u1 = (column + 0.75) / columns;
      const mark = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
      canvas.moveTo(mark[0]!.x, mark[0]!.y);
      for (let k = 1; k < 4; k++) canvas.lineTo(mark[k]!.x, mark[k]!.y);
      canvas.closePath();
    }
    canvas.fill();
  }
  return true;
}

/**
 * Strokes the roof rim: the footprint pulled in by `min(ROOF_RIM_INSET,
 * shorterSide / 4)` along both edges at each corner, drawn at the roof height.
 * Nothing is drawn when the roof is under `MIN_ROOF_RIM_PX` in its shorter
 * screen extent, or when a rim corner cannot be placed on the screen.
 */
function drawRoofRim(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  block: RaisedBlock,
  corners: readonly Point[],
  top: readonly Point[],
  view: TiltedGroundView,
): void {
  const inset = roofRimInset(block.prop);
  if (!(inset > 0)) return;
  if (shorterExtent(top) < MIN_ROOF_RIM_PX) return;
  const rim: Point[] = [];
  const n = corners.length;
  for (let k = 0; k < n; k++) {
    const c = corners[k]!;
    const next = corners[(k + 1) % n]!;
    const prev = corners[(k + n - 1) % n]!;
    const towardNext = unitFrom(c, next);
    const towardPrev = unitFrom(c, prev);
    const world = { x: c.x + inset * (towardNext.x + towardPrev.x), y: c.y + inset * (towardNext.y + towardPrev.y) };
    const s = projectTilted(world, block.height, view.tiltAngleDegrees, view.camera);
    if (isViewError(s)) return;
    rim.push(s);
  }
  canvas.setStrokeColor(style.raisedBlockRoofRimColor);
  tracePolygon(canvas, rim);
  canvas.stroke();
  canvas.setStrokeColor(style.roadOutlineColor);
}

/** How far the roof rim sits inside the roof edge, in world units. */
export function roofRimInset(prop: PropData): number {
  return Math.min(ROOF_RIM_INSET, Math.min(prop.width, prop.height) / 4);
}

function unitFrom(from: Point, to: Point): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return length === 0 ? { x: 0, y: 0 } : { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

/** The smallest width of a convex polygon, found across its edge directions. */
function shorterExtent(poly: readonly Point[]): number {
  let smallest = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    if (length === 0) continue;
    const [lo, hi] = extentOn(poly, (q.y - p.y) / length, -(q.x - p.x) / length);
    smallest = Math.min(smallest, hi - lo);
  }
  return smallest;
}

/**
 * The side faces of a footprint (face `i` runs from corner `i` to corner `i+1`)
 * whose outward normal on the ground points towards the eye's ground point,
 * the farther face first. The outward side follows from the sign of the area of
 * the footprint, so the order of the corners does not matter.
 */
function facesTowardsEye(corners: readonly Point[], eye: Point, camera: Camera): number[] {
  let area = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  const side = area >= 0 ? 1 : -1;
  const faces: { index: number; depth: number }[] = [];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    const nx = side * (b.y - a.y);
    const ny = -side * (b.x - a.x);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (nx * (eye.x - mid.x) + ny * (eye.y - mid.y) > 0) {
      const depth = depthOf(mid, camera);
      faces.push({ index: i, depth: typeof depth === "number" ? depth : 0 });
    }
  }
  faces.sort((a, b) => a.depth - b.depth);
  return faces.map((f) => f.index);
}

/**
 * The ground point every screen column fans out from. A screen column is
 * `x = W/2 + f X / z` with `z = f + g cos(tilt)` and does not depend on height,
 * so the columns meet where `z = 0`, at forward offset `g = -f / cos(tilt)`.
 * Along one column, ground nearer this point is nearer the viewer at every
 * height, which is what orders two touching blocks. (`eyeGroundPoint` lies at
 * `-f cos(tilt)` and is kept for choosing the side faces, as before.)
 */
function projectionCentre(camera: Camera, tiltDegrees: number): Point | ViewError {
  const f = focalDistanceFor(tiltDegrees, camera.viewportHeight);
  if (isViewError(f)) return f;
  const cos = Math.cos((tiltDegrees * Math.PI) / 180);
  return screenToWorld(camera, {
    x: camera.viewportWidth / 2,
    y: camera.viewportHeight / 2 + f / cos,
  });
}

/** Ground distances below this many world units count as touching. */
const TOUCH_EPSILON = 1e-6;

/** A touching block that may cover a wall: its footprint and height. */
interface Cover {
  corners: readonly Point[];
  height: number;
}

/**
 * How two footprints meet: undefined when they are apart or overlap in area;
 * otherwise `nearer` is 0 when the first is nearer the eye, 1 when the second
 * is, and -1 when the eye is on the shared line (no opinion).
 *
 * Both footprints are convex, so the separating-axis test on the edge normals
 * is complete: a gap above the epsilon on any axis means apart; no gap but a
 * zero-width contact on some axis means they share an edge or a corner and do
 * not overlap in area. The eye's side of the contact line decides the order.
 */
export function touchingOrder(
  a: readonly Point[],
  b: readonly Point[],
  eye: Point,
): { nearer: -1 | 0 | 1 } | undefined {
  let bestMargin = 0;
  let nearer: -1 | 0 | 1 = -1;
  let touched = false;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      const length = Math.hypot(q.x - p.x, q.y - p.y);
      if (length === 0) continue;
      const nx = (q.y - p.y) / length;
      const ny = -(q.x - p.x) / length;
      const [a0, a1] = extentOn(a, nx, ny);
      const [b0, b1] = extentOn(b, nx, ny);
      const gapUp = b0 - a1; // b lies above a on this axis
      const gapDown = a0 - b1; // a lies above b
      const gap = Math.max(gapUp, gapDown);
      if (gap > TOUCH_EPSILON) return undefined;
      if (gap < -TOUCH_EPSILON) continue;
      touched = true;
      const line = gapUp >= gapDown ? (a1 + b0) / 2 : (a0 + b1) / 2;
      const eyeOffset = nx * eye.x + ny * eye.y - line;
      if (Math.abs(eyeOffset) > Math.max(bestMargin, TOUCH_EPSILON)) {
        bestMargin = Math.abs(eyeOffset);
        const eyeAboveLine = eyeOffset > 0;
        const bIsAbove = gapUp >= gapDown;
        nearer = eyeAboveLine === bIsAbove ? 1 : 0;
      }
    }
  }
  return touched ? { nearer } : undefined;
}

function extentOn(poly: readonly Point[], nx: number, ny: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of poly) {
    const v = c.x * nx + c.y * ny;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return [lo, hi];
}

/** A block projected to the screen: its footprint corners at the ground and at its height. */
interface Placed {
  base: Point[];
  top: Point[];
}

/**
 * Which of two footprints that do not overlap in area (touching or apart) is
 * nearer the projection centre: 0 for the first, 1 for the second, -1 when the
 * centre lies on (or between, for blocks apart) every separating line, where
 * no screen column meets both. Undefined when they overlap in area.
 *
 * Every screen column is one ground line through the projection centre, and
 * depth grows with the distance from the centre along it, so the footprint on
 * the centre's side of a separating line is met first by every column that
 * meets both. The separating line with the clearest margin decides.
 */
export function separatedOrder(
  a: readonly Point[],
  b: readonly Point[],
  centre: Point,
): { nearer: -1 | 0 | 1 } | undefined {
  let bestMargin = TOUCH_EPSILON;
  let nearer: -1 | 0 | 1 = -1;
  let separated = false;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      const length = Math.hypot(q.x - p.x, q.y - p.y);
      if (length === 0) continue;
      const nx = (q.y - p.y) / length;
      const ny = -(q.x - p.x) / length;
      const [a0, a1] = extentOn(a, nx, ny);
      const [b0, b1] = extentOn(b, nx, ny);
      const c = nx * centre.x + ny * centre.y;
      let margin: number;
      let first: 0 | 1;
      if (b0 - a1 >= -TOUCH_EPSILON) {
        // a below, b above on this axis
        if (c <= a1) [margin, first] = [a1 - c, 0];
        else if (c >= b0) [margin, first] = [c - b0, 1];
        else [margin, first] = [0, 0];
      } else if (a0 - b1 >= -TOUCH_EPSILON) {
        if (c <= b1) [margin, first] = [b1 - c, 1];
        else if (c >= a0) [margin, first] = [c - a0, 0];
        else [margin, first] = [0, 0];
      } else continue;
      separated = true;
      if (margin > bestMargin) {
        bestMargin = margin;
        nearer = first;
      }
    }
  }
  return separated ? { nearer } : undefined;
}

/** Screen distances below this many CSS pixels do not count as an overlap. */
const SCREEN_EPSILON = 1e-6;

/**
 * A test of screen points against the raised blocks: true when a block
 * stands on the point, as the eye sees it. What is written on the ground
 * there would be written across the block. `blocks` is asked for once, at
 * the first test; a view that tests no point pays nothing.
 *
 * No block is projected. All that the eye sees at one screen point, from
 * the ground up, lies over one straight line on the map: from the ground
 * point there (height 0) to the point reached at any height, which moves
 * evenly with the height. A block of height h stands on the screen point
 * exactly when the stretch of that line from height 0 to h touches its
 * footprint, which is a test of a line against a rectangle on the map.
 */
export function blockCover(
  blocks: () => readonly { prop: PropData; height: number }[],
  view: TiltedGroundView,
): (x: number, y: number) => boolean {
  const tilt = view.tiltAngleDegrees;
  const camera = view.camera;
  let all: readonly { prop: PropData; height: number }[] | undefined;
  let tallest = 0;
  // The blocks by the square of the map their middle lies in, so a test looks only at the blocks near its line.
  let cell = 1;
  let widest = 0;
  const cells = new Map<number, number[]>();
  const keyOf = (cx: number, cy: number): number => (cx + 32768) * 65536 + (cy + 32768);
  // The turn of each footprint, worked out when a line first comes near the block.
  const turns = new Map<number, { cos: number; sin: number }>();
  /** True when the stretch from (ax, ay) to (bx, by) touches the footprint of block `index`. */
  const touches = (index: number, ax: number, ay: number, bx: number, by: number): boolean => {
    const prop = all![index]!.prop;
    let turn = turns.get(index);
    if (turn === undefined) {
      const r = (prop.rotationDegrees * Math.PI) / 180;
      turn = { cos: Math.cos(r), sin: Math.sin(r) };
      turns.set(index, turn);
    }
    // Into the footprint's own frame, where it is upright about the origin.
    const px = ax - prop.x;
    const py = ay - prop.y;
    const qx = bx - prop.x;
    const qy = by - prop.y;
    const x0 = px * turn.cos + py * turn.sin;
    const y0 = -px * turn.sin + py * turn.cos;
    const x1 = qx * turn.cos + qy * turn.sin;
    const y1 = -qx * turn.sin + qy * turn.cos;
    const hw = Math.abs(prop.width) / 2;
    const hh = Math.abs(prop.height) / 2;
    // The part of the stretch (0..1) inside both pairs of sides.
    let from = 0;
    let to = 1;
    for (const [start, end, half] of [
      [x0, x1, hw],
      [y0, y1, hh],
    ] as const) {
      const d = end - start;
      if (d === 0) {
        if (start < -half || start > half) return false;
        continue;
      }
      const a = (-half - start) / d;
      const b = (half - start) / d;
      from = Math.max(from, Math.min(a, b));
      to = Math.min(to, Math.max(a, b));
      if (from > to) return false;
    }
    return true;
  };
  return (x, y) => {
    if (all === undefined) {
      all = blocks();
      for (const block of all) {
        if (block.height > tallest) tallest = block.height;
        // No corner of a footprint is farther from its middle than this.
        const reach = (Math.abs(block.prop.width) + Math.abs(block.prop.height)) / 2;
        if (reach > widest) widest = reach;
      }
      cell = Math.max(1, widest * 2);
      all.forEach((block, index) => {
        const key = keyOf(Math.floor(block.prop.x / cell), Math.floor(block.prop.y / cell));
        const list = cells.get(key);
        if (list === undefined) cells.set(key, [index]);
        else list.push(index);
      });
    }
    if (all.length === 0) return false;
    const low = unprojectTilted({ x, y }, tilt, camera, view.focalDistancePx, 0);
    // A point at or above the horizon shows no ground and no block that stands on ground in sight.
    if (isViewError(low)) return false;
    let dx = 0;
    let dy = 0;
    if (tallest > 0) {
      const high = unprojectTilted({ x, y }, tilt, camera, view.focalDistancePx, tallest);
      if (isViewError(high)) return false;
      // How far the line moves on the map for each unit of height.
      dx = (high.x - low.x) / tallest;
      dy = (high.y - low.y) / tallest;
    }
    const endX = low.x + dx * tallest;
    const endY = low.y + dy * tallest;
    const fromX = Math.floor((Math.min(low.x, endX) - widest) / cell);
    const toX = Math.floor((Math.max(low.x, endX) + widest) / cell);
    const fromY = Math.floor((Math.min(low.y, endY) - widest) / cell);
    const toY = Math.floor((Math.max(low.y, endY) + widest) / cell);
    for (let cx = fromX; cx <= toX; cx++) {
      for (let cy = fromY; cy <= toY; cy++) {
        const list = cells.get(keyOf(cx, cy));
        if (list === undefined) continue;
        for (const index of list) {
          const h = Math.max(0, all[index]!.height);
          if (touches(index, low.x, low.y, low.x + dx * h, low.y + dy * h)) return true;
        }
      }
    }
    return false;
  };
}

/** Convex hull of screen points, counter-clockwise in screen coordinates (monotone chain). */
function convexHull(points: readonly Point[]): Point[] {
  const sorted = points.slice().sort((p, q) => p.x - q.x || p.y - q.y);
  if (sorted.length < 3) return sorted;
  const cross = (o: Point, p: Point, q: Point): number => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const lower: Point[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** True when two convex screen polygons share more than an edge (separating-axis test). */
function hullsOverlap(a: readonly Point[], b: readonly Point[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      const length = Math.hypot(q.x - p.x, q.y - p.y);
      if (length === 0) continue;
      const nx = (q.y - p.y) / length;
      const ny = -(q.x - p.x) / length;
      const [a0, a1] = extentOn(a, nx, ny);
      const [b0, b1] = extentOn(b, nx, ny);
      if (b0 - a1 >= -SCREEN_EPSILON || a0 - b1 >= -SCREEN_EPSILON) return false;
    }
  }
  return true;
}

interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function boxOf(poly: readonly Point[]): Box {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

/** Calls `visit(i, j)` with `i < j` for each pair of boxes that come within `slack` of each other. */
function nearPairs(boxes: readonly (Box | undefined)[], slack: number, visit: (i: number, j: number) => void): void {
  const present: number[] = [];
  boxes.forEach((box, i) => {
    if (box) present.push(i);
  });
  present.sort((i, j) => boxes[i]!.minX - boxes[j]!.minX);
  for (let s = 0; s < present.length; s++) {
    const i = present[s]!;
    const bi = boxes[i]!;
    for (let t = s + 1; t < present.length; t++) {
      const j = present[t]!;
      const bj = boxes[j]!;
      if (bj.minX > bi.maxX + slack) break;
      if (bj.minY > bi.maxY + slack || bi.minY > bj.maxY + slack) continue;
      visit(Math.min(i, j), Math.max(i, j));
    }
  }
}

/**
 * Orders the blocks (given in `sortByDepth` order) so that, for every pair
 * that touches or whose screen shapes overlap, the block nearer the projection
 * centre is drawn later. The order is a stable topological sort of the input:
 * among the blocks free to go next, the earliest in the input goes first, so
 * where the input order is already right it is kept as it is. A cycle (which
 * rounding alone could make) is broken by taking the earliest remaining block.
 * Returns the drawing order as indices into the input, and for each block the
 * indices of the blocks it touches.
 */
function orderBlocks(
  footprints: readonly (readonly Point[])[],
  hulls: readonly (Point[] | undefined)[],
  centre: Point,
): { order: number[]; touching: Map<number, number[]> } {
  const count = footprints.length;
  const order = Array.from({ length: count }, (_, i) => i);
  const touching = new Map<number, number[]>();
  if (count < 2) return { order, touching };
  // Edges point from the block drawn first to the block drawn later.
  const after: number[][] = Array.from({ length: count }, () => []);
  const waiting: number[] = new Array<number>(count).fill(0);
  let misordered = false;
  const decided = new Set<number>();
  const addEdge = (lo: number, hi: number, nearer: -1 | 0 | 1): void => {
    decided.add(lo * count + hi);
    // Undecided pairs keep their input order (lo before hi).
    const [from, to] = nearer === 0 ? [hi, lo] : [lo, hi];
    if (from > to) misordered = true;
    after[from]!.push(to);
    waiting[to]! += 1;
  };
  nearPairs(footprints.map(boxOf), TOUCH_EPSILON, (lo, hi) => {
    const result = touchingOrder(footprints[lo]!, footprints[hi]!, centre);
    if (!result) return;
    touching.set(lo, [...(touching.get(lo) ?? []), hi]);
    touching.set(hi, [...(touching.get(hi) ?? []), lo]);
    addEdge(lo, hi, result.nearer);
  });
  nearPairs(
    hulls.map((h) => (h ? boxOf(h) : undefined)),
    0,
    (lo, hi) => {
      if (decided.has(lo * count + hi)) return;
      if (!hullsOverlap(hulls[lo]!, hulls[hi]!)) return;
      const result = separatedOrder(footprints[lo]!, footprints[hi]!, centre);
      if (!result) return;
      addEdge(lo, hi, result.nearer);
    },
  );
  if (!misordered) return { order, touching };
  // Kahn's sort with the smallest free input index first.
  const free = new MinHeap();
  for (let i = 0; i < count; i++) if (waiting[i] === 0) free.push(i);
  const done: boolean[] = new Array<boolean>(count).fill(false);
  let scan = 0;
  for (let k = 0; k < count; k++) {
    let pick = free.pop();
    // A block placed early to break a cycle may still be queued.
    while (pick !== undefined && done[pick]) pick = free.pop();
    if (pick === undefined) {
      while (done[scan]) scan += 1;
      pick = scan;
    }
    done[pick] = true;
    order[k] = pick;
    for (const next of after[pick]!) {
      if (done[next]) continue;
      waiting[next]! -= 1;
      if (waiting[next] === 0) free.push(next);
    }
  }
  return { order, touching };
}

/** A small binary min-heap of indices. */
class MinHeap {
  private readonly items: number[] = [];

  push(value: number): void {
    const items = this.items;
    items.push(value);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent]! <= value) break;
      items[i] = items[parent]!;
      i = parent;
    }
    items[i] = value;
  }

  pop(): number | undefined {
    const items = this.items;
    if (items.length === 0) return undefined;
    const top = items[0]!;
    const last = items.pop()!;
    if (items.length > 0) {
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        if (left >= items.length) break;
        const right = left + 1;
        const child = right < items.length && items[right]! < items[left]! ? right : left;
        if (items[child]! >= last) break;
        items[i] = items[child]!;
        i = child;
      }
      items[i] = last;
    }
    return top;
  }
}

/**
 * True when the wall `index` of a footprint (height `height`) lies completely
 * behind one touching block: that block has an edge along the whole wall, sits
 * on the far side of it and is at least as tall. The wall then cannot be seen.
 */
function faceHiddenByNeighbour(
  corners: readonly Point[],
  index: number,
  height: number,
  neighbours: readonly Cover[],
): boolean {
  const p = corners[index]!;
  const q = corners[(index + 1) % corners.length]!;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return false;
  const ux = dx / length;
  const uy = dy / length;
  const sideOf = (pt: Point): number => ux * (pt.y - p.y) - uy * (pt.x - p.x);
  const own = centroid(corners);
  for (const other of neighbours) {
    if (other.height < height - TOUCH_EPSILON) continue;
    const middle = centroid(other.corners);
    if (sideOf(own) * sideOf(middle) >= 0) continue; // not on the far side
    for (let k = 0; k < other.corners.length; k++) {
      const r = other.corners[k]!;
      const s = other.corners[(k + 1) % other.corners.length]!;
      if (Math.abs(sideOf(r)) > TOUCH_EPSILON || Math.abs(sideOf(s)) > TOUCH_EPSILON) continue;
      const tr = (r.x - p.x) * ux + (r.y - p.y) * uy;
      const ts = (s.x - p.x) * ux + (s.y - p.y) * uy;
      if (Math.min(tr, ts) <= TOUCH_EPSILON && Math.max(tr, ts) >= length - TOUCH_EPSILON) return true;
    }
  }
  return false;
}

function centroid(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  for (const c of points) {
    x += c.x;
    y += c.y;
  }
  return { x: x / points.length, y: y / points.length };
}

function tracePolygon(canvas: CanvasInterface, points: readonly Point[]): void {
  canvas.beginPath();
  canvas.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) canvas.lineTo(points[i]!.x, points[i]!.y);
  canvas.closePath();
}

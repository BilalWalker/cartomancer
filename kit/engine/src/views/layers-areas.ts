// Ground, blocked areas and flat props. All three draw in world
// coordinates: the caller has set the camera transform on the canvas.
// `zoom` converts the CSS pixel widths of the style into world units.
// Props play no part in routes or guidance.

import type { BackgroundPictureData, BlockedAreaData, GroundAreaData, PropData } from "../types.js";
import type { CanvasInterface } from "./canvas-interface.js";
import type { LineStyle, ResolvedStyle } from "./style.js";
import {
  createPictureResolver,
  pictureRefOfKind,
  type ImageEntry,
  type PictureResolver,
  type ResolvedPicture,
} from "./image-lookup.js";
import { notice, type Notice } from "./view-errors.js";

/** A rectangle of the world, in world units. */
export interface WorldRegion {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The box of each ground area's outline (all NaN for an outline with a point that is not finite). */
const groundBoxes = new WeakMap<object, WorldRegion>();

/** Prop kinds whose Prop is a picture reference; drawn as a labelled placeholder. */
const PICTURE_PREFIXES = ["picture:", "upload:"];

/** Prop kinds drawn as a circle. */
const ROUND_KINDS = new Set(["tree", "bush"]);
/** Prop kinds drawn as a diamond. */
const DIAMOND_KINDS = new Set(["marker", "pin"]);

const LABEL_FONT = "11px sans-serif";

function isPictureKind(kind: string): boolean {
  return PICTURE_PREFIXES.some((p) => kind.startsWith(p));
}

function zoomNotice(): Notice {
  return notice('The input "zoom" must be a finite number above 0, so nothing was drawn.');
}

function applyLine(canvas: CanvasInterface, line: LineStyle, zoom: number): void {
  canvas.setLineWidth(line.widthPx / zoom);
  canvas.setLineDash(line.dash === undefined ? [] : line.dash.map((d) => d / zoom));
  canvas.setLineJoin("round");
  canvas.setLineCap("round");
}

/** Fills the given world region with the ground colour. */
export function drawGround(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  region: WorldRegion,
): Notice[] {
  const values = [region.minX, region.minY, region.maxX, region.maxY];
  if (!values.every((v) => Number.isFinite(v))) {
    return [notice('The input "region" must have finite bounds, so the ground was not drawn.')];
  }
  canvas.setFillColor(style.groundColor);
  canvas.beginPath();
  canvas.moveTo(region.minX, region.minY);
  canvas.lineTo(region.maxX, region.minY);
  canvas.lineTo(region.maxX, region.maxY);
  canvas.lineTo(region.minX, region.maxY);
  canvas.closePath();
  canvas.fill();
  return [];
}

/**
 * Draws the background picture with its top left corner at the world origin,
 * at its scale and opacity. Draws nothing without a background, and nothing
 * when the picture lies outside the visible region.
 */
export function drawBackgroundPicture(
  canvas: CanvasInterface,
  background: BackgroundPictureData | undefined,
  resolve: PictureResolver,
  region: WorldRegion,
): Notice[] {
  const checked = checkBackgroundPicture(background, resolve);
  if (checked.size === undefined) return checked.notices;
  const { entry, width: w, height: h } = checked.size;
  if (region.maxX < 0 || region.minX > w || region.maxY < 0 || region.minY > h) return [];
  canvas.save();
  canvas.setGlobalAlpha(checked.size.opacity);
  canvas.drawImage(entry.image, 0, 0, w, h);
  canvas.restore();
  return [];
}

/**
 * Checks a background picture and looks its image up. Gives the Notices for a
 * bad scale or opacity or a missing image, or, when it can be drawn, its entry,
 * its opacity and its size in world units. No background gives neither.
 */
export function checkBackgroundPicture(
  background: BackgroundPictureData | undefined,
  resolve: PictureResolver,
): {
  notices: Notice[];
  size?: { entry: ImageEntry; opacity: number; width: number; height: number };
} {
  if (background === undefined) return { notices: [] };
  const { scale, opacity, ref } = background;
  if (!Number.isFinite(scale) || scale <= 0) {
    return {
      notices: [
        notice(
          'The background picture field "scale" must be a finite number above 0, so it was not drawn.',
        ),
      ],
    };
  }
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
    return {
      notices: [
        notice(
          'The background picture field "opacity" must be a number from 0 to 1, so it was not drawn.',
        ),
      ],
    };
  }
  const found = resolve(ref);
  if (!("entry" in found)) {
    const notices: Notice[] = [];
    if (found.missing !== undefined) notices.push(found.missing);
    notices.push(notice(`The background picture "${ref}" is missing, so it was not drawn.`));
    return { notices };
  }
  return {
    notices: [],
    size: {
      entry: found.entry,
      opacity,
      width: found.entry.width * scale,
      height: found.entry.height * scale,
    },
  };
}

/**
 * Fills each ground area in its own colour, in list order, with no outline.
 * An area with too few points, a point that is not finite or no colour is
 * left out without a Notice: it is decoration.
 */
export function drawGroundAreas(
  canvas: CanvasInterface,
  areas: readonly GroundAreaData[] | undefined,
  region?: WorldRegion,
): void {
  for (const area of areas ?? []) {
    const points = area.polygon;
    if (!Array.isArray(points) || points.length < 3) continue;
    if (typeof area.color !== "string" || area.color === "") continue;
    // The box round the outline, worked out once: it tells an outline with a point that is not
    // finite, and, with a region, an area wholly out of sight, which is then not drawn.
    let box = groundBoxes.get(points);
    if (box === undefined) {
      box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      for (const p of points) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
          box = { minX: NaN, minY: NaN, maxX: NaN, maxY: NaN };
          break;
        }
        if (p.x < box.minX) box.minX = p.x;
        if (p.y < box.minY) box.minY = p.y;
        if (p.x > box.maxX) box.maxX = p.x;
        if (p.y > box.maxY) box.maxY = p.y;
      }
      groundBoxes.set(points, box);
    }
    if (Number.isNaN(box.minX)) continue;
    if (region !== undefined && (box.minX > region.maxX || box.maxX < region.minX || box.minY > region.maxY || box.maxY < region.minY)) continue;
    canvas.beginPath();
    canvas.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i++) canvas.lineTo(points[i]!.x, points[i]!.y);
    canvas.closePath();
    canvas.setFillColor(area.color);
    canvas.fill();
  }
}

/** Draws each blocked area as a filled polygon in the colour of its kind, with an outline. */
export function drawBlockedAreas(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  areas: readonly BlockedAreaData[],
  zoom: number,
): Notice[] {
  if (!Number.isFinite(zoom) || zoom <= 0) return [zoomNotice()];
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
        notice(
          `The blocked area "${area.id}" has a point that is not finite, so it was not drawn.`,
        ),
      );
      continue;
    }
    canvas.beginPath();
    canvas.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i++) canvas.lineTo(points[i]!.x, points[i]!.y);
    canvas.closePath();
    canvas.setFillColor(style.blockedAreaColors[area.kind] ?? style.propColor);
    canvas.fill();
    canvas.setStrokeColor(style.roadOutlineColor);
    applyLine(canvas, style.blockedAreaOutlineStyle, zoom);
    canvas.stroke();
  }
  return notices;
}

/**
 * Draws raised blocks as flat rectangles, all of one colour in one path with
 * one fill and one stroke. The same picture as `drawFlatProps` gives for
 * them, for a town of thousands: there each block is a path, a fill and a
 * stroke of its own under a transform of its own. The blocks must have a
 * usable footprint (finite, with a width and height above 0).
 */
export function drawFlatBlocks(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  props: readonly PropData[],
  zoom: number,
): void {
  if (!Number.isFinite(zoom) || zoom <= 0 || props.length === 0) return;
  const byColour = new Map<string, PropData[]>();
  for (const prop of props) {
    const colour = prop.color ?? style.propColor;
    const list = byColour.get(colour);
    if (list === undefined) byColour.set(colour, [prop]);
    else list.push(prop);
  }
  canvas.save();
  canvas.setStrokeColor(style.roadOutlineColor);
  applyLine(canvas, style.propOutlineStyle, zoom);
  for (const [colour, list] of byColour) {
    canvas.beginPath();
    for (const prop of list) {
      const r = (prop.rotationDegrees * Math.PI) / 180;
      const cos = Math.cos(r);
      const sin = Math.sin(r);
      const hw = prop.width / 2;
      const hh = prop.height / 2;
      // The four corners, turned about the middle; the same way round for every block.
      canvas.moveTo(prop.x - hw * cos + hh * sin, prop.y - hw * sin - hh * cos);
      canvas.lineTo(prop.x + hw * cos + hh * sin, prop.y + hw * sin - hh * cos);
      canvas.lineTo(prop.x + hw * cos - hh * sin, prop.y + hw * sin + hh * cos);
      canvas.lineTo(prop.x - hw * cos - hh * sin, prop.y - hw * sin + hh * cos);
      // Back to the first corner by a line, not by closePath, which is slow in a path of
      // thousands of blocks; the outline is whole either way.
      canvas.lineTo(prop.x - hw * cos + hh * sin, prop.y - hw * sin - hh * cos);
    }
    canvas.setFillColor(colour);
    canvas.fill();
    canvas.stroke();
  }
  canvas.restore();
}

function propRectangle(canvas: CanvasInterface, w: number, h: number): void {
  canvas.moveTo(-w / 2, -h / 2);
  canvas.lineTo(w / 2, -h / 2);
  canvas.lineTo(w / 2, h / 2);
  canvas.lineTo(-w / 2, h / 2);
  canvas.closePath();
}

/** Draws props flat on the ground as plain shapes chosen by kind. */
export function drawFlatProps(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  props: readonly PropData[],
  zoom: number,
  resolve: PictureResolver = createPictureResolver(undefined),
): Notice[] {
  if (!Number.isFinite(zoom) || zoom <= 0) return [zoomNotice()];
  const notices: Notice[] = [];
  for (const prop of props) {
    const bad =
      !Number.isFinite(prop.width) || prop.width <= 0
        ? "width"
        : !Number.isFinite(prop.height) || prop.height <= 0
          ? "height"
          : !Number.isFinite(prop.rotationDegrees)
            ? "rotation"
            : !Number.isFinite(prop.x) || !Number.isFinite(prop.y)
              ? "position"
              : undefined;
    if (bad !== undefined) {
      const rule =
        bad === "width" || bad === "height"
          ? `must be a finite number above 0`
          : `must be finite`;
      notices.push(
        notice(`The prop "${prop.id}" has a ${bad} that ${rule}, so it was not drawn.`),
      );
      continue;
    }
    const w = prop.width;
    const h = prop.height;
    const pictureRef = pictureRefOfKind(prop.kind);
    if (pictureRef !== undefined) {
      const found: ResolvedPicture =
        pictureRef === "" ? { missing: undefined } : resolve(pictureRef);
      if ("entry" in found) {
        canvas.save();
        canvas.translate(prop.x, prop.y);
        canvas.rotate((prop.rotationDegrees * Math.PI) / 180);
        canvas.drawImage(found.entry.image, -w / 2, -h / 2, w, h);
        canvas.restore();
        continue;
      }
      if (found.missing !== undefined) notices.push(found.missing);
      notices.push(
        notice(
          pictureRef === ""
            ? `The prop "${prop.id}" has an empty picture reference, so a placeholder is drawn.`
            : `The prop "${prop.id}" uses the picture "${pictureRef}", which is missing, so a placeholder is drawn.`,
        ),
      );
    }
    canvas.save();
    canvas.translate(prop.x, prop.y);
    canvas.rotate((prop.rotationDegrees * Math.PI) / 180);
    canvas.beginPath();
    if (ROUND_KINDS.has(prop.kind)) {
      canvas.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2);
      canvas.closePath();
    } else if (DIAMOND_KINDS.has(prop.kind)) {
      canvas.moveTo(0, -h / 2);
      canvas.lineTo(w / 2, 0);
      canvas.lineTo(0, h / 2);
      canvas.lineTo(-w / 2, 0);
      canvas.closePath();
    } else {
      propRectangle(canvas, w, h);
    }
    canvas.setFillColor(prop.color ?? style.propColor);
    canvas.fill();
    canvas.setStrokeColor(style.roadOutlineColor);
    applyLine(canvas, style.propOutlineStyle, zoom);
    canvas.stroke();
    canvas.restore();
    if (isPictureKind(prop.kind)) {
      canvas.save();
      canvas.translate(prop.x, prop.y);
      canvas.scale(1 / zoom, 1 / zoom);
      canvas.setFillColor(style.placeLabelTextColor);
      canvas.drawText(prop.kind, 0, 0, LABEL_FONT, "center");
      canvas.restore();
    }
  }
  return notices;
}

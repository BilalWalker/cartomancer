// The background picture to trace over: a floor plan, a sketch or a
// screenshot under the map. The map file holds its name, its scale (world
// units for one pixel of the picture) and how strongly it shows; the picture
// itself stays in the browser and is never written into the file. The
// format has no place for a position, so the picture's top left corner is
// the map's top left corner. Pure code: no page, no storage.

import type { BackgroundPictureData } from "@kit/index.js";

import type { Document } from "./types.js";

/** The picture name used when a file name has nothing usable in it. */
export const DEFAULT_PICTURE_REF = "picture.png";

/** A picture name is cut to this many characters. */
export const MAX_PICTURE_REF_LENGTH = 80;

/** How strongly a newly chosen picture shows: faint enough to draw over. */
export const DEFAULT_PICTURE_OPACITY = 0.5;

/** The kinds of picture file the browser can show and the maker offers. */
export const PICTURE_FILE_TYPES: readonly string[] = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** The smallest width on the map a picture can be given: the smallest the width field shows. */
export const MIN_PICTURE_WIDTH = 0.1;

/** The largest width on the map a picture can be given: as far as a map reaches. */
export const MAX_PICTURE_WIDTH = 100_000;

export type PictureErrorCode = "picture-name" | "picture-scale" | "picture-opacity";

/**
 * The name a picture file is known by in the map file: the file name without
 * its folders, with every character other than a letter, a digit, a dot, a
 * dash or an underscore made a dash and those three left off the front, cut
 * to `MAX_PICTURE_REF_LENGTH`. A name with no letter or digit left gives
 * `DEFAULT_PICTURE_REF`.
 */
export function pictureRefFor(fileName: string): string {
  const base = String(fileName).split(/[\\/]/).pop() ?? "";
  const safe = base
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[-._]+/, "")
    .slice(0, MAX_PICTURE_REF_LENGTH);
  return /[A-Za-z0-9]/.test(safe) ? safe : DEFAULT_PICTURE_REF;
}

/**
 * The scale (world units for one pixel) at which a picture of the given size
 * fits inside the work area, whole, at its top left corner: the picture is as
 * wide or as high as the work area. Undefined for a size that is not above 0.
 */
export function fitPictureScale(widthPx: number, heightPx: number, area: { width: number; height: number }): number | undefined {
  if (!(widthPx > 0) || !(heightPx > 0) || !Number.isFinite(widthPx) || !Number.isFinite(heightPx)) return undefined;
  if (!(area.width > 0) || !(area.height > 0)) return undefined;
  const scale = Math.min(area.width / widthPx, area.height / heightPx);
  return scale > 0 && Number.isFinite(scale) ? scale : undefined;
}

/** The width in world units that a picture of `widthPx` pixels takes at `scale`. */
export function pictureWidthOnMap(widthPx: number, scale: number): number {
  return Math.round(widthPx * scale * 10) / 10;
}

/**
 * The scale that gives a picture of `widthPx` pixels the width `worldWidth`
 * on the map. Undefined when the picture has no width, or when the width on
 * the map is not a number from `MIN_PICTURE_WIDTH` to `MAX_PICTURE_WIDTH`.
 */
export function scaleForWidth(widthPx: number, worldWidth: number): number | undefined {
  if (!(widthPx > 0) || !Number.isFinite(widthPx)) return undefined;
  if (!(worldWidth >= MIN_PICTURE_WIDTH) || !(worldWidth <= MAX_PICTURE_WIDTH)) return undefined;
  return worldWidth / widthPx;
}

/** A background picture whose fields the kit draws, or the code of the first field that is not usable. */
export function checkPicture(picture: BackgroundPictureData): BackgroundPictureData | { error: PictureErrorCode } {
  if (typeof picture.ref !== "string" || picture.ref.trim() === "") return { error: "picture-name" };
  if (typeof picture.scale !== "number" || !Number.isFinite(picture.scale) || picture.scale <= 0) return { error: "picture-scale" };
  if (typeof picture.opacity !== "number" || !Number.isFinite(picture.opacity) || picture.opacity < 0 || picture.opacity > 1) {
    return { error: "picture-opacity" };
  }
  return { ref: picture.ref, scale: picture.scale, opacity: picture.opacity };
}

/**
 * The Document with this background picture, or the Document unchanged and
 * the code of the field that is not usable. Every other part of the
 * Document is kept as it is.
 */
export function setBackgroundPicture(doc: Document, picture: BackgroundPictureData): { doc: Document; error?: PictureErrorCode } {
  const checked = checkPicture(picture);
  if ("error" in checked) return { doc, error: checked.error };
  const now = doc.backgroundPicture;
  if (now !== undefined && now.ref === checked.ref && now.scale === checked.scale && now.opacity === checked.opacity) return { doc };
  return { doc: { ...doc, backgroundPicture: checked } };
}

/** The Document without a background picture; the same Document when it has none. */
export function removeBackgroundPicture(doc: Document): Document {
  if (doc.backgroundPicture === undefined) return doc;
  const { backgroundPicture: _gone, ...rest } = doc;
  return rest;
}

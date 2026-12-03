// Loads a map's ground picture for the kit views. Touches the browser's
// Image and canvas classes and nothing else; it reads no clock. Shared by
// City Run's page and by any other page that shows the City Run map.
import { asImageHandle } from "@kit/index.js";
import type { ImageEntry } from "@kit/index.js";

/** The reference a map file uses for its ground picture, and the picture's size in pixels. */
export interface GroundPicture {
  ref: string;
  widthPx: number;
  heightPx: number;
}

/**
 * Turns the SVG text of a ground picture into a picture the views can
 * draw, under the reference the map file uses.
 *
 * The text is decoded from a data address, so no request is made. It is
 * then painted once onto a canvas of the picture's pixel size, and that
 * canvas is what the views draw from: drawing the SVG itself would make the
 * browser redo the vector work on every call, many times per frame in the
 * tilted view, which is far too slow.
 *
 * Resolves to no pictures when the text cannot be decoded or no canvas can
 * be made: the views then draw the streets on plain ground and say so in a
 * notice.
 */
export async function loadGroundPicture(
  svgText: string,
  picture: GroundPicture,
): Promise<Record<string, ImageEntry>> {
  try {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = picture.widthPx;
    canvas.height = picture.heightPx;
    const context = canvas.getContext("2d");
    if (context === null) return {};
    context.drawImage(image, 0, 0, picture.widthPx, picture.heightPx);
    return { [picture.ref]: { image: asImageHandle(canvas), width: picture.widthPx, height: picture.heightPx } };
  } catch {
    return {};
  }
}

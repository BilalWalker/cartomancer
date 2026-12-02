// Loads the town's ground picture for the kit views. Touches the browser's
// Image and canvas classes and nothing else; it reads no clock. Shared by
// City Run's page and by any other page that shows the City Run map.
import { asImageHandle } from "@kit/index.js";
import type { ImageEntry } from "@kit/index.js";

import { GROUND_PICTURE, WORLD_HEIGHT, WORLD_WIDTH } from "./city-layout.js";

/** The picture's size in pixels: the world's size over the picture scale. */
const WIDTH_PX = WORLD_WIDTH / GROUND_PICTURE.scale;
const HEIGHT_PX = WORLD_HEIGHT / GROUND_PICTURE.scale;

/**
 * Turns the SVG text of the ground picture into a picture the views can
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
export async function loadGroundPicture(svgText: string): Promise<Record<string, ImageEntry>> {
  try {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH_PX;
    canvas.height = HEIGHT_PX;
    const context = canvas.getContext("2d");
    if (context === null) return {};
    context.drawImage(image, 0, 0, WIDTH_PX, HEIGHT_PX);
    return { [GROUND_PICTURE.ref]: { image: asImageHandle(canvas), width: WIDTH_PX, height: HEIGHT_PX } };
  } catch {
    return {};
  }
}

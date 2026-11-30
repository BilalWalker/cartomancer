// Decodes a picture for the Full_Map. Touches the DOM Image class only; it
// reads no clock. Rejects when the picture cannot be loaded or decoded.
import type { ImageEntry } from "@kit/index.js";
import { asImageHandle } from "@kit/index.js";

/**
 * Loads `url` and waits until it is decoded. The size is the picture's own
 * size, or the given fallback when the browser reports 0 for an SVG.
 */
export async function decodePicture(
  url: string,
  fallbackWidth: number,
  fallbackHeight: number,
): Promise<ImageEntry> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const width = image.naturalWidth > 0 ? image.naturalWidth : fallbackWidth;
  const height = image.naturalHeight > 0 ? image.naturalHeight : fallbackHeight;
  return { image: asImageHandle(image), width, height };
}

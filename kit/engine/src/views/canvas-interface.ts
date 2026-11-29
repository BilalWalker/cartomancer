// The small set of drawing operations the Views call. Nothing in it is
// specific to a browser; the Canvas_Adapter implements it on a Canvas 2D
// context and the Recording_Canvas implements it for tests.

import type { ViewError } from "./view-errors.js";

export type LineJoin = "round" | "bevel" | "miter";
export type LineCap = "round" | "butt" | "square";
export type TextAlign = "left" | "center" | "right";

export interface TextSize {
  width: number;
  height: number;
}

/** An opaque picture handle. The Views pass it on and never look inside. */
export type ImageHandle = unknown;

/**
 * An offscreen drawing surface made by `CanvasInterface.createLayer`. Draw on
 * `canvas`, then draw `image` onto the main canvas with `drawImage`.
 */
export interface CanvasLayer {
  /** The drawing operations of the layer, in CSS pixel coordinates. */
  canvas: CanvasInterface;
  /** What `drawImage` draws onto the main canvas. */
  image: ImageHandle;
  /** Width in device pixels; equal to the pixel width of the main canvas. */
  pixelWidth: number;
  /** Height in device pixels; equal to the pixel height of the main canvas. */
  pixelHeight: number;
  /** Device pixels per CSS pixel of the layer. */
  pixelRatio: number;
  /** Gives the memory back. The layer must not be used afterwards. */
  release(): void;
  /** Makes every pixel of the layer transparent. */
  clear(): void;
}

export interface CanvasInterface {
  /** The device pixel ratio in use by this canvas. */
  getPixelRatio(): number;
  /** Makes an offscreen layer for a Viewport size in CSS pixels, or says in plain words why not. */
  createLayer(cssWidth: number, cssHeight: number): CanvasLayer | ViewError;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(radians: number): void;
  scale(sx: number, sy: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, startRadians: number, endRadians: number): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
  clip(): void;
  setFillColor(color: string): void;
  setStrokeColor(color: string): void;
  setLineWidth(width: number): void;
  setLineJoin(join: LineJoin): void;
  setLineCap(cap: LineCap): void;
  setLineDash(segments: number[]): void;
  setGlobalAlpha(alpha: number): void;
  drawText(text: string, x: number, y: number, font: string, align: TextAlign): void;
  measureText(text: string, font: string): TextSize;
  drawImage(image: ImageHandle, dx: number, dy: number, width: number, height: number): void;
}

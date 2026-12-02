// The Canvas_Adapter: implements CanvasInterface on a 2D drawing context and
// owns the pixel size and the pixel-ratio scale. It uses structural types for
// the canvas and the context, and takes the pixel ratio as an argument, so it
// names no global of the host environment.

import type {
  CanvasInterface,
  CanvasLayer,
  ImageHandle,
  LineCap,
  LineJoin,
  TextAlign,
  TextSize,
} from "./canvas-interface.js";
import {
  badSize,
  layerNotMade,
  noContext,
  notice,
  type Notice,
  type ViewError,
} from "./view-errors.js";

const MIN_CSS_SIZE = 1;
const MAX_CSS_SIZE = 16384;
const MIN_RATIO = 0.5;
const MAX_RATIO = 8;
const RATIO_LIMIT = 3;
const MAX_PIXELS = 16384;
const DEFAULT_FONT_PX = 12;
const MAX_LAYER_PIXELS = 16_777_216;

/** The part of a 2D context the adapter uses. */
export interface Context2DLike {
  /** Present on a real 2D context; a test double may leave it out. */
  imageSmoothingEnabled?: boolean;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineJoin: string;
  lineCap: string;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(radians: number): void;
  scale(sx: number, sy: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
  clip(): void;
  setLineDash(segments: number[]): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  drawImage(image: never, dx: number, dy: number, width: number, height: number): void;
  clearRect(x: number, y: number, width: number, height: number): void;
}

/** Makes an offscreen canvas of the given pixel size, or returns nothing when it cannot. */
export type OffscreenFactory = (pixelWidth: number, pixelHeight: number) => CanvasLike | undefined | null;

/** Options of `CanvasAdapter.mount`. */
export interface CanvasAdapterOptions {
  /** Makes the offscreen canvases of `createLayer`. Without it no layer can be made. */
  createOffscreen?: OffscreenFactory;
  /**
   * False: pictures are drawn without smoothing (the nearest picture pixel is
   * taken). Default true. See the mount option `smoothPictures`.
   */
  smoothPictures?: boolean;
}

/** The part of a canvas the adapter uses. */
export interface CanvasLike {
  width: number;
  height: number;
  getContext(id: "2d"): Context2DLike | null;
}

/** What `resize` reports when it succeeds. */
export interface ResizeResult {
  /** The pixel ratio actually used. */
  pixelRatio: number;
  /** The canvas pixel width. */
  pixelWidth: number;
  /** The canvas pixel height. */
  pixelHeight: number;
  notices: Notice[];
}

function fontPixels(font: string): number {
  const match = /(\d+(?:\.\d+)?)px/.exec(font);
  if (match === null) return DEFAULT_FONT_PX;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_FONT_PX;
}

function validCssSize(value: number): boolean {
  return Number.isFinite(value) && value >= MIN_CSS_SIZE && value <= MAX_CSS_SIZE;
}

export class CanvasAdapter implements CanvasInterface {
  private readonly canvas: CanvasLike;
  private readonly ctx: Context2DLike;
  private readonly createOffscreen: OffscreenFactory | undefined;
  private ratio = 1;
  private readonly smoothPictures: boolean;

  private constructor(
    canvas: CanvasLike,
    ctx: Context2DLike,
    createOffscreen?: OffscreenFactory,
    smoothPictures = true,
  ) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.createOffscreen = createOffscreen;
    this.smoothPictures = smoothPictures;
  }

  /** Wrap a canvas, or return a ViewError when it has no 2D context. */
  static mount(canvas: CanvasLike, options?: CanvasAdapterOptions): CanvasAdapter | ViewError {
    const ctx = canvas.getContext("2d");
    if (ctx === null || ctx === undefined) return noContext();
    return new CanvasAdapter(canvas, ctx, options?.createOffscreen, options?.smoothPictures !== false);
  }

  /** The pixel ratio of the last `resize` (1 before the first one). */
  getPixelRatio(): number {
    return this.ratio;
  }

  /**
   * Makes an offscreen layer with the pixel size of this canvas for the given
   * CSS size, scaled once by the pixel ratio. Returns a ViewError that says
   * why when no layer can be made.
   */
  createLayer(cssWidth: number, cssHeight: number): CanvasLayer | ViewError {
    if (this.createOffscreen === undefined) {
      return layerNotMade("this page gave no way to make an offscreen canvas");
    }
    const ratio = this.ratio;
    const pixelWidth = Math.round(cssWidth * ratio);
    const pixelHeight = Math.round(cssHeight * ratio);
    if (!(pixelWidth >= 1) || !(pixelHeight >= 1)) {
      return layerNotMade("the layer would have a width or height of 0 pixels");
    }
    if (pixelWidth * pixelHeight > MAX_LAYER_PIXELS) {
      return layerNotMade(`the layer would have more than ${MAX_LAYER_PIXELS} pixels`);
    }
    let offscreen: CanvasLike | undefined | null;
    try {
      offscreen = this.createOffscreen(pixelWidth, pixelHeight);
    } catch {
      return layerNotMade("the offscreen canvas could not be created");
    }
    if (offscreen === undefined || offscreen === null) {
      return layerNotMade("the offscreen canvas could not be created");
    }
    const ctx = offscreen.getContext("2d");
    if (ctx === null || ctx === undefined) {
      return layerNotMade("the offscreen canvas offers no 2D drawing");
    }
    offscreen.width = pixelWidth;
    offscreen.height = pixelHeight;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(ratio, ratio);
    // A layer draws pictures the way its canvas does.
    const surface = new CanvasAdapter(offscreen, ctx, undefined, this.smoothPictures);
    surface.ratio = ratio;
    return {
      canvas: surface,
      image: offscreen,
      pixelWidth,
      pixelHeight,
      pixelRatio: ratio,
      release: () => {
        offscreen.width = 0;
        offscreen.height = 0;
      },
      clear: () => {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, pixelWidth, pixelHeight);
        ctx.restore();
      },
    };
  }

  /**
   * Set the pixel size to the CSS size times the pixel ratio and scale the
   * context once by that ratio. A bad size returns a ViewError and keeps the
   * previous pixel size.
   */
  resize(cssWidth: number, cssHeight: number, pixelRatio: number): ResizeResult | ViewError {
    if (!validCssSize(cssWidth)) return badSize("cssWidth", MIN_CSS_SIZE, MAX_CSS_SIZE);
    if (!validCssSize(cssHeight)) return badSize("cssHeight", MIN_CSS_SIZE, MAX_CSS_SIZE);

    const notices: Notice[] = [];
    let ratio = pixelRatio;
    if (!Number.isFinite(ratio) || ratio < MIN_RATIO || ratio > MAX_RATIO) {
      const shown = Number.isFinite(ratio) ? String(ratio) : "not a finite number";
      notices.push(
        notice(
          `The pixel ratio (${shown}) must be a number from ${MIN_RATIO} to ${MAX_RATIO}, so a ratio of 1 was used.`,
        ),
      );
      ratio = 1;
    }
    if (ratio > RATIO_LIMIT) ratio = RATIO_LIMIT;

    const largest = Math.max(cssWidth, cssHeight);
    if (largest * ratio > MAX_PIXELS) {
      ratio = MAX_PIXELS / largest;
      notices.push(
        notice(
          `The canvas would be wider or taller than ${MAX_PIXELS} pixels, so the pixel ratio was lowered to ${ratio}.`,
        ),
      );
    }

    const pixelWidth = Math.round(cssWidth * ratio);
    const pixelHeight = Math.round(cssHeight * ratio);
    this.canvas.width = pixelWidth;
    this.canvas.height = pixelHeight;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(ratio, ratio);
    this.ratio = ratio;
    return { pixelRatio: ratio, pixelWidth, pixelHeight, notices };
  }

  save(): void {
    this.ctx.save();
  }
  restore(): void {
    this.ctx.restore();
  }
  translate(x: number, y: number): void {
    this.ctx.translate(x, y);
  }
  rotate(radians: number): void {
    this.ctx.rotate(radians);
  }
  scale(sx: number, sy: number): void {
    this.ctx.scale(sx, sy);
  }
  beginPath(): void {
    this.ctx.beginPath();
  }
  moveTo(x: number, y: number): void {
    this.ctx.moveTo(x, y);
  }
  lineTo(x: number, y: number): void {
    this.ctx.lineTo(x, y);
  }
  arc(x: number, y: number, radius: number, startRadians: number, endRadians: number): void {
    this.ctx.arc(x, y, radius, startRadians, endRadians);
  }
  closePath(): void {
    this.ctx.closePath();
  }
  fill(): void {
    this.ctx.fill();
  }
  stroke(): void {
    this.ctx.stroke();
  }
  clip(): void {
    this.ctx.clip();
  }
  setFillColor(color: string): void {
    this.ctx.fillStyle = color;
  }
  setStrokeColor(color: string): void {
    this.ctx.strokeStyle = color;
  }
  setLineWidth(width: number): void {
    this.ctx.lineWidth = width;
  }
  setLineJoin(join: LineJoin): void {
    this.ctx.lineJoin = join;
  }
  setLineCap(cap: LineCap): void {
    this.ctx.lineCap = cap;
  }
  setLineDash(segments: number[]): void {
    this.ctx.setLineDash(segments);
  }
  setGlobalAlpha(alpha: number): void {
    this.ctx.globalAlpha = alpha;
  }
  /** The y value is the vertical middle of the text. */
  drawText(text: string, x: number, y: number, font: string, align: TextAlign): void {
    this.ctx.font = font;
    this.ctx.textAlign = align;
    this.ctx.textBaseline = "middle";
    this.ctx.fillText(text, x, y);
  }
  measureText(text: string, font: string): TextSize {
    this.ctx.font = font;
    const metrics = this.ctx.measureText(text);
    return { width: metrics.width, height: fontPixels(font) };
  }
  drawImage(image: ImageHandle, dx: number, dy: number, width: number, height: number): void {
    // Set before every call: a canvas forgets the setting whenever it is resized.
    if (!this.smoothPictures) this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(image as never, dx, dy, width, height);
  }
}

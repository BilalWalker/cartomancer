// A layer that draws the raised blocks with WebGL on a canvas of its own,
// off the page. A View draws that canvas into its 2D canvas where it would
// have drawn the blocks, so the order of everything else stays as it is:
// ground, roads and shadows under the blocks, markers and labels over them.
//
// Why: canvas 2D has no depth buffer. There the blocks are sorted in our own
// code every frame and each wall is a fill of its own. A graphics card takes
// all the triangles once and sorts them per pixel, so a town of many
// thousand blocks costs one draw call.
//
// The layer needs nothing from the page but a canvas that can give a
// "webgl" context. When that cannot be had, or the context is lost,
// `paint` returns nothing and the View draws the blocks in 2D as before.

import type { BlockMesh } from "./block-mesh.js";
import type { ImageHandle } from "./canvas-interface.js";

/** What `BlockLayer.paint` needs for one frame. */
export interface BlockLayerFrame {
  /** Builds the mesh of every raised block of the map; called only when `meshOwner` or `meshKey` changed. */
  mesh: () => BlockMesh;
  /** The thing the mesh was built from (the map). A new owner means a new mesh. */
  meshOwner: object;
  /** Changes when the mesh must be built again for the same owner (style, heights). */
  meshKey: string;
  /** From `tiltedClipMatrix`. */
  matrix: Float32Array;
  /** The size of the View in CSS pixels. */
  cssWidth: number;
  cssHeight: number;
  /** Device pixels for each CSS pixel. */
  pixelRatio: number;
}

export interface BlockLayer {
  /**
   * Draws the blocks. Returns the picture to draw into the 2D canvas over
   * the whole View, or nothing when the blocks could not be drawn here.
   * `part` picks what the picture holds: the shadows and the blocks (the
   * default), only the shadows, or only the blocks. A View that draws
   * something between the two (a route line on the ground) asks for the
   * shadows, draws the picture, draws its own things, then asks for the
   * blocks; each picture must be drawn before the next call.
   */
  paint(frame: BlockLayerFrame, part?: BlockLayerPart): ImageHandle | undefined;
  /** Frees the buffers and the program. The layer draws nothing afterwards. */
  destroy(): void;
}

/** What a picture of the block layer holds. */
export type BlockLayerPart = "all" | "shadows" | "blocks";

/** The part of a canvas this file uses. */
interface GlCanvas {
  width: number;
  height: number;
  getContext(id: "webgl", attributes?: Record<string, unknown>): WebGLRenderingContext | null;
  addEventListener?(type: string, listener: (event: { preventDefault(): void }) => void): void;
}

const VERTEX_SHADER = `
attribute vec3 aPosition;
attribute vec4 aColor;
uniform mat4 uMatrix;
varying vec4 vColor;
void main() {
  vColor = aColor;
  gl_Position = uMatrix * vec4(aPosition, 1.0);
}`;

// The canvas is drawn into a 2D canvas, which expects colour already multiplied by alpha.
const FRAGMENT_SHADER = `
precision mediump float;
varying vec4 vColor;
void main() {
  gl_FragColor = vec4(vColor.rgb * vColor.a, vColor.a);
}`;

/** Names of WebGL drawn by the processor, not by a graphics card. */
export const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** The largest side of the layer's canvas in device pixels; a larger View is drawn at a lower pixel ratio. */
export const BLOCK_LAYER_MAX_SIDE = 4096;

/**
 * Makes a block layer on a canvas from `makeCanvas`, or returns nothing when
 * no canvas or no WebGL context can be had.
 */
export function createBlockLayer(
  makeCanvas: ((pixelWidth: number, pixelHeight: number) => unknown) | undefined,
): BlockLayer | undefined {
  if (makeCanvas === undefined) return undefined;
  let canvas: GlCanvas;
  let gl: WebGLRenderingContext | null;
  try {
    const made = makeCanvas(1, 1) as GlCanvas | undefined | null;
    if (made === undefined || made === null || typeof made.getContext !== "function") return undefined;
    canvas = made;
    // `failIfMajorPerformanceCaveat`: on a machine with no graphics card WebGL is worked out by
    // the processor, which is slower than drawing the blocks in 2D (35 against 26 ms a frame on
    // a town of 1500 blocks). There no context is given, and the View stays with 2D.
    gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      depth: true,
      premultipliedAlpha: true,
      // The stencil keeps two shadows that overlap from darkening the ground twice.
      stencil: true,
      failIfMajorPerformanceCaveat: true,
    });
  } catch {
    return undefined;
  }
  if (gl === null || gl === undefined) return undefined;
  const context = gl;
  // Some browsers give a processor-drawn context all the same; its name tells.
  try {
    const info = context.getExtension("WEBGL_debug_renderer_info");
    const name: unknown = info === null ? context.getParameter(context.RENDERER) : context.getParameter(info.UNMASKED_RENDERER_WEBGL);
    if (typeof name === "string" && SOFTWARE_RENDERER.test(name)) return undefined;
  } catch {
    // No name to read: the context is taken as it is.
  }

  let program: WebGLProgram | null = null;
  let positionBuffer: WebGLBuffer | null = null;
  let colorBuffer: WebGLBuffer | null = null;
  let shadowBuffer: WebGLBuffer | null = null;
  let shadowCount = 0;
  let shadowColor: readonly [number, number, number, number] = [0, 0, 0, 0];
  let matrixAt: WebGLUniformLocation | null = null;
  let positionAt = -1;
  let colorAt = -1;
  let vertexCount = 0;
  let owner: object | undefined;
  let key: string | undefined;
  let lost = false;
  let destroyed = false;

  /** Compiles the program and makes the buffers; false when the card refuses. */
  const setUp = (): boolean => {
    const compile = (type: number, source: string): WebGLShader | null => {
      const shader = context.createShader(type);
      if (shader === null) return null;
      context.shaderSource(shader, source);
      context.compileShader(shader);
      if (context.getShaderParameter(shader, context.COMPILE_STATUS) !== true) {
        context.deleteShader(shader);
        return null;
      }
      return shader;
    };
    const vertex = compile(context.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = compile(context.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const made = context.createProgram();
    if (vertex === null || fragment === null || made === null) return false;
    context.attachShader(made, vertex);
    context.attachShader(made, fragment);
    context.linkProgram(made);
    if (context.getProgramParameter(made, context.LINK_STATUS) !== true) return false;
    program = made;
    positionAt = context.getAttribLocation(made, "aPosition");
    colorAt = context.getAttribLocation(made, "aColor");
    matrixAt = context.getUniformLocation(made, "uMatrix");
    positionBuffer = context.createBuffer();
    colorBuffer = context.createBuffer();
    shadowBuffer = context.createBuffer();
    owner = undefined;
    key = undefined;
    return positionAt >= 0 && colorAt >= 0 && matrixAt !== null && positionBuffer !== null && colorBuffer !== null && shadowBuffer !== null;
  };

  let ready = false;
  try {
    ready = setUp();
  } catch {
    ready = false;
  }
  if (!ready) return undefined;

  canvas.addEventListener?.("webglcontextlost", (event) => {
    // Without this the context is never given back.
    event.preventDefault();
    lost = true;
  });
  canvas.addEventListener?.("webglcontextrestored", () => {
    lost = false;
    try {
      ready = setUp();
    } catch {
      ready = false;
    }
  });

  return {
    paint(frame: BlockLayerFrame, part: BlockLayerPart = "all"): ImageHandle | undefined {
      if (destroyed || lost || !ready || context.isContextLost()) return undefined;
      try {
        let ratio = frame.pixelRatio > 0 ? frame.pixelRatio : 1;
        const longest = Math.max(frame.cssWidth, frame.cssHeight) * ratio;
        if (longest > BLOCK_LAYER_MAX_SIDE) ratio *= BLOCK_LAYER_MAX_SIDE / longest;
        const pixelWidth = Math.max(1, Math.round(frame.cssWidth * ratio));
        const pixelHeight = Math.max(1, Math.round(frame.cssHeight * ratio));
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
        if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

        if (owner !== frame.meshOwner || key !== frame.meshKey) {
          const mesh = frame.mesh();
          context.bindBuffer(context.ARRAY_BUFFER, positionBuffer);
          context.bufferData(context.ARRAY_BUFFER, mesh.positions, context.STATIC_DRAW);
          context.bindBuffer(context.ARRAY_BUFFER, colorBuffer);
          context.bufferData(context.ARRAY_BUFFER, mesh.colors, context.STATIC_DRAW);
          vertexCount = mesh.vertexCount;
          context.bindBuffer(context.ARRAY_BUFFER, shadowBuffer);
          context.bufferData(context.ARRAY_BUFFER, mesh.shadowPositions, context.STATIC_DRAW);
          shadowCount = mesh.shadowVertexCount;
          shadowColor = mesh.shadowColor;
          owner = frame.meshOwner;
          key = frame.meshKey;
        }

        context.viewport(0, 0, pixelWidth, pixelHeight);
        context.clearColor(0, 0, 0, 0);
        context.clearDepth(1);
        context.clearStencil(0);
        context.clear(context.COLOR_BUFFER_BIT | context.DEPTH_BUFFER_BIT | context.STENCIL_BUFFER_BIT);
        context.disable(context.CULL_FACE);
        const shadows = part !== "blocks" && shadowCount > 0;
        const blocks = part !== "shadows" && vertexCount > 0;
        if (shadows || blocks) {
          context.useProgram(program);
          context.uniformMatrix4fv(matrixAt, false, frame.matrix);
        }
        if (shadows) {
          // The shadows first, flat on the ground: each pixel is darkened by the first shadow
          // that reaches it and marked, and a second shadow on a marked pixel is not drawn.
          context.disable(context.DEPTH_TEST);
          context.enable(context.STENCIL_TEST);
          context.stencilFunc(context.NOTEQUAL, 1, 0xff);
          context.stencilOp(context.KEEP, context.KEEP, context.REPLACE);
          context.enable(context.BLEND);
          context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA);
          context.bindBuffer(context.ARRAY_BUFFER, shadowBuffer);
          context.enableVertexAttribArray(positionAt);
          context.vertexAttribPointer(positionAt, 3, context.FLOAT, false, 0, 0);
          context.disableVertexAttribArray(colorAt);
          context.vertexAttrib4f(colorAt, shadowColor[0] / 255, shadowColor[1] / 255, shadowColor[2] / 255, shadowColor[3] / 255);
          context.drawArrays(context.TRIANGLES, 0, shadowCount);
          context.disable(context.STENCIL_TEST);
        }
        if (blocks) {
          context.enable(context.DEPTH_TEST);
          context.depthFunc(context.LEQUAL);
          context.disable(context.BLEND);
          context.bindBuffer(context.ARRAY_BUFFER, positionBuffer);
          context.enableVertexAttribArray(positionAt);
          context.vertexAttribPointer(positionAt, 3, context.FLOAT, false, 0, 0);
          context.bindBuffer(context.ARRAY_BUFFER, colorBuffer);
          context.enableVertexAttribArray(colorAt);
          context.vertexAttribPointer(colorAt, 4, context.UNSIGNED_BYTE, true, 0, 0);
          context.drawArrays(context.TRIANGLES, 0, vertexCount);
        }
        return canvas;
      } catch {
        return undefined;
      }
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      try {
        context.deleteBuffer(positionBuffer);
        context.deleteBuffer(colorBuffer);
        context.deleteBuffer(shadowBuffer);
        context.deleteProgram(program);
      } catch {
        // Nothing to free on a context that is gone.
      }
    },
  };
}

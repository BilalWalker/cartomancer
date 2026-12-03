// Camera and the world-to-screen transforms. Pure math, no canvas.
// Screen_Convention: x grows right, y grows down. A positive rotation turns
// the world clockwise on the screen about the centre of the viewport.
//
// screen = viewportCentre + R(rotation) * zoom * (world - cameraCentre)

import {
  badNumber,
  badPoint,
  badSize,
  outOfRange,
  type ViewError,
} from "./view-errors.js";

/** A point in world units or in CSS pixels. */
export interface Point {
  x: number;
  y: number;
}

/** The view onto the world. */
export interface Camera {
  /** World x of the point shown at the centre of the viewport. */
  centerX: number;
  /** World y of the point shown at the centre of the viewport. */
  centerY: number;
  /** CSS pixels per world unit, 0.001 to 1000. */
  zoom: number;
  /** Clockwise turn of the world on the screen, in degrees; any finite value. */
  rotationDegrees: number;
  /** Viewport width in CSS pixels, 1 to 16384. */
  viewportWidth: number;
  /** Viewport height in CSS pixels, 1 to 16384. */
  viewportHeight: number;
}

export const MIN_ZOOM = 0.001;
export const MAX_ZOOM = 1000;
export const MIN_VIEWPORT_SIZE = 1;
export const MAX_VIEWPORT_SIZE = 16384;

const DEFAULT_CAMERA: Camera = {
  centerX: 0,
  centerY: 0,
  zoom: 1,
  rotationDegrees: 0,
  viewportWidth: 300,
  viewportHeight: 300,
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * The camera that last passed `validateCamera`, field by field. A view checks
 * the same camera for every point it projects, thousands of times a frame, so
 * a camera equal to the last good one is passed without checking it again.
 */
const lastGood = { centerX: NaN, centerY: NaN, rotationDegrees: NaN, zoom: NaN, viewportWidth: NaN, viewportHeight: NaN };

/** Returns a ViewError for the first unusable field of the camera, or undefined. */
export function validateCamera(camera: Camera): ViewError | undefined {
  if (
    camera.centerX === lastGood.centerX &&
    camera.centerY === lastGood.centerY &&
    camera.rotationDegrees === lastGood.rotationDegrees &&
    camera.zoom === lastGood.zoom &&
    camera.viewportWidth === lastGood.viewportWidth &&
    camera.viewportHeight === lastGood.viewportHeight
  ) {
    return undefined;
  }
  const error = checkCamera(camera);
  if (error === undefined) {
    lastGood.centerX = camera.centerX;
    lastGood.centerY = camera.centerY;
    lastGood.rotationDegrees = camera.rotationDegrees;
    lastGood.zoom = camera.zoom;
    lastGood.viewportWidth = camera.viewportWidth;
    lastGood.viewportHeight = camera.viewportHeight;
  }
  return error;
}

function checkCamera(camera: Camera): ViewError | undefined {
  if (!isFiniteNumber(camera.centerX)) return badNumber("camera centre x");
  if (!isFiniteNumber(camera.centerY)) return badNumber("camera centre y");
  if (!isFiniteNumber(camera.rotationDegrees)) return badNumber("rotation");
  if (!isFiniteNumber(camera.zoom) || camera.zoom < MIN_ZOOM || camera.zoom > MAX_ZOOM) {
    return outOfRange("zoom", `a number from ${MIN_ZOOM} to ${MAX_ZOOM}`);
  }
  if (
    !isFiniteNumber(camera.viewportWidth) ||
    camera.viewportWidth < MIN_VIEWPORT_SIZE ||
    camera.viewportWidth > MAX_VIEWPORT_SIZE
  ) {
    return badSize("viewport width", MIN_VIEWPORT_SIZE, MAX_VIEWPORT_SIZE);
  }
  if (
    !isFiniteNumber(camera.viewportHeight) ||
    camera.viewportHeight < MIN_VIEWPORT_SIZE ||
    camera.viewportHeight > MAX_VIEWPORT_SIZE
  ) {
    return badSize("viewport height", MIN_VIEWPORT_SIZE, MAX_VIEWPORT_SIZE);
  }
  return undefined;
}

/** Builds a camera from the given fields; missing fields take defaults. */
export function createCamera(init: Partial<Camera> = {}): Camera | ViewError {
  const camera: Camera = { ...DEFAULT_CAMERA };
  for (const key of Object.keys(DEFAULT_CAMERA) as (keyof Camera)[]) {
    if (key in init) camera[key] = init[key] as number;
  }
  return validateCamera(camera) ?? camera;
}

/** The parts of the last rotation asked for: every point of a frame asks for the same one. */
let lastRotation = NaN;
let lastParts = { cos: 1, sin: 0 };

export function rotationParts(rotationDegrees: number): { cos: number; sin: number } {
  if (rotationDegrees === lastRotation) return lastParts;
  const radians = ((rotationDegrees % 360) * Math.PI) / 180;
  lastParts = { cos: Math.cos(radians), sin: Math.sin(radians) };
  lastRotation = rotationDegrees;
  return lastParts;
}

function validatePoint(point: Point, name: string): ViewError | undefined {
  if (
    typeof point !== "object" ||
    point === null ||
    !isFiniteNumber(point.x) ||
    !isFiniteNumber(point.y)
  ) {
    return badPoint(name);
  }
  return undefined;
}

/** Maps a world point to a screen point in CSS pixels. */
export function worldToScreen(camera: Camera, point: Point): Point | ViewError {
  const cameraError = validateCamera(camera);
  if (cameraError) return cameraError;
  const pointError = validatePoint(point, "world point");
  if (pointError) return pointError;
  const { cos, sin } = rotationParts(camera.rotationDegrees);
  const dx = (point.x - camera.centerX) * camera.zoom;
  const dy = (point.y - camera.centerY) * camera.zoom;
  return {
    x: camera.viewportWidth / 2 + cos * dx - sin * dy,
    y: camera.viewportHeight / 2 + sin * dx + cos * dy,
  };
}

/**
 * Moves the camera so that what was under a pointer stays under it after the
 * pointer moved by `screenDelta` CSS pixels. An unusable camera or delta
 * returns a ViewError and the given camera is not changed.
 */
export function panCamera(
  camera: Camera,
  screenDelta: { dx: number; dy: number },
): Camera | ViewError {
  const cameraError = validateCamera(camera);
  if (cameraError) return cameraError;
  if (
    typeof screenDelta !== "object" ||
    screenDelta === null ||
    !isFiniteNumber(screenDelta.dx) ||
    !isFiniteNumber(screenDelta.dy)
  ) {
    return badPoint("pan distance");
  }
  const { cos, sin } = rotationParts(camera.rotationDegrees);
  const wx = (cos * screenDelta.dx + sin * screenDelta.dy) / camera.zoom;
  const wy = (-sin * screenDelta.dx + cos * screenDelta.dy) / camera.zoom;
  return { ...camera, centerX: camera.centerX - wx, centerY: camera.centerY - wy };
}

/**
 * Multiplies the zoom by `factor` (a finite number above 0) and keeps the
 * world point under `anchor` (CSS pixels) fixed on the screen. The new zoom
 * is held within 0.001 to 1000. An unusable camera, anchor or factor returns
 * a ViewError and the given camera is not changed.
 */
export function zoomCamera(
  camera: Camera,
  anchor: Point,
  factor: number,
): Camera | ViewError {
  const cameraError = validateCamera(camera);
  if (cameraError) return cameraError;
  const anchorError = validatePoint(anchor, "zoom anchor");
  if (anchorError) return anchorError;
  if (!isFiniteNumber(factor)) return badNumber("zoom factor");
  if (factor <= 0) return outOfRange("zoom factor", "a number above 0");
  const world = screenToWorld(camera, anchor) as Point;
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, camera.zoom * factor));
  const { cos, sin } = rotationParts(camera.rotationDegrees);
  const sx = anchor.x - camera.viewportWidth / 2;
  const sy = anchor.y - camera.viewportHeight / 2;
  return {
    ...camera,
    zoom,
    centerX: world.x - (cos * sx + sin * sy) / zoom,
    centerY: world.y - (-sin * sx + cos * sy) / zoom,
  };
}

/** Maps a screen point in CSS pixels to a world point. */
export function screenToWorld(camera: Camera, point: Point): Point | ViewError {
  const cameraError = validateCamera(camera);
  if (cameraError) return cameraError;
  const pointError = validatePoint(point, "screen point");
  if (pointError) return pointError;
  const { cos, sin } = rotationParts(camera.rotationDegrees);
  const sx = point.x - camera.viewportWidth / 2;
  const sy = point.y - camera.viewportHeight / 2;
  return {
    x: camera.centerX + (cos * sx + sin * sy) / camera.zoom,
    y: camera.centerY + (-sin * sx + cos * sy) / camera.zoom,
  };
}

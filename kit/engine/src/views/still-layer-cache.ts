// The still-layer cache. The Below_Group (ground to blocked road marks) and
// the Above_Group (place markers and labels) are drawn into two offscreen
// Canvas_Layers and drawn onto the canvas again while their Layer_Key is
// unchanged. The route line, the destination marker and the player marker
// are drawn directly in every frame. Names no browser global.

import type { Camera } from "./camera.js";
import type { CanvasInterface, CanvasLayer } from "./canvas-interface.js";
import {
  cameraProblem,
  drawAboveGroup,
  drawBelowGroup,
  drawMapLayers,
  drawPlayerLayer,
  drawRouteOverlay,
  type DrawMapLayersInput,
} from "./draw-map-layers.js";
import {
  drawTiltedAboveGroup,
  drawTiltedBelowGroup,
  drawTiltedMapLayers,
  drawTiltedPlayerLayer,
  drawTiltedRouteOverlay,
  tiltedCameraProblem,
  type DrawTiltedMapLayersInput,
} from "./draw-tilted-map-layers.js";
import { isViewError, notice, type Notice } from "./view-errors.js";

/** The inputs of the Layer_Key, as the View knows them. */
export interface StillKeyInputs {
  /** The View's count of Maps set. */
  mapVersion: number;
  /** The View's count of Resolved_Style changes. */
  styleVersion: number;
  camera: Camera;
  /** `canvas.getPixelRatio()`. */
  pixelRatio: number;
  /** The Image_Signature; "" when the Map has no picture reference. */
  imagesSignature: string;
  /** Read by the Above_Group only. */
  destinationPlaceId?: string;
  /** The tilt angle of a tilted view; absent for a flat view. */
  tiltAngleDegrees?: number;
  /** `blockDetailKey` of a tilted view; absent for a flat view. Read by the Below_Group only. */
  blockDetailKey?: string;
}

type Group = "below" | "above";

const CACHE_OFF = "The still-layer cache is off, so the map is drawn directly:";

/** A copy of the key values; compared by exact equality. */
interface StoredKey {
  mapVersion: number;
  styleVersion: number;
  centerX: number;
  centerY: number;
  zoom: number;
  rotationDegrees: number;
  viewportWidth: number;
  viewportHeight: number;
  pixelRatio: number;
  imagesSignature: string;
  destinationPlaceId: string | undefined;
  tiltAngleDegrees: number | undefined;
  blockDetailKey: string | undefined;
}

function storeKey(k: StillKeyInputs, group: Group): StoredKey {
  return {
    mapVersion: k.mapVersion,
    styleVersion: k.styleVersion,
    centerX: k.camera.centerX,
    centerY: k.camera.centerY,
    zoom: k.camera.zoom,
    rotationDegrees: k.camera.rotationDegrees,
    viewportWidth: k.camera.viewportWidth,
    viewportHeight: k.camera.viewportHeight,
    pixelRatio: k.pixelRatio,
    imagesSignature: k.imagesSignature,
    destinationPlaceId: group === "above" ? k.destinationPlaceId : undefined,
    tiltAngleDegrees: k.tiltAngleDegrees,
    blockDetailKey: group === "below" ? k.blockDetailKey : undefined,
  };
}

function sameKey(a: StoredKey | undefined, b: StoredKey): boolean {
  return (
    a !== undefined &&
    a.mapVersion === b.mapVersion &&
    a.styleVersion === b.styleVersion &&
    a.centerX === b.centerX &&
    a.centerY === b.centerY &&
    a.zoom === b.zoom &&
    a.rotationDegrees === b.rotationDegrees &&
    a.viewportWidth === b.viewportWidth &&
    a.viewportHeight === b.viewportHeight &&
    a.pixelRatio === b.pixelRatio &&
    a.imagesSignature === b.imagesSignature &&
    a.destinationPlaceId === b.destinationPlaceId &&
    a.tiltAngleDegrees === b.tiltAngleDegrees &&
    a.blockDetailKey === b.blockDetailKey
  );
}

interface Slot {
  layer: CanvasLayer | undefined;
  /** The CSS size and ratio the layer was made for. */
  made: { width: number; height: number; ratio: number } | undefined;
  /** The key of the content, when the layer has content. */
  key: StoredKey | undefined;
  notices: Notice[];
  /** The key of the last failed attempt to make the layer. */
  failedKey: StoredKey | undefined;
}

function emptySlot(): Slot {
  return { layer: undefined, made: undefined, key: undefined, notices: [], failedKey: undefined };
}

/** Holds the two Canvas_Layers of one View. */
export class StillLayerCache {
  private slots: Record<Group, Slot> = { below: emptySlot(), above: emptySlot() };

  /** @internal */
  slot(group: Group): Slot {
    return this.slots[group];
  }

  /** The layer of the Below_Group, when one exists. */
  get belowLayer(): CanvasLayer | undefined {
    return this.slots.below.layer;
  }

  /** The layer of the Above_Group, when one exists. */
  get aboveLayer(): CanvasLayer | undefined {
    return this.slots.above.layer;
  }

  /** Releases both layers. The cache can be used again. */
  release(): void {
    for (const slot of [this.slots.below, this.slots.above]) {
      slot.layer?.release();
    }
    this.slots = { below: emptySlot(), above: emptySlot() };
  }
}

function drawGroup<I extends DrawMapLayersInput>(
  canvas: CanvasInterface,
  input: I,
  cache: StillLayerCache,
  keyInputs: StillKeyInputs,
  group: Group,
  draw: (target: CanvasInterface, from: I) => Notice[],
): Notice[] {
  const slot = cache.slot(group);
  const key = storeKey(keyInputs, group);
  const camera = keyInputs.camera;

  if (slot.layer !== undefined && sameKey(slot.key, key)) {
    drawLayer(canvas, slot.layer);
    return slot.notices.slice();
  }
  if (sameKey(slot.failedKey, key)) return draw(canvas, input);

  const made = { width: camera.viewportWidth, height: camera.viewportHeight, ratio: keyInputs.pixelRatio };
  const reusable =
    slot.layer !== undefined &&
    slot.made !== undefined &&
    slot.made.width === made.width &&
    slot.made.height === made.height &&
    slot.made.ratio === made.ratio;
  let layer = slot.layer;
  if (!reusable) {
    layer?.release();
    slot.layer = undefined;
    slot.made = undefined;
    slot.key = undefined;
    const created = canvas.createLayer(made.width, made.height);
    if (isViewError(created)) {
      slot.failedKey = key;
      const off = notice(`${CACHE_OFF} ${created.message}`);
      return [...draw(canvas, input), off];
    }
    layer = created;
    slot.layer = layer;
    slot.made = made;
  }
  if (layer === undefined) return draw(canvas, input);
  slot.key = undefined;
  layer.clear();
  const notices = draw(layer.canvas, input);
  slot.key = key;
  slot.notices = notices.slice();
  slot.failedKey = undefined;
  drawLayer(canvas, layer);
  return notices;
}

function drawLayer(canvas: CanvasInterface, layer: CanvasLayer): void {
  canvas.drawImage(layer.image, 0, 0, layer.pixelWidth / layer.pixelRatio, layer.pixelHeight / layer.pixelRatio);
}

/**
 * Draws the layers of `drawMapLayers` with the same calls, Below_Group and
 * Above_Group through their Canvas_Layers. With `useCache` false, or an
 * unusable camera, nothing is created, cleared or drawn from a layer.
 */
export function drawMapLayersCached(
  canvas: CanvasInterface,
  input: DrawMapLayersInput,
  cache: StillLayerCache,
  keyInputs: StillKeyInputs,
  useCache: boolean,
): Notice[] {
  if (!useCache) return drawMapLayers(canvas, input);
  const problem = cameraProblem(input.camera);
  if (problem !== undefined) return problem;
  return sayCacheOffOnce([
    ...drawGroup(canvas, input, cache, keyInputs, "below", drawBelowGroup),
    ...drawRouteOverlay(canvas, input),
    ...drawGroup(canvas, input, cache, keyInputs, "above", drawAboveGroup),
    ...drawPlayerLayer(canvas, input),
  ]);
}

/**
 * The tilted counterpart of `drawMapLayersCached`: the same two cached
 * groups and two live layers, drawn by the tilted layer functions. The
 * caller puts the tilt angle and the block detail key in `keyInputs`.
 */
export function drawTiltedMapLayersCached(
  canvas: CanvasInterface,
  input: DrawTiltedMapLayersInput,
  cache: StillLayerCache,
  keyInputs: StillKeyInputs,
  useCache: boolean,
): Notice[] {
  if (!useCache) return drawTiltedMapLayers(canvas, input);
  const problem = tiltedCameraProblem(input);
  if (problem !== undefined) return problem;
  return sayCacheOffOnce([
    ...drawGroup(canvas, input, cache, keyInputs, "below", drawTiltedBelowGroup),
    ...drawTiltedRouteOverlay(canvas, input),
    ...drawGroup(canvas, input, cache, keyInputs, "above", drawTiltedAboveGroup),
    ...drawTiltedPlayerLayer(canvas, input),
  ]);
}

/** When both groups are refused for the same reason, say it once. */
function sayCacheOffOnce(all: Notice[]): Notice[] {
  const seen = new Set<string>();
  return all.filter((n) => {
    if (!n.message.startsWith(CACHE_OFF)) return true;
    if (seen.has(n.message)) return false;
    seen.add(n.message);
    return true;
  });
}

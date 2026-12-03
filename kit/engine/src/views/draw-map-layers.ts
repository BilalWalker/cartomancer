// Draws the layers of the Full_Map and the Minimap in one fixed order:
// ground, blocked areas, flat props, road outlines, road fills, blocked
// road marks, route line, destination marker, place markers, place
// labels, player marker.
//
// The world layers draw under the camera transform. Place labels draw in
// screen coordinates (CSS pixels), so they are drawn outside that transform.

import type { EngineMap, Position, PropData, Route } from "../types.js";
import { drawFlatBlockShadows } from "./block-drawing.js";
import { blockHeightOf, RAISED_KINDS } from "./block-height.js";
import { validateCamera, worldToScreen, type Camera } from "./camera.js";
import type { CanvasInterface } from "./canvas-interface.js";
import { createPictureResolver, type ImageLookup } from "./image-lookup.js";
import {
  drawBackgroundPicture,
  drawBlockedAreas,
  drawFlatProps,
  drawGround,
  drawGroundAreas,
  type WorldRegion,
} from "./layers-areas.js";
import { drawPlaceMarkers, layoutPlaceLabels, paintPlaceLabels, PLACE_MARKER_CLEAR_PX } from "./layers-places.js";
import { drawRoadLabels } from "./road-labels.js";
import {
  drawBlockedRoadMarks,
  drawRoadFills,
  drawRoadOutlines,
} from "./layers-roads.js";
import { drawDestinationMarker, drawPlayerMarker, drawRouteLine } from "./layers-route.js";
import type { PlayerMarker } from "./player-marker.js";
import type { ResolvedStyle } from "./style.js";
import { notice, type Notice } from "./view-errors.js";
import { visibleRegion, type VisibleSet } from "./visible-set.js";

/** The layers, in the order they are drawn. */
export const LAYER_ORDER = [
  "ground",
  "backgroundPicture",
  "blockedAreas",
  "flatProps",
  "roadOutlines",
  "roadFills",
  "blockedRoadMarks",
  "routeLine",
  "destinationMarker",
  "placeMarkers",
  "placeLabels",
  "playerMarker",
] as const;

export type LayerName = (typeof LAYER_ORDER)[number];

export interface DrawMapLayersInput {
  map: EngineMap;
  style: ResolvedStyle;
  camera: Camera;
  /** The items to draw, from `computeVisibleSet`. */
  visible: VisibleSet;
  /** The part of the route not yet travelled; none when no route is active. */
  remainingRoute?: Route;
  position: Position;
  destinationPlaceId?: string;
  /** Loaded pictures for picture props; without it they are drawn as placeholders. */
  images?: ImageLookup;
  /** The shape drawn for the player. Default "arrow". */
  playerMarker?: PlayerMarker;
  /** Called just before each layer is drawn; tests use it to split the call log by layer. */
  onLayer?: (layer: LayerName) => void;
  /** Write the names of named streets along them. Off by default (a minimap is too small for them). */
  roadLabels?: boolean;
  /**
   * Draw the shadow each raised block (a building, house, tower or wall
   * block) throws on the ground and the roads, and the blocks themselves
   * after the roads so each stands on the shadows. Off by default.
   */
  blockShadows?: boolean;
}

/** The visible props in two lists: the raised blocks with a usable footprint and height, and the rest. */
function splitRaised(props: readonly PropData[]): { raised: { prop: PropData; height: number }[]; rest: PropData[] } {
  const raised: { prop: PropData; height: number }[] = [];
  const rest: PropData[] = [];
  for (const prop of props) {
    const usable =
      RAISED_KINDS.includes(prop.kind) &&
      Number.isFinite(prop.x) &&
      Number.isFinite(prop.y) &&
      Number.isFinite(prop.width) &&
      prop.width > 0 &&
      Number.isFinite(prop.height) &&
      prop.height > 0 &&
      Number.isFinite(prop.rotationDegrees);
    const height = usable ? blockHeightOf(prop, {}) : undefined;
    if (typeof height === "number" && height > 0) raised.push({ prop, height });
    else rest.push(prop);
  }
  return { raised, rest };
}

function applyCameraTransform(canvas: CanvasInterface, camera: Camera): void {
  canvas.translate(camera.viewportWidth / 2, camera.viewportHeight / 2);
  canvas.rotate((camera.rotationDegrees * Math.PI) / 180);
  canvas.scale(camera.zoom, camera.zoom);
  canvas.translate(-camera.centerX, -camera.centerY);
}

/**
 * The notice for a camera that cannot be drawn (the same notice every
 * group function and the cache return), or undefined when it can.
 */
export function cameraProblem(camera: Camera): Notice[] | undefined {
  const cameraError = validateCamera(camera);
  if (cameraError !== undefined) {
    return [notice(`${cameraError.message} Nothing was drawn.`)];
  }
  const region = visibleRegion(camera, 0);
  if ("message" in region) return [notice(`${region.message} Nothing was drawn.`)];
  return undefined;
}

function regionOf(camera: Camera): WorldRegion {
  return visibleRegion(camera, 0) as WorldRegion;
}

function belowGroup(canvas: CanvasInterface, input: DrawMapLayersInput, region: WorldRegion): Notice[] {
  const { map, style, camera, visible } = input;
  const mark = input.onLayer ?? ((): void => {});
  const notices: Notice[] = [];
  const resolve = createPictureResolver(input.images);
  const areas = map.blockedAreas.filter((a) => visible.blockedAreaIds.has(a.id));
  const props = map.props.filter((p) => visible.propIds.has(p.id));
  canvas.save();
  applyCameraTransform(canvas, camera);
  mark("ground");
  notices.push(...drawGround(canvas, style, region));
  drawGroundAreas(canvas, map.groundAreas, region);
  mark("backgroundPicture");
  notices.push(...drawBackgroundPicture(canvas, map.backgroundPicture, resolve, region));
  mark("blockedAreas");
  notices.push(...drawBlockedAreas(canvas, style, areas, camera.zoom));
  mark("flatProps");
  // With shadows the raised blocks wait until the roads are drawn: a shadow falls on a road, and a
  // block stands on the shadows.
  const split = input.blockShadows === true ? splitRaised(props) : undefined;
  notices.push(...drawFlatProps(canvas, style, split === undefined ? props : split.rest, camera.zoom, resolve));
  mark("roadOutlines");
  notices.push(...drawRoadOutlines(canvas, map, visible.roadIds, camera, style));
  mark("roadFills");
  notices.push(...drawRoadFills(canvas, map, visible.roadIds, camera, style));
  mark("blockedRoadMarks");
  notices.push(...drawBlockedRoadMarks(canvas, map, visible.roadIds, camera, style));
  if (split !== undefined && split.raised.length > 0) {
    drawFlatBlockShadows(canvas, style, split.raised);
    notices.push(
      ...drawFlatProps(
        canvas,
        style,
        split.raised.map((block) => block.prop),
        camera.zoom,
        resolve,
      ),
    );
  }
  canvas.restore();
  return notices;
}

function routeOverlay(canvas: CanvasInterface, input: DrawMapLayersInput): Notice[] {
  const { style, camera, remainingRoute } = input;
  const mark = input.onLayer ?? ((): void => {});
  const notices: Notice[] = [];
  canvas.save();
  applyCameraTransform(canvas, camera);
  mark("routeLine");
  notices.push(...drawRouteLine(canvas, remainingRoute, camera, style));
  mark("destinationMarker");
  notices.push(...drawDestinationMarker(canvas, remainingRoute, camera, style));
  canvas.restore();
  return notices;
}

function aboveGroup(canvas: CanvasInterface, input: DrawMapLayersInput): Notice[] {
  const { map, style, camera, visible, destinationPlaceId } = input;
  const mark = input.onLayer ?? ((): void => {});
  const notices: Notice[] = [];
  const places = map.places.filter((p) => visible.placeIds.has(p.id));
  canvas.save();
  applyCameraTransform(canvas, camera);
  mark("placeMarkers");
  notices.push(...drawPlaceMarkers(canvas, style, places, camera));
  canvas.restore();
  mark("placeLabels");
  // The place labels are worked out first, so the street names can keep clear of them and of the
  // markers; the names are written, and the place labels are painted over whatever is left.
  const layout = layoutPlaceLabels(canvas, places, camera, destinationPlaceId);
  if (input.roadLabels === true) {
    notices.push(
      ...drawRoadLabels(canvas, map, style, camera, (point) => worldToScreen(camera, point), {
        roadIds: visible.roadIds,
        avoidRects: layout.labels.map((label) => label.rect),
        avoidDiscs: layout.markers.map((m) => ({ x: m.x, y: m.y, r: PLACE_MARKER_CLEAR_PX })),
      }),
    );
  }
  paintPlaceLabels(canvas, style, layout);
  notices.push(...layout.notices);
  return notices;
}

function playerLayer(canvas: CanvasInterface, input: DrawMapLayersInput): Notice[] {
  const { style, camera, position } = input;
  const mark = input.onLayer ?? ((): void => {});
  const notices: Notice[] = [];
  canvas.save();
  applyCameraTransform(canvas, camera);
  mark("playerMarker");
  notices.push(...drawPlayerMarker(canvas, position, camera, style, undefined, input.playerMarker));
  canvas.restore();
  return notices;
}

/** Ground, picture, areas, flat props, road outlines and fills, blocked road marks. */
export function drawBelowGroup(canvas: CanvasInterface, input: DrawMapLayersInput): Notice[] {
  return cameraProblem(input.camera) ?? belowGroup(canvas, input, regionOf(input.camera));
}

/** Route line and destination marker. */
export function drawRouteOverlay(canvas: CanvasInterface, input: DrawMapLayersInput): Notice[] {
  return cameraProblem(input.camera) ?? routeOverlay(canvas, input);
}

/** Place markers and place labels. */
export function drawAboveGroup(canvas: CanvasInterface, input: DrawMapLayersInput): Notice[] {
  return cameraProblem(input.camera) ?? aboveGroup(canvas, input);
}

/** The player marker. */
export function drawPlayerLayer(canvas: CanvasInterface, input: DrawMapLayersInput): Notice[] {
  return cameraProblem(input.camera) ?? playerLayer(canvas, input);
}

/** Draws every layer once, in the fixed order. Returns the notices the layers report. */
export function drawMapLayers(canvas: CanvasInterface, input: DrawMapLayersInput): Notice[] {
  const problem = cameraProblem(input.camera);
  if (problem !== undefined) return problem;
  return [
    ...belowGroup(canvas, input, regionOf(input.camera)),
    ...routeOverlay(canvas, input),
    ...aboveGroup(canvas, input),
    ...playerLayer(canvas, input),
  ];
}

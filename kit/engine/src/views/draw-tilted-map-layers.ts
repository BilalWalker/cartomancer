// The tilted counterpart of draw-map-layers.ts, used by the full map when it
// is tilted. The same four groups, in the same order: the below group (ground,
// blocked areas, flat props, road outlines and fills, blocked road marks, then
// the raised blocks with their shadows), the route overlay, the above group
// (place markers and labels) and the player marker. Every layer is drawn point
// by point in screen space (CSS pixels) under the identity transform, through
// the functions of tilted-ground.ts and the shared Block_Drawing. The shadows
// are drawn by Block_Drawing after the road fills and before the route line.

import type { PropData } from "../types.js";
import { validateCamera } from "./camera.js";
import { blockCover, blockDetailKey, drawRaisedBlocks, type RaisedBlock, type ResolvedBlockDetail } from "./block-drawing.js";
import type { BlockLayer } from "./block-layer.js";
import { buildBlockMesh, HILL_KIND, TREE_KINDS } from "./block-mesh.js";
import { blockHeightOf, RAISED_KINDS } from "./block-height.js";
import type { CanvasInterface } from "./canvas-interface.js";
import type { DrawMapLayersInput } from "./draw-map-layers.js";
import { elevationAt, playerElevation } from "./elevation.js";
import { createPictureResolver, pictureRefOfKind } from "./image-lookup.js";
import { layoutPlaceLabels, paintPlaceLabels, PLACE_MARKER_CLEAR_PX } from "./layers-places.js";
import { drawRoadLabels } from "./road-labels.js";
import { drawTiltedBackgroundPicture, drawTiltedPictureProps } from "./tilted-pictures.js";
import {
  drawTiltedBlockedAreas,
  drawTiltedDestinationMarker,
  drawTiltedFlatProps,
  drawTiltedGround,
  drawTiltedGroundAreas,
  drawTiltedPlaceMarkers,
  drawTiltedPlayerMarker,
  drawTiltedRouteLine,
  type TiltedGroundView,
} from "./tilted-ground.js";
import { projectTilted, tiltedClipMatrix, validateTilt } from "./tilted-projection.js";
import {
  drawTiltedBlockedRoadMarks,
  drawTiltedRoadFills,
  drawTiltedRoadOutlines,
  drawTiltedRoadShapes,
} from "./tilted-roads.js";
import { isViewError, notice, type Notice } from "./view-errors.js";

/** What the tilted layers need: the flat input, plus the tilt and the block detail. */
export interface DrawTiltedMapLayersInput extends DrawMapLayersInput {
  /** From 20 to 70 degrees. */
  tiltAngleDegrees: number;
  /** The detail options of the raised blocks. */
  blockDetail: ResolvedBlockDetail;
  /**
   * A layer that draws the raised blocks and their shadows on the graphics
   * card (see block-layer.ts). Its picture is drawn where the blocks go;
   * when it cannot draw, the blocks are drawn in 2D as without it.
   */
  blockLayer?: BlockLayer;
  /** Changes when the blocks must be handed to the layer again for the same map (a new style). */
  blockMeshKey?: string;
}

/** The picture of every raised block of the map from the block layer; undefined without a layer or when it cannot draw. */
function blockPicture(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): unknown {
  const layer = input.blockLayer;
  if (layer === undefined) return undefined;
  const matrix = tiltedClipMatrix(input.camera, input.tiltAngleDegrees);
  if (isViewError(matrix)) return undefined;
  return layer.paint({
    mesh: () => {
      const blocks: { prop: PropData; height: number }[] = [];
      for (const prop of input.map.props) {
        if (!RAISED_KINDS.includes(prop.kind) || !hasUsableFootprint(prop)) continue;
        const height = blockHeightOf(prop, {});
        if (typeof height === "number") blocks.push({ prop, height });
      }
      return buildBlockMesh(blocks, input.style, input.blockDetail, {
        trees: input.map.props.filter((prop) => TREE_KINDS.includes(prop.kind)),
        hills: input.map.blockedAreas.filter((a) => a.kind === HILL_KIND).map((a) => a.polygon),
      });
    },
    meshOwner: input.map,
    meshKey: `${input.blockMeshKey ?? ""}|${blockDetailKey(input.blockDetail)}`,
    matrix,
    cssWidth: input.camera.viewportWidth,
    cssHeight: input.camera.viewportHeight,
    pixelRatio: canvas.getPixelRatio(),
  });
}

const noMark = (): void => {};

/**
 * The notice for a camera or tilt that cannot be drawn, or undefined when
 * both can. Every group function and the cache return the same notice.
 */
export function tiltedCameraProblem(input: DrawTiltedMapLayersInput): Notice[] | undefined {
  const error = validateCamera(input.camera) ?? validateTilt(input.tiltAngleDegrees);
  return error === undefined ? undefined : [notice(`${error.message} Nothing was drawn.`)];
}

function viewOf(input: DrawTiltedMapLayersInput): TiltedGroundView {
  return { camera: input.camera, tiltAngleDegrees: input.tiltAngleDegrees };
}

function hasUsableFootprint(prop: PropData): boolean {
  return (
    Number.isFinite(prop.x) &&
    Number.isFinite(prop.y) &&
    Number.isFinite(prop.width) &&
    prop.width > 0 &&
    Number.isFinite(prop.height) &&
    prop.height > 0 &&
    Number.isFinite(prop.rotationDegrees)
  );
}

function belowGroup(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  const { map, style, visible } = input;
  const mark = input.onLayer ?? noMark;
  const view = viewOf(input);
  const resolve = createPictureResolver(input.images);
  const notices: Notice[] = [];
  const areas = map.blockedAreas.filter((a) => visible.blockedAreaIds.has(a.id));
  const flat: PropData[] = [];
  const pictures: PropData[] = [];
  const raised: RaisedBlock[] = [];
  for (const prop of map.props) {
    if (!visible.propIds.has(prop.id)) continue;
    if (!RAISED_KINDS.includes(prop.kind) || !hasUsableFootprint(prop)) {
      (pictureRefOfKind(prop.kind) === undefined ? flat : pictures).push(prop);
      continue;
    }
    const height = blockHeightOf(prop, {});
    if (typeof height !== "number") {
      notices.push(height);
      flat.push(prop);
      continue;
    }
    raised.push({ id: prop.id, ground: { x: prop.x, y: prop.y }, prop, height });
  }
  canvas.save();
  mark("ground");
  notices.push(...drawTiltedGround(canvas, style, view));
  drawTiltedGroundAreas(canvas, map.groundAreas, view);
  mark("backgroundPicture");
  notices.push(...drawTiltedBackgroundPicture(canvas, map.backgroundPicture, resolve, view));
  mark("blockedAreas");
  notices.push(...drawTiltedBlockedAreas(canvas, style, areas, view));
  mark("flatProps");
  // A tree that the block layer stands up is not drawn flat as well.
  const standing = input.blockLayer !== undefined && input.blockDetail.trees === true;
  notices.push(...drawTiltedFlatProps(canvas, style, standing ? flat.filter((p) => !TREE_KINDS.includes(p.kind)) : flat, view));
  notices.push(...drawTiltedPictureProps(canvas, style, pictures, view, resolve));
  const shapes = input.blockDetail.roadShapes === true;
  mark("roadOutlines");
  notices.push(
    ...(shapes
      ? drawTiltedRoadShapes(canvas, map, visible.roadIds, view, style, "outlines")
      : drawTiltedRoadOutlines(canvas, map, visible.roadIds, view, style)),
  );
  mark("roadFills");
  notices.push(
    ...(shapes
      ? drawTiltedRoadShapes(canvas, map, visible.roadIds, view, style, "fills")
      : drawTiltedRoadFills(canvas, map, visible.roadIds, view, style)),
  );
  mark("blockedRoadMarks");
  notices.push(...drawTiltedBlockedRoadMarks(canvas, map, visible.roadIds, view, style));
  // Shadows, walls and roofs: after the road fills, before the route line. From the block layer
  // when there is one and it can draw, else in 2D.
  const picture = blockPicture(canvas, input);
  if (picture === undefined) notices.push(...drawRaisedBlocks(canvas, raised, view, style, input.blockDetail));
  else canvas.drawImage(picture, 0, 0, input.camera.viewportWidth, input.camera.viewportHeight);
  canvas.restore();
  return notices;
}

function routeOverlay(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  const { style, remainingRoute } = input;
  const mark = input.onLayer ?? noMark;
  const view = viewOf(input);
  const notices: Notice[] = [];
  canvas.save();
  mark("routeLine");
  notices.push(...drawTiltedRouteLine(canvas, remainingRoute, style, view, input.map));
  mark("destinationMarker");
  notices.push(...drawTiltedDestinationMarker(canvas, remainingRoute, style, view, input.map));
  canvas.restore();
  return notices;
}

function aboveGroup(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  const { map, style, camera, visible, destinationPlaceId } = input;
  const mark = input.onLayer ?? noMark;
  const places = map.places.filter((p) => visible.placeIds.has(p.id));
  const notices: Notice[] = [];
  canvas.save();
  mark("placeMarkers");
  notices.push(...drawTiltedPlaceMarkers(canvas, style, places, viewOf(input), input.map));
  canvas.restore();
  mark("placeLabels");
  // The place labels are worked out first, so the street names keep clear of them and of the markers.
  const layout = layoutPlaceLabels(canvas, places, camera, destinationPlaceId, undefined, (point) =>
    projectTilted(point, elevationAt(input.map, point), input.tiltAngleDegrees, camera),
  );
  if (input.roadLabels === true) {
    notices.push(
      ...drawRoadLabels(
        canvas,
        map,
        style,
        camera,
        (point, height) => projectTilted(point, height, input.tiltAngleDegrees, camera),
        {
          roadIds: visible.roadIds,
          avoidRects: layout.labels.map((label) => label.rect),
          avoidDiscs: layout.markers.map((m) => ({ x: m.x, y: m.y, r: PLACE_MARKER_CLEAR_PX })),
          covered: blockCover(() => {
            const blocks: { prop: PropData; height: number }[] = [];
            for (const prop of map.props) {
              if (!visible.propIds.has(prop.id) || !RAISED_KINDS.includes(prop.kind) || !hasUsableFootprint(prop)) continue;
              const height = blockHeightOf(prop, {});
              if (typeof height === "number") blocks.push({ prop, height });
            }
            return blocks;
          }, viewOf(input)),
        },
      ),
    );
  }
  paintPlaceLabels(canvas, style, layout);
  notices.push(...layout.notices);
  return notices;
}

function playerLayer(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  const mark = input.onLayer ?? noMark;
  const notices: Notice[] = [];
  canvas.save();
  mark("playerMarker");
  notices.push(
    ...drawTiltedPlayerMarker(
      canvas,
      input.position,
      input.style,
      viewOf(input),
      undefined,
      input.playerMarker,
      playerElevation(input.map, input.position, input.remainingRoute),
    ),
  );
  canvas.restore();
  return notices;
}

/** Ground, picture, areas, flat props, roads, blocked road marks, then the raised blocks. */
export function drawTiltedBelowGroup(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  return tiltedCameraProblem(input) ?? belowGroup(canvas, input);
}

/** Route line and destination marker. */
export function drawTiltedRouteOverlay(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  return tiltedCameraProblem(input) ?? routeOverlay(canvas, input);
}

/** Place markers and place labels. */
export function drawTiltedAboveGroup(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  return tiltedCameraProblem(input) ?? aboveGroup(canvas, input);
}

/** The player marker. */
export function drawTiltedPlayerLayer(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  return tiltedCameraProblem(input) ?? playerLayer(canvas, input);
}

/** Draws every group once, in the fixed order. Returns the notices the layers report. */
export function drawTiltedMapLayers(canvas: CanvasInterface, input: DrawTiltedMapLayersInput): Notice[] {
  const problem = tiltedCameraProblem(input);
  if (problem !== undefined) return problem;
  return [
    ...belowGroup(canvas, input),
    ...routeOverlay(canvas, input),
    ...aboveGroup(canvas, input),
    ...playerLayer(canvas, input),
  ];
}

// The Tilted_View: a map seen from above at a slant under the
// Perspective_Projection, centred on the player with the heading up the screen
// and the player in the lower part of the viewport. Ground layers, roads and
// pictures are drawn point by point (or in depth bands for pictures) under the
// identity transform; raised blocks (buildings and similar props) are drawn
// afterwards, farther before nearer, each with a top face and the darker side
// faces that look towards the eye. It owns a camera that follows the player
// through `advanceCamera` and draws only when its FrameGate says a frame is
// due. No browser code.

import { elevationAt, playerElevation } from "./elevation.js";
import type { EngineMap, Position, PropData, Route } from "../types.js";
import type { Camera } from "./camera.js";
import { validateCamera } from "./camera.js";
import {
  blockCover,
  drawBlockShadows,
  drawRaisedBlocks,
  resolveBlockDetail,
  type BlockDetailOptions,
  type RaisedBlock,
  type ResolvedBlockDetail,
} from "./block-drawing.js";
import { blockHeightOf, largestBlockHeight, RAISED_KINDS, validateHeightFactor } from "./block-height.js";
import type { CanvasInterface } from "./canvas-interface.js";
import { drawIfDue, FrameGate } from "./frame-gate.js";
import {
  buildImagesSignature,
  collectPictureReferences,
  createPictureResolver,
  pictureRefOfKind,
  type ImageLookup,
} from "./image-lookup.js";
import { layoutPlaceLabels, paintPlaceLabels, PLACE_MARKER_CLEAR_PX } from "./layers-places.js";
import { drawRoadLabels } from "./road-labels.js";
import {
  ROUTE_LINE_MAX_WIDTH_PX,
  ROUTE_LINE_MIN_WIDTH_PX,
  validatePosition,
} from "./layers-route.js";
import { inspectMap } from "./map-inspect.js";
import { headingUpRotation } from "./minimap.js";
import { DEFAULT_PLAYER_MARKER, validatePlayerMarker, type PlayerMarker } from "./player-marker.js";
import {
  advanceCamera,
  DEFAULT_SMOOTHING_MS,
  FrameClock,
  validateSmoothingDuration,
} from "./smoothing.js";
import { resolveStyle, type ResolvedStyle } from "./style.js";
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
import { drawTiltedBackgroundPicture, drawTiltedPictureProps } from "./tilted-pictures.js";
import {
  drawTiltedBlockedRoadMarks,
  drawTiltedRoadFills,
  drawTiltedRoadShapes,
  drawTiltedRoadOutlines,
} from "./tilted-roads.js";
import {
  DEFAULT_TILT_DEGREES,
  PLAYER_ROW_FRACTION,
  projectTilted,
  tiltedVisibleRegion,
  validateTilt,
  tiltedClipMatrix,
} from "./tilted-projection.js";
import type { BlockLayer, BlockLayerPart } from "./block-layer.js";
import { buildBlockMesh, HILL_KIND, TREE_KINDS } from "./block-mesh.js";
import { badSize, isViewError, notice, type Notice, type ViewError } from "./view-errors.js";
import { buildSpatialIndex, computeVisibleSet, type SpatialIndex } from "./visible-set.js";

/** Default viewport size of a Tilted_View, in CSS pixels. */
export const DEFAULT_TILTED_WIDTH_PX = 400;
export const DEFAULT_TILTED_HEIGHT_PX = 300;

/** Default zoom, in CSS pixels per world unit. */
export const DEFAULT_TILTED_ZOOM = 2;

/** The player stands this far down from the top of the viewport, as a fraction of its height. */
export const PLAYER_SCREEN_FRACTION = PLAYER_ROW_FRACTION;

export interface TiltedViewOptions {
  /** Viewport width in CSS pixels. Default 400. */
  width?: number;
  /** Viewport height in CSS pixels. Default 300. */
  height?: number;
  /** CSS pixels per world unit at the player. Default 2. */
  zoom?: number;
  /** Smoothing duration in ms, 1 to 5000. Default 300. */
  smoothingDurationMs?: number;
  /** With reduced motion the camera jumps to its target in the same frame. */
  reducedMotion?: boolean;
  /** Loaded pictures for picture props. */
  images?: ImageLookup;
  /** The shape drawn for the player. Default "arrow". */
  playerMarker?: PlayerMarker;
  /** Detail of the raised blocks: `windows`, `roofRim` and `shadow`, each false by default. */
  blockDetail?: BlockDetailOptions;
  /**
   * Write the names of named streets along them. Default `true`. `false`
   * leaves them out, for a page that must keep every frame as short as it can.
   */
  roadLabels?: boolean;
}

/** What one frame shows. */
export interface TiltedViewState {
  position: Position;
  /** The part of the route not yet travelled. */
  remainingRoute?: Route;
  destinationPlaceId?: string;
}

/** The result of one `draw` call. */
export interface TiltedViewDraw {
  /** False when nothing was due and no canvas call was made. */
  drew: boolean;
  notices: Notice[];
}

export class TiltedView {
  private map: EngineMap;
  private index: SpatialIndex;
  private style: ResolvedStyle;
  private notices: Notice[];
  private images: ImageLookup | undefined;
  private readonly playerMarker: PlayerMarker;
  private readonly blockDetail: ResolvedBlockDetail;
  private readonly roadLabels: boolean;
  private width: number;
  private height: number;
  private zoom: number;
  private tiltDegrees = DEFAULT_TILT_DEGREES;
  private heightFactors: Record<string, number> = {};
  private blockLayer: BlockLayer | undefined;
  /** How each prop of the map is drawn, worked out once for a map, a style and a set of height factors. */
  private sorted:
    | {
        map: EngineMap;
        version: number;
        lift: number;
        props: { prop: PropData; as: "flat" | "picture" | "raised"; height: number; notice?: Notice }[];
      }
    | undefined;
  private widestRoad: number;
  private smoothingDurationMs: number;
  private reducedMotion: boolean;

  private camera: Camera | undefined;
  private lastPosition: Position | undefined;
  private lastRoute: Route | undefined;
  private lastDestination: string | undefined;
  private mapVersion = 0;
  private routeVersion = 0;
  private positionVersion = 0;
  private cameraVersion = 0;
  private viewportVersion = 0;
  private styleVersion = 0;
  private settling = false;

  private readonly gate = new FrameGate();
  private readonly clock = new FrameClock();

  private constructor(
    map: EngineMap,
    resolved: ReturnType<typeof resolveStyle>,
    notices: Notice[],
    options: Required<Pick<TiltedViewOptions, "width" | "height" | "zoom" | "smoothingDurationMs" | "reducedMotion">> &
      Pick<TiltedViewOptions, "images"> & { playerMarker: PlayerMarker; blockDetail: ResolvedBlockDetail; roadLabels: boolean },
  ) {
    this.roadLabels = options.roadLabels;
    this.playerMarker = options.playerMarker;
    this.blockDetail = options.blockDetail;
    this.map = map;
    this.index = buildSpatialIndex(map);
    this.widestRoad = widestRoadOf(map);
    this.style = resolved.resolved;
    this.notices = notices;
    this.images = options.images;
    this.width = options.width;
    this.height = options.height;
    this.zoom = options.zoom;
    this.smoothingDurationMs = options.smoothingDurationMs;
    this.reducedMotion = options.reducedMotion;
  }

  /** Builds a Tilted_View, or returns a ViewError naming the input that cannot be used. */
  static create(map: EngineMap, options: TiltedViewOptions = {}): TiltedView | ViewError {
    const width = options.width ?? DEFAULT_TILTED_WIDTH_PX;
    const height = options.height ?? DEFAULT_TILTED_HEIGHT_PX;
    const sizeError = checkSize(width, height);
    if (sizeError) return sizeError;
    const zoom = options.zoom ?? DEFAULT_TILTED_ZOOM;
    const durationMs = options.smoothingDurationMs ?? DEFAULT_SMOOTHING_MS;
    const durationError = validateSmoothingDuration(durationMs);
    if (durationError) return durationError;
    if (options.playerMarker !== undefined) {
      const markerError = validatePlayerMarker(options.playerMarker);
      if (markerError) return markerError;
    }
    const probe = validateCamera({
      centerX: 0,
      centerY: 0,
      zoom,
      rotationDegrees: 0,
      viewportWidth: width,
      viewportHeight: height,
    });
    if (probe) return probe;
    const inspected = inspectMap(map);
    if (!("notices" in inspected)) return inspected;
    const resolved = resolveStyle(map.style);
    return new TiltedView(map, resolved, [...inspected.notices, ...resolved.notices], {
      width,
      height,
      zoom,
      smoothingDurationMs: durationMs,
      reducedMotion: options.reducedMotion ?? false,
      images: options.images,
      playerMarker: options.playerMarker ?? DEFAULT_PLAYER_MARKER,
      blockDetail: resolveBlockDetail(options.blockDetail),
      roadLabels: options.roadLabels !== false,
    });
  }

  /** The player marker this view was built with. */
  getPlayerMarker(): PlayerMarker {
    return this.playerMarker;
  }

  /** The notices found when the map was taken. */
  getNotices(): Notice[] {
    return [...this.notices];
  }

  /** A copy of the camera now, or undefined before the first draw. */
  getCamera(): Camera | undefined {
    return this.camera === undefined ? undefined : { ...this.camera };
  }

  /** The tilt angle in degrees. */
  getTiltAngle(): number {
    return this.tiltDegrees;
  }

  /** Sets the tilt angle, 20 to 70 degrees. A value out of range is refused and the old angle is kept. */
  setTiltAngle(degrees: number): ViewError | undefined {
    const error = validateTilt(degrees);
    if (error) return error;
    this.tiltDegrees = degrees;
    this.styleVersion++;
    return undefined;
  }

  /**
   * Gives the View a layer that draws the raised blocks on the graphics card
   * (see block-layer.ts), or takes it away with `undefined`. With a layer the
   * blocks are plain lit faces: `windows`, `roofRim` and `outline` of the
   * block detail are not drawn. Whenever the layer cannot draw, the blocks
   * are drawn in 2D as without it.
   */
  setBlockLayer(layer: BlockLayer | undefined): void {
    this.blockLayer = layer;
    this.styleVersion++;
  }

  /** Sets the height factor of a kind, 0 to 100 (default 1). A value out of range is refused and the old factor is kept. */
  setHeightFactor(kind: string, factor: number): ViewError | undefined {
    const error = validateHeightFactor(kind, factor);
    if (error) return error;
    Object.defineProperty(this.heightFactors, kind, {
      value: factor,
      enumerable: true,
      writable: true,
      configurable: true,
    });
    this.styleVersion++;
    return undefined;
  }

  /** Replaces the map. A map with a coordinate that is not finite is refused and the old map is kept. */
  setMap(map: EngineMap): ViewError | undefined {
    const inspected = inspectMap(map);
    if (!("notices" in inspected)) return inspected;
    const resolved = resolveStyle(map.style);
    this.map = map;
    this.index = buildSpatialIndex(map);
    this.widestRoad = widestRoadOf(map);
    this.style = resolved.resolved;
    this.notices = [...inspected.notices, ...resolved.notices];
    this.mapVersion++;
    this.styleVersion++;
    return undefined;
  }

  /** Sets the loaded pictures; a changed picture makes the next frame due. */
  setImages(images: ImageLookup | undefined): void {
    this.images = images;
  }

  setReducedMotion(reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
  }

  /** Changes the viewport. The world point at the centre stays at the centre. */
  resize(width: number, height: number): ViewError | undefined {
    const error = checkSize(width, height);
    if (error) return error;
    this.width = width;
    this.height = height;
    if (this.camera !== undefined) {
      this.camera = { ...this.camera, viewportWidth: width, viewportHeight: height };
      this.cameraVersion++;
    }
    this.viewportVersion++;
    return undefined;
  }

  /**
   * Draws one frame when one is due. A position that cannot be used or a
   * timestamp that is not finite gives a ViewError and keeps the camera.
   */
  draw(canvas: CanvasInterface, state: TiltedViewState, timestampMs: number): TiltedViewDraw | ViewError {
    const positionError = validatePosition(state.position);
    if (positionError) return positionError;
    const tick = this.clock.tick(timestampMs);
    if (isViewError(tick)) return tick;
    const frameNotices: Notice[] = tick.notice === undefined ? [] : [notice(tick.notice.message)];

    this.notePosition(state.position);
    if (state.remainingRoute !== this.lastRoute || state.destinationPlaceId !== this.lastDestination) {
      this.lastRoute = state.remainingRoute;
      this.lastDestination = state.destinationPlaceId;
      this.routeVersion++;
    }

    const target = this.targetCamera(state.position);
    const previous = this.camera;
    if (previous === undefined) {
      this.camera = target;
      this.settling = false;
    } else {
      const step = advanceCamera(previous, target, tick.dtMs, this.smoothingDurationMs, this.reducedMotion);
      if (isViewError(step)) return step;
      this.camera = step.camera;
      this.settling = step.settling;
    }
    if (previous === undefined || !sameCamera(previous, this.camera)) this.cameraVersion++;
    const camera = this.camera;

    const references = collectPictureReferences(this.map);
    const due = drawIfDue(
      this.gate,
      {
        mapVersion: this.mapVersion,
        routeVersion: this.routeVersion,
        positionVersion: this.positionVersion,
        cameraVersion: this.cameraVersion,
        viewportVersion: this.viewportVersion,
        styleVersion: this.styleVersion,
        imagesSignature: buildImagesSignature(references, this.images),
        settling: this.settling,
        canvasVisible: true,
      },
      () => {
        frameNotices.push(...this.paint(canvas, camera, state));
      },
    );
    return { drew: due, notices: frameNotices };
  }

  /**
   * The camera that puts the player on the player row with the heading up. The
   * Perspective_Projection puts the camera centre on that row, so the centre is
   * the player.
   */
  private targetCamera(position: Position): Camera {
    return {
      centerX: position.x,
      centerY: position.y,
      zoom: this.zoom,
      rotationDegrees: headingUpRotation(position.headingDegrees),
      viewportWidth: this.width,
      viewportHeight: this.height,
    };
  }

  private notePosition(position: Position): void {
    const last = this.lastPosition;
    if (
      last === undefined ||
      last.x !== position.x ||
      last.y !== position.y ||
      last.headingDegrees !== position.headingDegrees
    ) {
      this.lastPosition = { ...position };
      this.positionVersion++;
    }
  }

  /**
   * The margin of the visible region in world units: the widest road, or the
   * route line seen at the smallest scale of the viewport (0.5, at the top row).
   */
  private regionMargin(camera: Camera): number {
    const fill = Math.min(
      ROUTE_LINE_MAX_WIDTH_PX,
      Math.max(ROUTE_LINE_MIN_WIDTH_PX, this.style.routeLineStyle.widthPx),
    );
    const routePx = fill + 2 * this.style.routeLineOutlineStyle.widthPx;
    return Math.max(this.widestRoad, routePx / (0.5 * camera.zoom));
  }

  /** A picture of the block layer (the shadows, or the blocks); undefined when there is none or it could not draw. */
  private renderBlockLayer(canvas: CanvasInterface, camera: Camera, part: BlockLayerPart): unknown {
    const layer = this.blockLayer;
    if (layer === undefined) return undefined;
    const matrix = tiltedClipMatrix(camera, this.tiltDegrees);
    if (isViewError(matrix)) return undefined;
    return layer.paint({
      // Every raised block of the map, not only those in sight: the mesh is built once and the card clips.
      mesh: () => {
        const blocks: { prop: PropData; height: number }[] = [];
        for (const prop of this.map.props) {
          if (!RAISED_KINDS.includes(prop.kind) || !hasUsableFootprint(prop)) continue;
          const h = blockHeightOf(prop, this.heightFactors);
          if (typeof h === "number") blocks.push({ prop, height: h });
        }
        return buildBlockMesh(blocks, this.style, this.blockDetail, {
          trees: this.map.props.filter((prop) => TREE_KINDS.includes(prop.kind)),
          hills: this.map.blockedAreas.filter((a) => a.kind === HILL_KIND).map((a) => a.polygon),
        });
      },
      meshOwner: this.map,
      meshKey: `${this.mapVersion}|${this.styleVersion}`,
      matrix,
      cssWidth: this.width,
      cssHeight: this.height,
      pixelRatio: canvas.getPixelRatio(),
    }, part);
  }

  /**
   * Every prop of the map with how it is drawn (flat, as a picture, or as a
   * raised block of a height), and the greatest block height. A frame of a
   * town of thousands of props only looks up which of them are in sight.
   */
  private sortedProps(): NonNullable<TiltedView["sorted"]> {
    const known = this.sorted;
    if (known !== undefined && known.map === this.map && known.version === this.styleVersion) return known;
    const props: NonNullable<TiltedView["sorted"]>["props"] = [];
    for (const prop of this.map.props) {
      if (!RAISED_KINDS.includes(prop.kind) || !hasUsableFootprint(prop)) {
        props.push({ prop, as: pictureRefOfKind(prop.kind) === undefined ? "flat" : "picture", height: 0 });
        continue;
      }
      const h = blockHeightOf(prop, this.heightFactors);
      if (typeof h !== "number") props.push({ prop, as: "flat", height: 0, notice: h });
      else props.push({ prop, as: "raised", height: h });
    }
    const made = { map: this.map, version: this.styleVersion, lift: largestBlockHeight(this.map.props, this.heightFactors), props };
    this.sorted = made;
    return made;
  }

  private paint(canvas: CanvasInterface, camera: Camera, state: TiltedViewState): Notice[] {
    const sorted = this.sortedProps();
    const lift = sorted.lift;
    const region = tiltedVisibleRegion(camera, this.tiltDegrees, lift, this.regionMargin(camera));
    if (isViewError(region)) return [notice(`${region.message} Nothing was drawn.`)];
    const visible = computeVisibleSet(this.index, region);
    const view: TiltedGroundView = { camera, tiltAngleDegrees: this.tiltDegrees };
    const notices: Notice[] = [];
    const resolve = createPictureResolver(this.images);

    const areas = this.map.blockedAreas.filter((a) => visible.blockedAreaIds.has(a.id));
    const places = this.map.places.filter((p) => visible.placeIds.has(p.id));
    const flat: PropData[] = [];
    const pictures: PropData[] = [];
    const raised: RaisedBlock[] = [];
    for (const entry of sorted.props) {
      const prop = entry.prop;
      if (!visible.propIds.has(prop.id)) continue;
      if (entry.notice !== undefined) notices.push(entry.notice);
      if (entry.as === "raised") raised.push({ id: prop.id, ground: { x: prop.x, y: prop.y }, prop, height: entry.height });
      else (entry.as === "flat" ? flat : pictures).push(prop);
    }

    // Every ground layer is drawn point by point under the identity transform.
    canvas.save();
    notices.push(...drawTiltedGround(canvas, this.style, view));
    drawTiltedGroundAreas(canvas, this.map.groundAreas, view);
    notices.push(...drawTiltedBackgroundPicture(canvas, this.map.backgroundPicture, resolve, view));
    notices.push(...drawTiltedBlockedAreas(canvas, this.style, areas, view));
    // A tree that the block layer stands up is not drawn flat as well.
    const standing = this.blockLayer !== undefined && this.blockDetail.trees === true;
    notices.push(...drawTiltedFlatProps(canvas, this.style, standing ? flat.filter((p) => !TREE_KINDS.includes(p.kind)) : flat, view));
    notices.push(...drawTiltedPictureProps(canvas, this.style, pictures, view, resolve));
    if (this.blockDetail.roadShapes === true) {
      notices.push(...drawTiltedRoadShapes(canvas, this.map, visible.roadIds, view, this.style, "outlines"));
      notices.push(...drawTiltedRoadShapes(canvas, this.map, visible.roadIds, view, this.style, "fills"));
    } else {
      notices.push(...drawTiltedRoadOutlines(canvas, this.map, visible.roadIds, view, this.style));
      notices.push(...drawTiltedRoadFills(canvas, this.map, visible.roadIds, view, this.style));
    }
    notices.push(...drawTiltedBlockedRoadMarks(canvas, this.map, visible.roadIds, view, this.style));
    // The shadows go on the ground before the route line and the markers, so none is darkened.
    // With a block layer the graphics card draws them off the page and the picture is put down
    // here; the blocks follow in a second picture after the markers. Without one (or when it
    // cannot draw) both are drawn in 2D.
    let useLayer = this.blockLayer !== undefined;
    if (this.blockDetail.shadow) {
      const shadowPicture = useLayer ? this.renderBlockLayer(canvas, camera, "shadows") : undefined;
      if (shadowPicture === undefined) {
        useLayer = false;
        drawBlockShadows(canvas, raised, view, this.style, this.blockDetail);
      } else {
        canvas.drawImage(shadowPicture, 0, 0, this.width, this.height);
      }
    }
    notices.push(...drawTiltedRouteLine(canvas, state.remainingRoute, this.style, view, this.map));
    notices.push(...drawTiltedDestinationMarker(canvas, state.remainingRoute, this.style, view, this.map));
    notices.push(...drawTiltedPlaceMarkers(canvas, this.style, places, view, this.map));
    canvas.restore();

    const blockPicture = useLayer ? this.renderBlockLayer(canvas, camera, "blocks") : undefined;
    if (blockPicture === undefined) {
      notices.push(...drawRaisedBlocks(canvas, raised, view, this.style, { ...this.blockDetail, shadow: false }));
    } else {
      canvas.drawImage(blockPicture, 0, 0, this.width, this.height);
    }

    canvas.save();
    notices.push(
      ...drawTiltedPlayerMarker(
        canvas,
        state.position,
        this.style,
        view,
        undefined,
        this.playerMarker,
        playerElevation(this.map, state.position, state.remainingRoute),
      ),
    );
    canvas.restore();

    // The place labels are worked out first, so the street names keep clear of them and of the markers.
    const layout = layoutPlaceLabels(canvas, places, camera, state.destinationPlaceId, undefined, (point) =>
      projectTilted(point, elevationAt(this.map, point), this.tiltDegrees, camera),
    );
    if (this.roadLabels) {
      notices.push(
        ...drawRoadLabels(
          canvas,
          this.map,
          this.style,
          camera,
          (point, height) => projectTilted(point, height, this.tiltDegrees, camera),
          {
            roadIds: visible.roadIds,
            moving: true,
            avoidRects: layout.labels.map((label) => label.rect),
            avoidDiscs: layout.markers.map((m) => ({ x: m.x, y: m.y, r: PLACE_MARKER_CLEAR_PX })),
            covered: blockCover(() => raised, view),
          },
        ),
      );
    }
    paintPlaceLabels(canvas, this.style, layout);
    notices.push(...layout.notices);
    return notices;
  }

}

/** The widest usable road width of the map, in world units (0 when there is none). */
function widestRoadOf(map: EngineMap): number {
  let widest = 0;
  for (const road of map.roads) {
    if (Number.isFinite(road.width) && road.width > widest) widest = road.width;
  }
  return widest;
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

function checkSize(width: number, height: number): ViewError | undefined {
  const probe = (name: string, value: number): ViewError | undefined =>
    typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 16384
      ? undefined
      : badSize(name, 1, 16384);
  return probe("viewport width", width) ?? probe("viewport height", height);
}

function sameCamera(a: Camera, b: Camera): boolean {
  return (
    a.centerX === b.centerX &&
    a.centerY === b.centerY &&
    a.zoom === b.zoom &&
    a.rotationDegrees === b.rotationDegrees &&
    a.viewportWidth === b.viewportWidth &&
    a.viewportHeight === b.viewportHeight
  );
}

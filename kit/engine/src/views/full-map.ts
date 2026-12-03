// The Full_Map: a north-up map the player can pan and zoom. It owns a camera
// with rotation 0, keeps the zoom inside limits, keeps part of the map in
// view when panning, can fit the whole map or follow the player, and draws
// only when its FrameGate says a frame is due. No browser code.

import type { Destination, EngineError, EngineMap, NoWayResult, Position, Route } from "../types.js";
import { elevationAt } from "./elevation.js";
import { isNoUsableRoad, snapToRoad } from "../snapping.js";
import type { Camera, Point } from "./camera.js";
import { panCamera, screenToWorld, validateCamera, worldToScreen, zoomCamera } from "./camera.js";
import { HIT_RADIUS_PX, hitTestPlace, type HitPlace } from "./hit-test.js";
import type { CanvasInterface } from "./canvas-interface.js";
import { drawMapLayersCached, drawTiltedMapLayersCached, StillLayerCache } from "./still-layer-cache.js";
import type { BlockLayer } from "./block-layer.js";
import {
  blockDetailKey,
  resolveBlockDetail,
  type BlockDetailOptions,
  type ResolvedBlockDetail,
} from "./block-drawing.js";
import { largestBlockHeight } from "./block-height.js";
import { tiltedFitCentre, tiltedFitZoom } from "./tilted-fit.js";
import {
  DEFAULT_TILT_DEGREES,
  projectTilted,
  tiltedVisibleRegion,
  unprojectTilted,
  validateTilt,
} from "./tilted-projection.js";
import { drawIfDue, FrameGate } from "./frame-gate.js";
import {
  buildImagesSignature,
  collectPictureReferences,
  type ImageLookup,
} from "./image-lookup.js";
import type { InputCommand } from "./input-state-machine.js";
import { ROUTE_LINE_MAX_WIDTH_PX, ROUTE_LINE_MIN_WIDTH_PX, validatePosition } from "./layers-route.js";
import { inspectMap } from "./map-inspect.js";
import { DEFAULT_PLAYER_MARKER, validatePlayerMarker, type PlayerMarker } from "./player-marker.js";
import { FrameClock } from "./smoothing.js";
import { resolveStyle, type ResolvedStyle } from "./style.js";
import {
  badNumber,
  badSize,
  isViewError,
  notice,
  outOfRange,
  type Notice,
  type ViewError,
} from "./view-errors.js";
import {
  buildSpatialIndex,
  computeVisibleSet,
  visibleRegion,
  type Bounds,
  type SpatialIndex,
} from "./visible-set.js";

/** Default Full_Map viewport size, in CSS pixels. */
export const DEFAULT_FULL_MAP_WIDTH_PX = 400;
export const DEFAULT_FULL_MAP_HEIGHT_PX = 300;

/** Default highest zoom, in CSS pixels per world unit. */
export const DEFAULT_FULL_MAP_ZOOM_MAX = 8;

/** The margin the fit command leaves on every side, as a fraction of the viewport. */
export const FIT_MARGIN_FRACTION = 0.05;

/** The part of the map extent, per direction, that panning keeps in view. */
export const PAN_KEEP_FRACTION = 0.2;

/** Smallest extent, in world units, used for fitting and for the pan limit. */
export const MIN_EXTENT_UNITS = 1;

const ZOOM_RANGE_MIN = 0.001;
const ZOOM_RANGE_MAX = 1000;

/** The part of the Engine a selection talks to. The view computes no route itself. */
export interface DestinationTarget {
  setDestination(destination: Destination): Route | NoWayResult | EngineError;
}

/** What a selection hit: a place marker, or a spot on the map. */
export type FullMapSelection =
  | { kind: "place"; placeId: string }
  | { kind: "point"; point: { x: number; y: number } };

/** The result of a selection that was accepted. */
export interface FullMapSelectResult {
  selection: FullMapSelection;
  /** True when the caller's handler took the selection and no destination was set. */
  handled: boolean;
  /** The route the Engine found, when it found one. */
  route?: Route;
  /** The plain-worded message of a No_Way_Result, to show to the caller. */
  noWayMessage?: string;
}

/** The farthest a selected spot may be from a road: 100 world units. */
export const SELECT_MAX_ROAD_DISTANCE_UNITS = 100;
/** The farthest a selected spot may be from a road: 200 CSS pixels. */
export const SELECT_MAX_ROAD_DISTANCE_PX = 200;

export interface FullMapOptions {
  /** The Engine that receives the destination of a selection. */
  engine?: DestinationTarget;
  /** When given, called with the selection instead of setting the destination. */
  onSelect?: (selection: FullMapSelection) => void;
  /**
   * When true, a spot far from every road is not refused: the selection is
   * the nearest point on a usable road, so a marker can be put anywhere.
   */
  selectAnywhere?: boolean;
  /**
   * In the flat map (not `tilted`), draw the shadow each raised block throws
   * on the ground and the roads, longer for a taller block, so heights can
   * be told apart from straight above. Default `false`. The tilted map takes
   * its shadows from `blockDetail.shadow`.
   */
  flatShadows?: boolean;
  /**
   * Write the names of named streets along them. Default `true`. `false`
   * leaves them out, for a page that must keep every frame as short as it can.
   */
  roadLabels?: boolean;
  /** Viewport width in CSS pixels. Default 400. */
  width?: number;
  /** Viewport height in CSS pixels. Default 300. */
  height?: number;
  /** Loaded pictures for picture props and the background picture. */
  images?: ImageLookup;
  /** The shape drawn for the player. Default "arrow". */
  playerMarker?: PlayerMarker;
  /** Draw the map tilted, north up, with raised blocks. Default false. */
  tilted?: boolean;
  /** The tilt angle in degrees, 20 to 70. Default 35. Read only when `tilted` is true. */
  tiltAngleDegrees?: number;
  /** Detail of the raised blocks when tilted: `windows`, `roofRim`, `shadow`, each false by default. */
  blockDetail?: BlockDetailOptions;
}

/** The tilted settings of a view, fixed when it is created. */
interface TiltSettings {
  tilted: boolean;
  tiltAngleDegrees: number;
  blockDetail: ResolvedBlockDetail;
}

/** What one frame shows. */
export interface FullMapState {
  position: Position;
  /** The part of the route not yet travelled. */
  remainingRoute?: Route;
  destinationPlaceId?: string;
}

/** The result of one `draw` call. */
export interface FullMapDraw {
  /** False when nothing was due and no canvas call was made. */
  drew: boolean;
  notices: Notice[];
}

/** The result of a camera operation that worked. */
export interface FullMapChange {
  notices: Notice[];
  /** Plain text for a live region, set by the place focus commands. */
  announcement?: string;
}

/** The result of a place focus command: the text to announce and, for Enter, the selection. */
export interface FocusAnnouncement {
  text: string;
  /** The result of the selection, set only when a focused place was activated. */
  result?: FullMapSelectResult | ViewError;
}

/** The radius of the focus ring around a place marker, in CSS pixels. */
export const FOCUS_RING_RADIUS_PX = 11;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function checkSize(width: number, height: number): ViewError | undefined {
  const probe = (name: string, value: number): ViewError | undefined =>
    isFiniteNumber(value) && value >= 1 && value <= 16384 ? undefined : badSize(name, 1, 16384);
  return probe("viewport width", width) ?? probe("viewport height", height);
}

/**
 * The refusal of a pan or zoom whose pointer is on or above the horizon.
 * It is read by the person at the map, so for a pointer in the sky it says
 * what to do and leaves out the name of the projection's input. Any other
 * refusal keeps its own sentence, with the same advice after it.
 */
function anchorError(error: ViewError): ViewError {
  if (error.field !== "screen row") {
    return { ...error, message: `${error.message} The tilted map was not moved: point at the ground, below the horizon.` };
  }
  return {
    ...error,
    message: "Point at the ground, below the horizon. There is no map in the sky, so the tilted map was not moved.",
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The bounding box of every item of the index, or undefined when there is none. */
function extentOf(index: SpatialIndex): Bounds | undefined {
  if (index.items.length === 0) return undefined;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of index.items) {
    minX = Math.min(minX, item.bounds.minX);
    minY = Math.min(minY, item.bounds.minY);
    maxX = Math.max(maxX, item.bounds.maxX);
    maxY = Math.max(maxY, item.bounds.maxY);
  }
  // An extent under one unit in a direction is widened to one unit around its centre.
  if (maxX - minX < MIN_EXTENT_UNITS) {
    const mid = (minX + maxX) / 2;
    minX = mid - MIN_EXTENT_UNITS / 2;
    maxX = mid + MIN_EXTENT_UNITS / 2;
  }
  if (maxY - minY < MIN_EXTENT_UNITS) {
    const mid = (minY + maxY) / 2;
    minY = mid - MIN_EXTENT_UNITS / 2;
    maxY = mid + MIN_EXTENT_UNITS / 2;
  }
  return { minX, minY, maxX, maxY };
}

export class FullMap {
  private map: EngineMap;
  private index: SpatialIndex;
  private extent: Bounds | undefined;
  private style: ResolvedStyle;
  private notices: Notice[];
  private images: ImageLookup | undefined;
  private playerMarker: PlayerMarker = DEFAULT_PLAYER_MARKER;
  private engine: DestinationTarget | undefined;
  private onSelect: ((selection: FullMapSelection) => void) | undefined;
  private selectAnywhere = false;
  private roadLabels = true;
  private flatShadows = false;
  private blockLayer: BlockLayer | undefined;
  private camera: Camera;
  private zoomMin = ZOOM_RANGE_MIN;
  private zoomMax = DEFAULT_FULL_MAP_ZOOM_MAX;
  private customLimits = false;
  private following = false;
  private lastPosition: Position | undefined;
  private lastRoute: Route | undefined;
  private lastDestination: string | undefined;
  private focusedPlaceId: string | undefined;
  private tilt: TiltSettings;
  /** The largest block height and the widest road of the map, for the tilted visible region. */
  private maxLift = 0;
  private widestRoad = 0;

  private mapVersion = 0;
  private routeVersion = 0;
  private positionVersion = 0;
  private cameraVersion = 0;
  private viewportVersion = 0;
  private styleVersion = 0;

  private readonly gate = new FrameGate();
  private readonly clock = new FrameClock();
  private readonly cache = new StillLayerCache();

  private constructor(
    map: EngineMap,
    resolved: ReturnType<typeof resolveStyle>,
    notices: Notice[],
    width: number,
    height: number,
    images: ImageLookup | undefined,
    tilt: TiltSettings,
  ) {
    this.map = map;
    this.tilt = tilt;
    this.noteMapSizes();
    this.index = buildSpatialIndex(map);
    this.extent = extentOf(this.index);
    this.style = resolved.resolved;
    this.notices = notices;
    this.images = images;
    this.camera = {
      centerX: 0,
      centerY: 0,
      zoom: 1,
      rotationDegrees: 0,
      viewportWidth: width,
      viewportHeight: height,
    };
    this.refreshDefaultLimits();
    this.camera = this.fitCamera(this.camera) ?? { ...this.camera, zoom: clamp(1, this.zoomMin, this.zoomMax) };
  }

  /** The player marker this view was built with. */
  getPlayerMarker(): PlayerMarker {
    return this.playerMarker;
  }

  /** Builds a Full_Map, or returns a ViewError naming the input that cannot be used. */
  static create(map: EngineMap, options: FullMapOptions = {}): FullMap | ViewError {
    const width = options.width ?? DEFAULT_FULL_MAP_WIDTH_PX;
    const height = options.height ?? DEFAULT_FULL_MAP_HEIGHT_PX;
    const sizeError = checkSize(width, height);
    if (sizeError) return sizeError;
    if (options.playerMarker !== undefined) {
      const markerError = validatePlayerMarker(options.playerMarker);
      if (markerError) return markerError;
    }
    const tilted = options.tilted === true;
    const tiltAngleDegrees = options.tiltAngleDegrees ?? DEFAULT_TILT_DEGREES;
    if (tilted) {
      const tiltError = validateTilt(tiltAngleDegrees);
      if (tiltError) return tiltError;
    }
    const inspected = inspectMap(map);
    if (!("notices" in inspected)) return inspected;
    const resolved = resolveStyle(map.style);
    const notices = [...inspected.notices, ...resolved.notices];
    const view = new FullMap(map, resolved, notices, width, height, options.images, {
      tilted,
      tiltAngleDegrees,
      blockDetail: resolveBlockDetail(options.blockDetail),
    });
    view.playerMarker = options.playerMarker ?? DEFAULT_PLAYER_MARKER;
    view.engine = options.engine;
    view.onSelect = options.onSelect;
    view.selectAnywhere = options.selectAnywhere === true;
    view.roadLabels = options.roadLabels !== false;
    view.flatShadows = options.flatShadows === true;
    return view;
  }

  /**
   * Handles a selection (click or tap) at a screen point in CSS pixels. A
   * place marker within 20 px is chosen first; otherwise the point is
   * converted to a world point. The destination goes to the Engine, or to the
   * caller's handler when there is one. The view finds no route itself.
   */
  select(screenPoint: Point): FullMapSelectResult | ViewError {
    const { viewportWidth: w, viewportHeight: h } = this.camera;
    if (
      !isFiniteNumber(screenPoint?.x) ||
      !isFiniteNumber(screenPoint?.y) ||
      screenPoint.x < 0 ||
      screenPoint.y < 0 ||
      screenPoint.x > w ||
      screenPoint.y > h
    ) {
      return {
        message: "The selection is outside the map view, so no destination was set.",
        field: "selection",
      };
    }

    const tilted = this.tilt.tilted;
    const markers: HitPlace[] = [];
    for (const place of this.map.places) {
      const screen = tilted
        ? projectTilted({ x: place.x, y: place.y }, elevationAt(this.map, place), this.tilt.tiltAngleDegrees, this.camera)
        : worldToScreen(this.camera, { x: place.x, y: place.y });
      if (isViewError(screen)) continue;
      markers.push({ id: place.id, screenX: screen.x, screenY: screen.y });
    }
    const hit = hitTestPlace(markers, screenPoint, HIT_RADIUS_PX);
    if (hit !== undefined) {
      return this.deliver({ kind: "place", placeId: hit.id }, { placeId: hit.id });
    }

    if (this.map.usableRoadIds.size === 0) {
      return { message: "The map has no usable road, so no destination was set.", field: "map" };
    }
    // Under tilt a tap on a roof or wall resolves to the ground point of the tapped pixel.
    const world = tilted
      ? unprojectTilted(screenPoint, this.tilt.tiltAngleDegrees, this.camera)
      : screenToWorld(this.camera, screenPoint);
    if (isViewError(world)) {
      return tilted
        ? {
            ...world,
            message: `${world.message} The spot is not on the ground of the tilted map, so no destination was set.`,
            field: "selection",
          }
        : world;
    }
    const snapped = snapToRoad(this.map, world);
    if (isNoUsableRoad(snapped)) {
      return { message: "The map has no usable road, so no destination was set.", field: "map" };
    }
    const limit = Math.min(SELECT_MAX_ROAD_DISTANCE_UNITS, SELECT_MAX_ROAD_DISTANCE_PX / this.camera.zoom);
    if (Math.hypot(snapped.x - world.x, snapped.y - world.y) > limit) {
      if (this.selectAnywhere) {
        // The marker goes to the nearest road: the way there ends as near the spot as a road comes.
        const point = { x: snapped.x, y: snapped.y };
        return this.deliver({ kind: "point", point }, { point });
      }
      return {
        message: "The selected spot is too far from any road, so no destination was set.",
        field: "selection",
      };
    }
    return this.deliver({ kind: "point", point: { x: world.x, y: world.y } }, { point: { x: world.x, y: world.y } });
  }

  /** Selects a place by identifier, as a hit on its marker would. */
  selectPlace(placeId: string): FullMapSelectResult | ViewError {
    return this.deliver({ kind: "place", placeId }, { placeId });
  }

  private deliver(selection: FullMapSelection, destination: Destination): FullMapSelectResult | ViewError {
    if (this.onSelect !== undefined) {
      this.onSelect(selection);
      return { selection, handled: true };
    }
    if (this.engine === undefined) {
      return {
        message: "The view has no engine and no selection handler, so no destination was set.",
        field: "engine",
      };
    }
    const found = this.engine.setDestination(destination);
    if ("parts" in found) return { selection, handled: false, route: found };
    if ("reason" in found) return { selection, handled: false, noWayMessage: found.message };
    return { message: found.message, field: found.field ?? "selection" };
  }

  /** The identifier of the place that has keyboard focus, if any. */
  getFocusedPlaceId(): string | undefined {
    return this.focusedPlaceId;
  }

  /** Moves focus to the next place in identifier order, wrapping at the end. */
  focusNextPlace(): FocusAnnouncement {
    return this.moveFocus(1);
  }

  /** Moves focus to the previous place in identifier order, wrapping at the start. */
  focusPreviousPlace(): FocusAnnouncement {
    return this.moveFocus(-1);
  }

  /** Sets the focused place as the destination, as a click on its marker would. */
  activateFocusedPlace(): FocusAnnouncement {
    const id = this.focusedPlaceId;
    const place = id === undefined ? undefined : this.map.places.find((p) => p.id === id);
    if (place === undefined) {
      this.focusedPlaceId = undefined;
      return { text: "No place is selected. Press ] or [ to choose a place first." };
    }
    const result = this.selectPlace(place.id);
    if (isViewError(result)) return { text: result.message, result };
    if (result.noWayMessage !== undefined) return { text: result.noWayMessage, result };
    return { text: `Destination set to ${placeName(place.name, place.id)}.`, result };
  }

  private moveFocus(step: 1 | -1): FocusAnnouncement {
    const ordered = [...this.map.places].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    if (ordered.length === 0) {
      this.setFocus(undefined);
      return { text: "The map has no places to focus." };
    }
    const at = ordered.findIndex((p) => p.id === this.focusedPlaceId);
    const next =
      at < 0
        ? step === 1
          ? 0
          : ordered.length - 1
        : (at + step + ordered.length) % ordered.length;
    const place = ordered[next];
    this.setFocus(place.id);
    return { text: `Focused place: ${placeName(place.name, place.id)}. Press Enter to go there.` };
  }

  private setFocus(id: string | undefined): void {
    if (this.focusedPlaceId === id) return;
    this.focusedPlaceId = id;
    this.cameraVersion++;
  }

  /** The notices found when the map was taken (empty map, no usable road, style keys). */
  getNotices(): Notice[] {
    return [...this.notices];
  }

  /** A copy of the camera now. */
  getCamera(): Camera {
    return { ...this.camera };
  }

  /** The current zoom limits, in CSS pixels per world unit. */
  getZoomLimits(): { min: number; max: number } {
    return { min: this.zoomMin, max: this.zoomMax };
  }

  /** True while the camera follows the player (until the next pan). */
  isFollowing(): boolean {
    return this.following;
  }

  /** Replaces the map. A map with a coordinate that is not finite is refused and the old map is kept. */
  setMap(map: EngineMap): ViewError | undefined {
    const inspected = inspectMap(map);
    if (!("notices" in inspected)) return inspected;
    const resolved = resolveStyle(map.style);
    this.map = map;
    this.noteMapSizes();
    this.index = buildSpatialIndex(map);
    this.extent = extentOf(this.index);
    this.style = resolved.resolved;
    this.notices = [...inspected.notices, ...resolved.notices];
    if (this.focusedPlaceId !== undefined && !map.places.some((p) => p.id === this.focusedPlaceId)) {
      this.focusedPlaceId = undefined;
    }
    this.refreshDefaultLimits();
    this.setCamera({ ...this.camera, zoom: clamp(this.camera.zoom, this.zoomMin, this.zoomMax) });
    this.mapVersion++;
    this.styleVersion++;
    return undefined;
  }

  /** Sets the loaded pictures; a changed picture makes the next frame due. */
  setImages(images: ImageLookup | undefined): void {
    this.images = images;
  }

  /** Changes the viewport. The world point at the centre stays at the centre. */
  resize(width: number, height: number): ViewError | undefined {
    const error = checkSize(width, height);
    if (error) return error;
    this.camera = { ...this.camera, viewportWidth: width, viewportHeight: height };
    this.refreshDefaultLimits();
    this.camera = { ...this.camera, zoom: clamp(this.camera.zoom, this.zoomMin, this.zoomMax) };
    // Under tilt a new size fits the city again (Requirement 21.4); flat views keep their camera.
    if (this.tilt.tilted) this.camera = this.fitCamera(this.camera) ?? this.camera;
    this.cameraVersion++;
    this.viewportVersion++;
    return undefined;
  }

  /**
   * Sets the lowest and highest zoom. Each must be a finite number from 0.001
   * to 1000 and the minimum must be below the maximum, otherwise the previous
   * limits are kept. A current zoom outside the new limits is moved to the
   * nearest limit.
   */
  setZoomLimits(min: number, max: number): ViewError | undefined {
    const rule = `a number from ${ZOOM_RANGE_MIN} to ${ZOOM_RANGE_MAX}`;
    const inRange = (v: number): boolean => isFiniteNumber(v) && v >= ZOOM_RANGE_MIN && v <= ZOOM_RANGE_MAX;
    if (!inRange(min)) return outOfRange("minimum zoom", rule);
    if (!inRange(max)) return outOfRange("maximum zoom", rule);
    if (!(min < max)) return outOfRange("minimum zoom", "below the maximum zoom");
    this.zoomMin = min;
    this.zoomMax = max;
    this.customLimits = true;
    this.setCamera({ ...this.camera, zoom: clamp(this.camera.zoom, min, max) });
    return undefined;
  }

  /**
   * Moves the map by a screen distance in CSS pixels: what was under the
   * pointer stays under it. The map cannot leave the view: at least 20% of
   * the extent width and height stay inside the viewport. A pan ends following.
   */
  pan(dx: number, dy: number, from?: Point): FullMapChange | ViewError {
    const flatMoved = panCamera(this.camera, { dx, dy });
    if (isViewError(flatMoved)) return flatMoved;
    let moved = flatMoved;
    if (this.tilt.tilted) {
      // Under tilt the ground point under the pointer at the start (the viewport
      // centre when no pointer is given) is kept under the pointer at its new place.
      const start = from ?? { x: this.camera.viewportWidth / 2, y: this.camera.viewportHeight / 2 };
      const end = { x: start.x + dx, y: start.y + dy };
      const shifted = this.tiltedAnchor(this.camera, start, end);
      if (isViewError(shifted)) return shifted;
      moved = shifted;
    }
    this.following = false;
    this.setCamera(this.clampPan(moved));
    return { notices: [] };
  }

  /**
   * Multiplies the zoom by `factor` (finite, above 0) and keeps the world
   * point under `anchor` fixed on the screen. A zoom that would pass a limit
   * is set to the limit and reported in a Notice.
   */
  zoomAt(anchor: Point, factor: number): FullMapChange | ViewError {
    const probe = zoomCamera(this.camera, anchor, factor);
    if (isViewError(probe)) return probe;
    const wanted = this.camera.zoom * factor;
    const limited = clamp(wanted, this.zoomMin, this.zoomMax);
    const notices: Notice[] = [];
    let next: Camera;
    if (this.tilt.tilted) {
      // The ground point under the anchor stays under it under the tilted projection.
      const zoomed = this.tiltedAnchor({ ...this.camera, zoom: limited }, anchor, anchor, this.camera);
      if (isViewError(zoomed)) return zoomed;
      next = zoomed;
      if (limited !== wanted) {
        notices.push(
          notice(
            wanted < this.zoomMin
              ? "The lowest zoom is reached, so the map is not zoomed out further."
              : "The highest zoom is reached, so the map is not zoomed in further.",
          ),
        );
      }
    } else if (limited === wanted) {
      next = probe;
    } else {
      const bounded = zoomCamera(this.camera, anchor, limited / this.camera.zoom);
      next = isViewError(bounded) ? this.camera : { ...bounded, zoom: limited };
      notices.push(
        notice(
          wanted < this.zoomMin
            ? "The lowest zoom is reached, so the map is not zoomed out further."
            : "The highest zoom is reached, so the map is not zoomed in further.",
        ),
      );
    }
    this.setCamera(this.following ? next : this.clampPan(next));
    return { notices };
  }

  /**
   * Turns the map by `degrees` (finite; positive turns it clockwise on the
   * screen) about the ground point in the middle of the view, which stays
   * there. Following stops, as after a pan. `fit` puts north up again.
   */
  rotateBy(degrees: number): FullMapChange | ViewError {
    if (!isFiniteNumber(degrees)) return badNumber("rotation");
    const turned: Camera = {
      ...this.camera,
      rotationDegrees: (((this.camera.rotationDegrees + degrees) % 360) + 360) % 360,
    };
    let next = turned;
    if (this.tilt.tilted) {
      const middle = { x: this.camera.viewportWidth / 2, y: this.camera.viewportHeight / 2 };
      const kept = this.tiltedAnchor(turned, middle, middle, this.camera);
      if (isViewError(kept)) return kept;
      next = kept;
    }
    this.following = false;
    this.setCamera(next);
    return { notices: [] };
  }

  /** The tilt angle in use, in degrees; undefined for a flat full map. */
  getTiltAngle(): number | undefined {
    return this.tilt.tilted ? this.tilt.tiltAngleDegrees : undefined;
  }

  /**
   * Sets the tilt angle of a tilted full map, 20 to 70 degrees, and keeps the
   * ground point in the middle of the view there. A flat full map, or an
   * angle out of range, gives a ViewError and changes nothing.
   */
  setTiltAngle(degrees: number): FullMapChange | ViewError {
    if (!this.tilt.tilted) return outOfRange("tilt angle", "set only on a tilted full map");
    const tiltError = validateTilt(degrees);
    if (tiltError) return tiltError;
    const middle = { x: this.camera.viewportWidth / 2, y: this.camera.viewportHeight / 2 };
    const held = unprojectTilted(middle, this.tilt.tiltAngleDegrees, this.camera);
    const now = unprojectTilted(middle, degrees, this.camera);
    if (isViewError(held)) return anchorError(held);
    if (isViewError(now)) return anchorError(now);
    this.tilt = { ...this.tilt, tiltAngleDegrees: degrees };
    this.setCamera({
      ...this.camera,
      centerX: this.camera.centerX + (held.x - now.x),
      centerY: this.camera.centerY + (held.y - now.y),
    });
    return { notices: [] };
  }

  /**
   * Sets the camera so that the whole extent, with a margin of 5% of the
   * viewport on every side, is inside the viewport. An empty map gives a
   * ViewError and the camera is kept.
   */
  fit(): FullMapChange | ViewError {
    const fitted = this.fitCamera(this.camera);
    if (fitted === undefined) {
      return {
        message: "The map is empty, so there is nothing to fit.",
        field: "map",
      };
    }
    const notices: Notice[] = [];
    const wanted = this.rawFitZoom() as number;
    if (wanted < this.zoomMin) {
      notices.push(notice("The lowest zoom is reached, so the whole map does not fit in the view."));
    }
    this.setCamera(fitted);
    return { notices };
  }

  /** Centres the camera on the player and keeps following until the next pan. */
  follow(): FullMapChange {
    this.following = true;
    if (this.lastPosition !== undefined) this.centreOn(this.lastPosition);
    return { notices: [] };
  }

  /**
   * Applies a command of the input reducer. Commands with a fraction of the
   * viewport (`panFraction`) and a zoom with a null anchor (the viewport
   * centre) are turned into pixel values here. The place focus commands move
   * or use the focus and return their text in `announcement`. Selection
   * commands are not handled by the camera and change nothing.
   */
  applyCommand(command: InputCommand): FullMapChange | ViewError {
    switch (command.type) {
      case "pan":
        return this.pan(command.dx, command.dy, command.from);
      case "panFraction": {
        if (!isFiniteNumber(command.fx) || !isFiniteNumber(command.fy)) return badNumber("pan fraction");
        return this.pan(command.fx * this.camera.viewportWidth, command.fy * this.camera.viewportHeight);
      }
      case "zoom": {
        const anchor =
          command.anchor === null
            ? { x: this.camera.viewportWidth / 2, y: this.camera.viewportHeight / 2 }
            : command.anchor;
        return this.zoomAt(anchor, command.factor);
      }
      case "fit":
        return this.fit();
      case "follow":
        return this.follow();
      case "focusNextPlace":
        return { notices: [], announcement: this.focusNextPlace().text };
      case "focusPreviousPlace":
        return { notices: [], announcement: this.focusPreviousPlace().text };
      case "activateFocusedPlace":
        return { notices: [], announcement: this.activateFocusedPlace().text };
      default:
        return { notices: [] };
    }
  }

  /**
   * Draws one frame when one is due. A position that cannot be used or a
   * timestamp that is not finite gives a ViewError and keeps the camera.
   */
  draw(canvas: CanvasInterface, state: FullMapState, timestampMs: number): FullMapDraw | ViewError {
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
    if (this.following) this.centreOn(state.position);
    const camera = this.camera;

    const references = collectPictureReferences(this.map);
    const imagesSignature = buildImagesSignature(references, this.images);
    const due = drawIfDue(
      this.gate,
      {
        mapVersion: this.mapVersion,
        routeVersion: this.routeVersion,
        positionVersion: this.positionVersion,
        cameraVersion: this.cameraVersion,
        viewportVersion: this.viewportVersion,
        styleVersion: this.styleVersion,
        imagesSignature,
        settling: false,
        canvasVisible: true,
      },
      () => {
        frameNotices.push(...this.paint(canvas, camera, state, imagesSignature));
      },
    );
    return { drew: due, notices: frameNotices };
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

  private centreOn(position: Position): void {
    if (this.camera.centerX === position.x && this.camera.centerY === position.y) return;
    this.setCamera({ ...this.camera, centerX: position.x, centerY: position.y });
  }

  private setCamera(camera: Camera): void {
    const a = this.camera;
    if (
      a.centerX !== camera.centerX ||
      a.centerY !== camera.centerY ||
      a.zoom !== camera.zoom ||
      a.viewportWidth !== camera.viewportWidth ||
      a.viewportHeight !== camera.viewportHeight
    ) {
      this.cameraVersion++;
    }
    this.camera = camera;
  }

  /** The largest block height and the widest road, read again whenever the map is set. */
  private noteMapSizes(): void {
    this.maxLift = largestBlockHeight(this.map.props, {});
    let widest = 0;
    for (const road of this.map.roads) {
      if (Number.isFinite(road.width) && road.width > widest) widest = road.width;
    }
    this.widestRoad = widest;
  }

  /**
   * The camera `target` moved so that the ground point under `from` in the
   * `source` camera lies under `to` under the tilted projection. A screen point
   * on or above the horizon, or too near the viewer, returns a ViewError and
   * the view's camera is not changed.
   */
  private tiltedAnchor(target: Camera, from: Point, to: Point, source: Camera = target): Camera | ViewError {
    const { tiltAngleDegrees } = this.tilt;
    const held = unprojectTilted(from, tiltAngleDegrees, source);
    if (isViewError(held)) return anchorError(held);
    const now = unprojectTilted(to, tiltAngleDegrees, target);
    if (isViewError(now)) return anchorError(now);
    return {
      ...target,
      centerX: target.centerX + (held.x - now.x),
      centerY: target.centerY + (held.y - now.y),
    };
  }

  /** The zoom at which the extent with its margin just fills the viewport, before any limit. */
  private rawFitZoom(): number | undefined {
    const extent = this.extent;
    if (extent === undefined) return undefined;
    const usable = 1 - 2 * FIT_MARGIN_FRACTION;
    const flat = Math.min(
      (this.camera.viewportWidth * usable) / (extent.maxX - extent.minX),
      (this.camera.viewportHeight * usable) / (extent.maxY - extent.minY),
    );
    if (!this.tilt.tilted) return flat;
    // Under tilt the same zoom does not fit: solve again with the tilted projection.
    return tiltedFitZoom(
      extent,
      this.tilt.tiltAngleDegrees,
      this.camera.viewportWidth,
      this.camera.viewportHeight,
      FIT_MARGIN_FRACTION,
      // Under a low tilt the projected map is much shorter than the flat one, so
      // the fit zoom can be several times the flat fit zoom.
      Math.min(flat * 16, ZOOM_RANGE_MAX),
      this.maxLift,
    );
  }

  private fitCamera(camera: Camera): Camera | undefined {
    const extent = this.extent;
    const raw = this.rawFitZoom();
    if (extent === undefined || raw === undefined) return undefined;
    const zoom = clamp(raw, this.zoomMin, this.zoomMax);
    const centre = this.tilt.tilted
      ? tiltedFitCentre(
          extent,
          this.tilt.tiltAngleDegrees,
          zoom,
          this.camera.viewportWidth,
          this.camera.viewportHeight,
          this.maxLift,
        )
      : { x: (extent.minX + extent.maxX) / 2, y: (extent.minY + extent.maxY) / 2 };
    return { ...camera, rotationDegrees: 0, centerX: centre.x, centerY: centre.y, zoom };
  }

  /** Without caller limits: the lowest zoom is the fit zoom, the highest is 8. */
  private refreshDefaultLimits(): void {
    if (this.customLimits) return;
    const raw = this.rawFitZoom();
    this.zoomMax = DEFAULT_FULL_MAP_ZOOM_MAX;
    this.zoomMin = raw === undefined ? ZOOM_RANGE_MIN : clamp(Math.min(raw, this.zoomMax), ZOOM_RANGE_MIN, ZOOM_RANGE_MAX);
  }

  /** Moves the centre so that 20% of the extent width and height stay in the viewport. */
  private clampPan(camera: Camera): Camera {
    const extent = this.extent;
    if (extent === undefined) return camera;
    // Under tilt the centre that shows the whole extent lies off the extent's own
    // centre (the near edge is wider on the screen). The allowed range is widened by
    // that offset on each side, so the fitted camera is never moved by the clamp.
    const fitCentre = this.tilt.tilted
      ? tiltedFitCentre(extent, this.tilt.tiltAngleDegrees, camera.zoom, camera.viewportWidth, camera.viewportHeight, this.maxLift)
      : undefined;
    const axis = (
      centre: number,
      lo: number,
      hi: number,
      viewportPx: number,
      fitAt: number | undefined,
    ): number => {
      const half = viewportPx / camera.zoom / 2;
      const need = Math.min(PAN_KEEP_FRACTION * (hi - lo), 2 * half);
      const widen = fitAt === undefined ? 0 : Math.abs(fitAt - (lo + hi) / 2);
      return clamp(centre, lo + need - half - widen, hi - need + half + widen);
    };
    return {
      ...camera,
      centerX: axis(camera.centerX, extent.minX, extent.maxX, camera.viewportWidth, fitCentre?.x),
      centerY: axis(camera.centerY, extent.minY, extent.maxY, camera.viewportHeight, fitCentre?.y),
    };
  }

  /** Releases the still-layer cache. The View can still draw; the layers are made again. */
  release(): void {
    this.cache.release();
  }

  /**
   * Gives the tilted map a layer that draws the raised blocks on the
   * graphics card, or takes it away with `undefined`. The flat map does not
   * use it. See `TiltedView.setBlockLayer`.
   */
  setBlockLayer(layer: BlockLayer | undefined): void {
    this.blockLayer = layer;
    this.styleVersion++;
  }

  private paintTilted(
    canvas: CanvasInterface,
    camera: Camera,
    state: FullMapState,
    imagesSignature: string,
  ): Notice[] {
    const { tiltAngleDegrees, blockDetail } = this.tilt;
    const cameraError = validateCamera(camera) ?? validateTilt(tiltAngleDegrees);
    if (cameraError) return [notice(`${cameraError.message} Nothing was drawn.`)];
    const routeFill = Math.min(
      ROUTE_LINE_MAX_WIDTH_PX,
      Math.max(ROUTE_LINE_MIN_WIDTH_PX, this.style.routeLineStyle.widthPx),
    );
    const routePx = routeFill + 2 * this.style.routeLineOutlineStyle.widthPx;
    const margin = Math.max(this.widestRoad, routePx / (0.5 * camera.zoom));
    const region = tiltedVisibleRegion(camera, tiltAngleDegrees, this.maxLift, margin);
    if (isViewError(region)) return [notice(`${region.message} Nothing was drawn.`)];
    const visible = computeVisibleSet(this.index, region);
    const notices = drawTiltedMapLayersCached(
      canvas,
      {
        map: this.map,
        style: this.style,
        camera,
        visible,
        remainingRoute: state.remainingRoute,
        position: state.position,
        destinationPlaceId: state.destinationPlaceId,
        images: this.images,
        playerMarker: this.playerMarker,
        roadLabels: this.roadLabels,
        tiltAngleDegrees,
        blockDetail,
        ...(this.blockLayer === undefined
          ? {}
          : { blockLayer: this.blockLayer, blockMeshKey: `${this.mapVersion}|${this.styleVersion}` }),
      },
      this.cache,
      {
        mapVersion: this.mapVersion,
        styleVersion: this.styleVersion,
        camera,
        pixelRatio: canvas.getPixelRatio(),
        imagesSignature,
        destinationPlaceId: state.destinationPlaceId,
        tiltAngleDegrees,
        blockDetailKey: blockDetailKey(blockDetail),
      },
      !this.following,
    );
    this.drawFocusRing(canvas, camera);
    return notices;
  }

  private paint(canvas: CanvasInterface, camera: Camera, state: FullMapState, imagesSignature: string): Notice[] {
    if (this.tilt.tilted) return this.paintTilted(canvas, camera, state, imagesSignature);
    const cameraError = validateCamera(camera);
    if (cameraError) return [notice(`${cameraError.message} Nothing was drawn.`)];
    const region = visibleRegion(camera, 0);
    if (isViewError(region)) return [notice(`${region.message} Nothing was drawn.`)];
    const visible = computeVisibleSet(this.index, region);
    const notices = drawMapLayersCached(
      canvas,
      {
        map: this.map,
        style: this.style,
        camera,
        visible,
        remainingRoute: state.remainingRoute,
        position: state.position,
        destinationPlaceId: state.destinationPlaceId,
        images: this.images,
        playerMarker: this.playerMarker,
        roadLabels: this.roadLabels,
        blockShadows: this.flatShadows,
      },
      this.cache,
      {
        mapVersion: this.mapVersion,
        styleVersion: this.styleVersion,
        camera,
        pixelRatio: canvas.getPixelRatio(),
        imagesSignature,
        destinationPlaceId: state.destinationPlaceId,
      },
      !this.following,
    );
    this.drawFocusRing(canvas, camera);
    return notices;
  }

  /** A two-colour ring around the focused place, in screen coordinates. */
  private drawFocusRing(canvas: CanvasInterface, camera: Camera): void {
    const place = this.map.places.find((p) => p.id === this.focusedPlaceId);
    if (place === undefined) return;
    const at = { x: place.x, y: place.y };
    const screen = this.tilt.tilted
      ? projectTilted(at, elevationAt(this.map, at), this.tilt.tiltAngleDegrees, camera)
      : worldToScreen(camera, at);
    if (isViewError(screen)) return;
    canvas.save();
    canvas.setLineDash([]);
    canvas.setStrokeColor(this.style.placeLabelBackgroundColor);
    canvas.setLineWidth(5);
    canvas.beginPath();
    canvas.arc(screen.x, screen.y, FOCUS_RING_RADIUS_PX, 0, Math.PI * 2);
    canvas.stroke();
    canvas.setStrokeColor(this.style.rimColor);
    canvas.setLineWidth(3);
    canvas.beginPath();
    canvas.arc(screen.x, screen.y, FOCUS_RING_RADIUS_PX, 0, Math.PI * 2);
    canvas.stroke();
    canvas.restore();
  }
}

function placeName(name: string, id: string): string {
  return typeof name === "string" && name.trim() !== "" ? name : id;
}

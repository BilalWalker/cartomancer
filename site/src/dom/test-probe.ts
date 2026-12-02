// Test_Probe: `window.__test`, installed only when the page address has the `test` query
// parameter (as City Run's and Room Finder's probes are). Browser checks read the Hero's
// framing through it. Plain data; no call throws to the page; no clock is read.
import { isViewError, projectTilted } from "@kit/index.js";
import type { Engine } from "@kit/index.js";
import {
  HERO_TILT_DEGREES,
  blockWidthWorld,
  mapBoundsOf,
  visibleQuad,
} from "../core/hero-framing.js";
import type { MapBounds } from "../core/hero-framing.js";
import type { HeroHandle } from "./hero.js";

interface Pt {
  x: number;
  y: number;
}

export interface HeroProbeState {
  canvas: { width: number; height: number };
  /** The Vehicle's screen row as a share of the canvas height, from the tracked camera. */
  vehicleRow: number | undefined;
  /** The Vehicle's screen column as a share of the canvas width. */
  vehicleColumn: number | undefined;
  /** True when the Vehicle is drawn inside the canvas. */
  vehicleOnCanvas: boolean | undefined;
  vehicle: Pt | undefined;
  blockWidth: number | undefined;
  /** Block_Widths spanned by the canvas width on the camera-centre row. */
  blocksAcross: number | undefined;
  zoom: number | undefined;
  quad: Pt[] | undefined;
  bounds: MapBounds | undefined;
  /** True when every corner of the visible ground quad lies inside the map bounds. */
  quadInsideBounds: boolean | undefined;
  /** Length of the whole route in world units, 0 without a route. */
  routeLength: number;
  /** Ids of the roads the whole route uses, in order, each once. Empty without a route. */
  routeRoadIds: string[];
  /** Ids of the roads the engine lists as blocked (crossing a blocked area). */
  blockedRoadIds: string[];
  following: boolean;
  rerouteCount: number;
}

export interface HeroTestProbe {
  /** A fresh plain snapshot, read live on every call. */
  getState(): HeroProbeState;
  /** Every place with its current screen position (undefined when the camera is unknown). */
  getPlaces(): Array<{ id: string; name: string; x: number; y: number; screen: Pt | undefined }>;
  /**
   * Sets the destination to a place, as a click on it would. Returns true when the engine found
   * a route. On false the engine holds no route, so the caller sets another place.
   */
  setDestination(placeId: string): boolean;
}

const INSIDE_TOLERANCE = 1e-6;

export function createHeroProbe(deps: { hero: HeroHandle; engine: Engine; canvas: HTMLCanvasElement }): HeroTestProbe {
  const { hero, engine, canvas } = deps;

  const getState = (): HeroProbeState => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const map = engine.getMap();
    const bounds = map ? mapBoundsOf(map) : undefined;
    const blockWidth = map ? blockWidthWorld(map) : undefined;
    const camera = hero.getCamera();
    const position = engine.getPosition();
    let vehicleRow: number | undefined;
    let vehicleColumn: number | undefined;
    if (camera && position) {
      const screen = projectTilted({ x: position.x, y: position.y }, 0, HERO_TILT_DEGREES, camera);
      if (!isViewError(screen)) {
        vehicleRow = screen.y / height;
        vehicleColumn = screen.x / width;
      }
    }
    let quad: Pt[] | undefined;
    if (camera) {
      const found = visibleQuad(camera);
      if (!isViewError(found)) quad = found;
    }
    const quadInsideBounds =
      quad && bounds
        ? quad.every(
            (p) =>
              p.x >= bounds.minX - INSIDE_TOLERANCE &&
              p.x <= bounds.maxX + INSIDE_TOLERANCE &&
              p.y >= bounds.minY - INSIDE_TOLERANCE &&
              p.y <= bounds.maxY + INSIDE_TOLERANCE,
          )
        : undefined;
    return {
      canvas: { width, height },
      vehicleRow,
      vehicleColumn,
      vehicleOnCanvas:
        vehicleRow === undefined || vehicleColumn === undefined
          ? undefined
          : vehicleRow >= 0 && vehicleRow <= 1 && vehicleColumn >= 0 && vehicleColumn <= 1,
      vehicle: position ? { x: position.x, y: position.y } : undefined,
      blockWidth,
      blocksAcross: camera && blockWidth ? width / (camera.zoom * blockWidth) : undefined,
      zoom: camera?.zoom,
      quad,
      bounds,
      quadInsideBounds,
      routeLength: engine.getRoute()?.lengthWorldUnits ?? 0,
      routeRoadIds: [...new Set((engine.getRoute()?.parts ?? []).map((part) => part.roadId))],
      blockedRoadIds: engine.getBlockedRoads().map((blocked) => blocked.roadId),
      following: hero.isFollowing(),
      rerouteCount: engine.getRerouteCount(),
    };
  };

  const getPlaces: HeroTestProbe["getPlaces"] = () => {
    const camera = hero.getCamera();
    return engine.getPlaces().map((p) => {
      let screen: Pt | undefined;
      if (camera) {
        const s = projectTilted({ x: p.x, y: p.y }, 0, HERO_TILT_DEGREES, camera);
        if (!isViewError(s)) screen = { x: s.x, y: s.y };
      }
      return { id: p.id, name: p.name, x: p.x, y: p.y, screen };
    });
  };

  const setDestination: HeroTestProbe["setDestination"] = (placeId) => {
    const target = { placeId };
    const answer = engine.setDestination(target);
    if ("parts" in answer) {
      hero.adoptDestination(target);
      return true;
    }
    return false;
  };

  return { getState, getPlaces, setDestination };
}

/**
 * Install `target.__test` only when `search` (for example "?test") has the `test` parameter.
 * Returns whether the probe was installed.
 */
export function installHeroProbe(
  target: { __test?: unknown },
  search: string,
  make: () => HeroTestProbe,
): boolean {
  let wanted = false;
  try {
    wanted = new URLSearchParams(search).has("test");
  } catch {
    wanted = false;
  }
  if (!wanted) return false;
  target.__test = make();
  return true;
}

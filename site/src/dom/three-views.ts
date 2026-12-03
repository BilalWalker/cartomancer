import { isViewError, mountFullMap, mountMinimap, mountTiltedView } from "@kit/index.js";
import type { Destination, Engine, FullMapSelection, ImageLookup } from "@kit/index.js";
import { HERO_VIEW_OPTIONS } from "../../../apps/city-run/src/views.js";
import { viewError } from "../../../apps/city-run/src/voice.js";
import { pageVoice } from "../core/page-voice.js";
import type { ViewKey } from "../core/page-voice.js";
import type { FrameLoop } from "./frame-loop.js";
import type { HeroHandle } from "./hero.js";
import type { VisibilityGate } from "./visibility-gate.js";

/** Ids of the elements this Section builds inside `<section id="three-views">`. */
export const THREE_VIEWS_NO_WAY_ID = "three-views-no-way";
export const THREE_VIEWS_ERROR_ID = "three-views-error";

/** The three views, in the order the page shows them (and the order at 375 px). */
export const VIEW_ORDER: readonly ViewKey[] = ["minimap", "flat", "tilted"];

/** The part of an element that shows a message. */
export interface MessageSlot {
  textContent: string | null;
  hidden: boolean;
}

/** The kit mount functions, injected so tests can use fakes. */
export interface ThreeViewsMounts {
  minimap: typeof mountMinimap;
  fullMap: typeof mountFullMap;
  tilted: typeof mountTiltedView;
}

export interface ThreeViewsDeps {
  /** The SAME Hero_Engine instance that the Hero drives (Requirement 7.2). */
  engine: Engine;
  canvases: {
    mini: Parameters<typeof mountMinimap>[0];
    flat: Parameters<typeof mountFullMap>[0];
    tilted: Parameters<typeof mountTiltedView>[0];
  };
  /** The Section's own Visibility_Gate. */
  gate: VisibilityGate;
  /** The Section's claim on the simulation (see sim-ownership.ts). */
  loop: Pick<FrameLoop, "start" | "stop">;
  /** A click on the flat map tells the Hero which destination the vehicle now drives to. */
  hero: Pick<HeroHandle, "adoptDestination">;
  /** Shows the no-way message (Requirement 7.7). */
  noWaySlot: MessageSlot;
  /** Shows a kit ViewError of any of the three mounts. */
  errorSlot: MessageSlot;
  /** Replaces the kit mount functions (tests pass fakes). */
  mounts?: Partial<ThreeViewsMounts>;
  /** The loaded pictures the City Run map refers to (its ground picture), for all three views. */
  images?: ImageLookup;
}

export interface ThreeViews {
  /** True while the three views are mounted (the Section is visible). */
  isMounted(): boolean;
  /** Called once per frame of the shared loop; clears the no-way message once a route exists again. */
  frame(): void;
  /** The same as a click on the flat map (used by the click handler). */
  select(selection: FullMapSelection): void;
  destroy(): void;
}

interface Destroyable {
  destroy(): void;
}

/**
 * The behaviour of the One map three views Section. While the Section is visible the minimap,
 * the flat full map and the tilted view are mounted on the shared Hero_Engine; on a loss of
 * visibility all three handles are destroyed (0 frames drawn, Decision K2) and the loop claim is
 * released; on a return they are mounted again and the claim is taken, so the first frame draws
 * the position, route and destination the engine still holds.
 *
 * A click on the flat map sets the destination on the engine like the Hero does. When the engine
 * answers that no way exists, its state holds no route, so the kit draws no route line, and the
 * message stays until a route exists again (a later click with a way).
 */
export function createThreeViews(deps: ThreeViewsDeps): ThreeViews {
  const mounts: ThreeViewsMounts = {
    minimap: deps.mounts?.minimap ?? mountMinimap,
    fullMap: deps.mounts?.fullMap ?? mountFullMap,
    tilted: deps.mounts?.tilted ?? mountTiltedView,
  };
  let handles: Destroyable[] = [];
  let mounted = false;
  let noWayShown = false;

  const setNoWay = (shown: boolean): void => {
    noWayShown = shown;
    deps.noWaySlot.textContent = shown ? pageVoice.threeViewNoWay() : "";
    deps.noWaySlot.hidden = !shown;
  };

  function select(selection: FullMapSelection): void {
    const target: Destination =
      selection.kind === "place" ? { placeId: selection.placeId } : { point: selection.point };
    const answer = deps.engine.setDestination(target);
    if ("parts" in answer) {
      deps.hero.adoptDestination(target);
      setNoWay(false);
    } else {
      setNoWay(true);
    }
  }

  function mountAll(): void {
    const errors: string[] = [];
    const pictures = {
      smoothPictures: HERO_VIEW_OPTIONS.smoothPictures,
      ...(deps.images === undefined ? {} : { images: deps.images }),
    };
    const keep = (result: unknown): void => {
      if (isViewError(result)) errors.push(viewError(result.message));
      else handles.push(result as Destroyable);
    };
    keep(
      mounts.minimap(deps.canvases.mini, deps.engine, {
        zoom: 1.5,
        playerMarker: HERO_VIEW_OPTIONS.playerMarker,
        ...pictures,
      }),
    );
    keep(
      mounts.fullMap(deps.canvases.flat, deps.engine, {
        tilted: false,
        playerMarker: HERO_VIEW_OPTIONS.playerMarker,
        onSelect: select,
        ...pictures,
      }),
    );
    keep(
      mounts.tilted(deps.canvases.tilted, deps.engine, {
        tiltAngleDegrees: HERO_VIEW_OPTIONS.tiltAngleDegrees,
        blockDetail: { ...HERO_VIEW_OPTIONS.blockDetail },
        playerMarker: HERO_VIEW_OPTIONS.playerMarker,
        renderer: "webgl",
        ...pictures,
      }),
    );
    deps.errorSlot.textContent = errors.join(" ");
    deps.errorSlot.hidden = errors.length === 0;
  }

  function show(): void {
    if (mounted) return;
    mounted = true;
    mountAll();
    deps.loop.start();
  }

  function hide(): void {
    if (!mounted) return;
    mounted = false;
    deps.loop.stop();
    const open = handles;
    handles = [];
    for (const handle of open) handle.destroy();
  }

  if (deps.gate.isVisible()) show();
  const unsubscribe = deps.gate.onChange((visible) => {
    if (visible) show();
    else hide();
  });

  return {
    isMounted: () => mounted,
    frame() {
      if (noWayShown && deps.engine.getRoute() !== undefined) setNoWay(false);
    },
    select,
    destroy() {
      unsubscribe();
      hide();
    },
  };
}

/** A figure with a canvas and its caption: the name and one sentence, as real text. */
function figure(doc: Document, view: ViewKey): { figure: HTMLElement; canvas: HTMLCanvasElement } {
  const el = doc.createElement("figure");
  el.className = "three-view three-view-" + view;
  const canvas = doc.createElement("canvas");
  canvas.className = "three-view-canvas";
  const nameId = "three-view-name-" + view;
  const sentenceId = "three-view-sentence-" + view;
  canvas.setAttribute("aria-labelledby", nameId);
  canvas.setAttribute("aria-describedby", sentenceId);
  if (view === "flat") canvas.tabIndex = 0;
  const caption = doc.createElement("figcaption");
  const name = doc.createElement("strong");
  name.id = nameId;
  name.textContent = pageVoice.threeViewName(view);
  const sentence = doc.createElement("span");
  sentence.id = sentenceId;
  sentence.textContent = pageVoice.threeViewSentence(view);
  caption.append(name, doc.createTextNode(" "), sentence);
  el.append(canvas, caption);
  return { figure: el, canvas };
}

/**
 * Fills the empty `<section id="three-views">`: a heading, the three figures in the order
 * minimap, flat map, tilted map, the no-way message and the error slot. Then it creates the
 * Section behaviour. The Section is created hidden-by-default: nothing is mounted until its
 * own gate reports that it is visible.
 */
export function mountThreeViews(
  doc: Document,
  section: HTMLElement,
  deps: Pick<ThreeViewsDeps, "engine" | "gate" | "loop" | "hero" | "mounts" | "images">,
): ThreeViews {
  const heading = doc.createElement("h2");
  heading.textContent = pageVoice.threeViewsHeading();
  const grid = doc.createElement("div");
  grid.className = "three-views-grid";
  const figures = {
    minimap: figure(doc, "minimap"),
    flat: figure(doc, "flat"),
    tilted: figure(doc, "tilted"),
  };
  for (const view of VIEW_ORDER) grid.append(figures[view].figure);
  const noWaySlot = doc.createElement("p");
  noWaySlot.id = THREE_VIEWS_NO_WAY_ID;
  noWaySlot.className = "three-views-message";
  noWaySlot.setAttribute("role", "status");
  noWaySlot.hidden = true;
  const errorSlot = doc.createElement("p");
  errorSlot.id = THREE_VIEWS_ERROR_ID;
  errorSlot.className = "three-views-message";
  errorSlot.setAttribute("role", "alert");
  errorSlot.hidden = true;
  section.append(heading, grid, noWaySlot, errorSlot);
  return createThreeViews({
    ...deps,
    canvases: {
      mini: figures.minimap.canvas,
      flat: figures.flat.canvas,
      tilted: figures.tilted.canvas,
    },
    noWaySlot,
    errorSlot,
  });
}

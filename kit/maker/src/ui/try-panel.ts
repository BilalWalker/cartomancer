// The Try_It panel. It shows the map being drawn in the kit's Full_Map on its
// own canvas, flat or tilted, with a Start and a Destination chosen from lists
// or by the next click. The Document reaches it 250 ms after the last change,
// through the Debouncer, and `TrySession` keeps the start and the destination
// across edits.
//
// The kit view is given in (`mount`), so a test can pass a fake. A canvas that
// has no size yet (hidden panel, tab not shown) is waited out: nothing is
// mounted, nothing is reported, and the mount happens when a size returns.
// A `ViewError` is shown in the panel; the editor never hears of it.

import { isViewError } from "@kit/index.js";
import type {
  FullMapCanvas,
  FullMapEngine,
  FullMapHandle,
  ImageLookup,
  FullMapMountOptions,
  FullMapSelection,
  LiveRegionElement,
  ViewError,
} from "@kit/index.js";
import { Debouncer } from "../model/debounce.js";
import type { Scheduler } from "../model/debounce.js";
import { documentToText } from "../model/serialize.js";
import { TrySession } from "../model/try-session.js";
import type { Spot, TryEngine } from "../model/try-session.js";
import type { Document } from "../model/types.js";
import * as voice from "../voice.js";
import type { NoteLike } from "./dom-like.js";

export type TryView = "flat" | "tilted";

/** The detail of the tilted Try it view: the look of the example maps. */
export const TRY_BLOCK_DETAIL = {
  shadow: true,
  outline: false,
  shading: true,
  roofs: true,
  facades: true,
  trees: true,
  hills: true,
} as const;
export type ClickMode = "destination" | "start";

/** What the panel needs from an Engine: the session's part and the view's part. */
export type TryPanelEngine = TryEngine & FullMapEngine;

/** `mountFullMap`, or a stand-in with the same shape. */
export type MountFullMap = (
  canvas: FullMapCanvas,
  engine: FullMapEngine,
  options?: FullMapMountOptions,
) => FullMapHandle | ViewError;

export interface ChoiceOption {
  value: string;
  label: string;
}

/** A list of places the user picks from. */
export interface ChoiceListLike {
  value: string;
  disabled: boolean;
  setOptions(options: readonly ChoiceOption[]): void;
  addEventListener(type: string, listener: () => void): void;
}

/** A button of the panel. */
export interface TryButtonLike {
  textContent: string | null;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: () => void): void;
}

/** A `<select>` element, as far as the panel touches it. */
export interface SelectLike {
  value: string;
  disabled: boolean;
  replaceChildren(...nodes: unknown[]): void;
  addEventListener(type: string, listener: () => void): void;
}

/** Wraps a `<select>` as the panel's list. `createOption` makes one `<option>`. */
export function domChoiceList(
  select: SelectLike,
  createOption: (value: string, label: string) => unknown,
): ChoiceListLike {
  return {
    get value(): string {
      return select.value;
    },
    set value(next: string) {
      select.value = next;
    },
    get disabled(): boolean {
      return select.disabled;
    },
    set disabled(next: boolean) {
      select.disabled = next;
    },
    setOptions: (options) => select.replaceChildren(...options.map((o) => createOption(o.value, o.label))),
    addEventListener: (type, listener) => select.addEventListener(type, listener),
  };
}

export interface TryPanelDeps {
  /** The page's timers and clock. The clock gives the frame time that `feedPosition` needs. */
  scheduler: Scheduler & { now(): number };
  /** Makes the panel's own Engine. The editor has another one, so the two views coexist. */
  makeEngine: () => TryPanelEngine;
  mount: MountFullMap;
  canvas: FullMapCanvas;
  /** Becomes the kit's polite live region for the guidance sentence. */
  liveRegion: LiveRegionElement;
  startList: ChoiceListLike;
  destinationList: ChoiceListLike;
  flatButton: TryButtonLike;
  tiltedButton: TryButtonLike;
  modeButton: TryButtonLike;
  fitButton: TryButtonLike;
  /** The way to go, or why there is none. */
  guidanceLine: NoteLike;
  /** Everything else the panel has to say: errors, notes, the Fit offer. */
  messageLine: NoteLike;
  /** The pictures the page has read, such as the background picture to trace over. */
  images?: ImageLookup;
}

/** What the test probe reads. */
export interface TryProbeData {
  start: Spot | null;
  destination: Spot | null;
  /** Length of the route in world units, or null when there is no route. */
  routeLength: number | null;
  rerouteCount: number;
  mapVersion: number;
  /** The Engine's message when there is no way, else null. */
  noWay: string | null;
  view: TryView;
  /** True while a kit view is mounted. */
  viewShown: boolean;
}

export interface TryPanel {
  /** The Document changed: load it 250 ms after the last change. */
  documentChanged(doc: Document): void;
  /** The next Document is another map (Open or New): frame it when it loads. */
  willReplace(): void;
  /** Loads the Document now (the first time the page opens). */
  runNow(doc: Document): void;
  /** The canvas has this size in CSS pixels. A size below one pixel is waited out. */
  sizeChanged(cssWidth: number, cssHeight: number): void;
  /** A picture was read: the view is mounted again so that it draws it. */
  picturesChanged(): void;
  probe(): TryProbeData;
  readonly view: TryView;
  readonly clickMode: ClickMode;
  readonly shown: boolean;
  destroy(): void;
}

const NO_OPTIONS = "[]";

/** True when the Document has no road and no place to frame. */
function isBlank(doc: Document): boolean {
  return doc.nodes.length === 0 && doc.roads.length === 0 && doc.places.length === 0;
}

export function mountTryPanel(deps: TryPanelDeps): TryPanel {
  const engine = deps.makeEngine();
  const session = new TrySession(engine);
  const debouncer = new Debouncer<Document>(deps.scheduler, (doc) => load(doc));

  let loadedDoc: Document | undefined;
  let handle: FullMapHandle | undefined;
  let tilted = false;
  let mode: ClickMode = "destination";
  let hasSize = false;
  let destroyed = false;
  let replacedNext = false;

  // The things the panel may be saying besides the guidance.
  let viewError: string | undefined;
  let loadError: string | undefined;
  let viewNote: string | undefined;
  let fitOffer: string | undefined;
  let choiceError: string | undefined;
  let notes: string[] = [];

  const listSignatures = new Map<ChoiceListLike, string>();

  const describe = (spot: Spot | undefined): string =>
    spot !== undefined && "placeId" in spot ? spot.placeId : "";

  function render(): void {
    const snap = session.snapshot();

    // The lists.
    const places = loadedDoc?.places ?? [];
    const fill = (list: ChoiceListLike, spot: Spot | undefined): void => {
      const value = describe(spot);
      const first = spot !== undefined && "point" in spot ? voice.trySpot : voice.tryChoosePlace;
      const options: ChoiceOption[] = [
        { value: "", label: first },
        ...places.map((p) => ({ value: p.id, label: p.name })),
      ];
      const signature = JSON.stringify(options);
      if ((listSignatures.get(list) ?? NO_OPTIONS) !== signature) {
        list.setOptions(options);
        listSignatures.set(list, signature);
      }
      list.value = value;
      list.disabled = places.length === 0;
    };
    fill(deps.startList, snap.start);
    fill(deps.destinationList, snap.destination);

    // The buttons.
    deps.flatButton.setAttribute("aria-pressed", String(!tilted));
    deps.tiltedButton.setAttribute("aria-pressed", String(tilted));
    deps.modeButton.textContent = voice.tryNextClickSets(mode);
    deps.modeButton.setAttribute("aria-pressed", String(mode === "start"));

    // The guidance line: the way, or why there is none.
    let guidance: string;
    if (snap.start === undefined) guidance = voice.tryItDrawRoadFirst;
    else if (snap.destination === undefined) guidance = voice.tryChooseDestination;
    else if (snap.noWay !== undefined) guidance = snap.noWay;
    else if (snap.route !== undefined && snap.guidanceSentence !== "") guidance = snap.guidanceSentence;
    else guidance = voice.tryChooseDestination;
    deps.guidanceLine.textContent = guidance;

    // The message line.
    const said = [viewError, loadError, choiceError, ...notes, viewNote, fitOffer].filter(
      (text): text is string => text !== undefined && text !== "",
    );
    deps.messageLine.textContent = said.join(" ");
    deps.messageLine.hidden = said.length === 0;
  }

  function mountNow(): void {
    const options: FullMapMountOptions = {
      tilted,
      flatShadows: true,
      // Tilted, the buildings, trees and hills are drawn on the graphics card with the look of
      // the example maps: lit walls, glass panes, roofs, standing trees and hills. Where WebGL
      // cannot be had the kit draws them in 2D.
      renderer: "webgl",
      blockDetail: TRY_BLOCK_DETAIL,
      ...(deps.images !== undefined ? { images: deps.images } : {}),
      liveRegion: deps.liveRegion,
      onSelect: (selection) => choose(selection),
      onNotice: (notice) => {
        viewNote = notice.message;
        render();
      },
    };
    const result = deps.mount(deps.canvas, engine, options);
    if (isViewError(result)) {
      handle = undefined;
      viewError = voice.viewError(result.message);
    } else {
      handle = result;
      viewError = undefined;
    }
  }

  /** Mounts the view once there is a map and a size. */
  function ensureMounted(): void {
    if (destroyed || handle !== undefined || !hasSize || loadedDoc === undefined) return;
    mountNow();
  }

  function load(doc: Document): void {
    if (destroyed) return;
    const outcome = session.load(documentToText(doc), deps.scheduler.now());
    if (!outcome.ok) {
      loadError = loadedDoc === undefined ? outcome.message : voice.tryItKeptOldMap(outcome.message);
      render();
      return;
    }
    loadError = undefined;
    choiceError = undefined;
    notes = outcome.notes;
    const before = loadedDoc?.size;
    fitOffer =
      before !== undefined && (before.width !== doc.size.width || before.height !== doc.size.height)
        ? voice.tryFitOffer
        : fitOffer;
    // A map that had nothing in it has no camera worth keeping: the view was
    // built with default framing, so the new content may lie outside it. Mount
    // again, which frames the whole map.
    // The same holds for a map that was opened or started new over another.
    const replaced = replacedNext;
    replacedNext = false;
    const firstContent = loadedDoc !== undefined && isBlank(loadedDoc) && !isBlank(doc);
    if ((firstContent || replaced) && handle !== undefined) {
      handle.destroy();
      handle = undefined;
    }
    // A note about the old map is out of date. The view says its notes about
    // the new map itself, when it takes the map.
    viewNote = undefined;
    loadedDoc = doc;
    ensureMounted();
    render();
  }

  function choose(selection: FullMapSelection): void {
    const spot: Spot =
      selection.kind === "place" ? { placeId: selection.placeId } : { point: { x: selection.point.x, y: selection.point.y } };
    const now = deps.scheduler.now();
    const outcome = mode === "start" ? session.setStart(spot, now) : session.setDestination(spot, now);
    choiceError = outcome.ok ? undefined : outcome.message;
    mode = "destination";
    render();
  }

  function chooseFromList(which: "start" | "destination"): void {
    const list = which === "start" ? deps.startList : deps.destinationList;
    const placeId = list.value;
    if (placeId === "") {
      render();
      return;
    }
    const now = deps.scheduler.now();
    const spot: Spot = { placeId };
    const outcome = which === "start" ? session.setStart(spot, now) : session.setDestination(spot, now);
    choiceError = outcome.ok ? undefined : outcome.message;
    render();
  }

  function setTilted(next: boolean): void {
    if (next === tilted) return;
    tilted = next;
    viewNote = undefined;
    viewError = undefined;
    if (handle !== undefined) {
      handle.destroy();
      handle = undefined;
    }
    ensureMounted();
    render();
  }

  deps.startList.addEventListener("change", () => chooseFromList("start"));
  deps.destinationList.addEventListener("change", () => chooseFromList("destination"));
  deps.flatButton.addEventListener("click", () => setTilted(false));
  deps.tiltedButton.addEventListener("click", () => setTilted(true));
  deps.modeButton.addEventListener("click", () => {
    mode = mode === "destination" ? "start" : "destination";
    render();
  });
  deps.fitButton.addEventListener("click", () => {
    fitOffer = undefined;
    const problem = handle?.fit();
    if (problem !== undefined) viewNote = problem.message;
    render();
  });

  render();

  return {
    documentChanged: (doc) => debouncer.schedule(doc),
    willReplace: () => {
      replacedNext = true;
    },
    runNow: (doc) => {
      debouncer.cancel();
      load(doc);
    },
    picturesChanged() {
      if (destroyed || handle === undefined) return;
      handle.destroy();
      handle = undefined;
      viewNote = undefined;
      ensureMounted();
      render();
    },
    sizeChanged(cssWidth, cssHeight) {
      if (destroyed) return;
      if (!(cssWidth >= 1) || !(cssHeight >= 1)) {
        hasSize = false;
        return;
      }
      const returned = !hasSize;
      hasSize = true;
      if (returned) viewNote = undefined;
      if (handle === undefined) ensureMounted();
      else {
        const problem = handle.resize();
        if (problem !== undefined) viewNote = problem.message;
      }
      render();
    },
    probe(): TryProbeData {
      const snap = session.snapshot();
      return {
        start: snap.start ?? null,
        destination: snap.destination ?? null,
        routeLength: snap.route !== undefined ? snap.route.lengthWorldUnits : null,
        rerouteCount: snap.rerouteCount,
        mapVersion: snap.mapVersion,
        noWay: snap.noWay ?? null,
        view: tilted ? "tilted" : "flat",
        viewShown: handle !== undefined,
      };
    },
    get view(): TryView {
      return tilted ? "tilted" : "flat";
    },
    get clickMode(): ClickMode {
      return mode;
    },
    get shown(): boolean {
      return handle !== undefined;
    },
    destroy(): void {
      destroyed = true;
      debouncer.cancel();
      handle?.destroy();
      handle = undefined;
    },
  };
}

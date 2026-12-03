// Floor plan view: mounts the kit Full_Map once and keeps it for the life
// of the page. Pure of DOM globals and clock: the kit mount function, the
// picture loader and the resize watcher are injected, so tests use fakes.
//
// Order: decode the picture, mount, fit, then watch the container size.
// A missing picture is told in plain words and the corridors keep working.
// A kit ViewError is told in plain words and the Choosers and Step_List
// stay usable, because nothing here throws.
import { isViewError, mountFullMap } from "@kit/index.js";
import type { Engine, FullMapHandle, FullMapSelection, ImageEntry } from "@kit/index.js";

import { FLOOR_PLAN_REF } from "./map/clinic-layout.js";
import { pictureMissing, viewError, viewNotice } from "./voice.js";

/**
 * The highest zoom, in CSS pixels per metre. The kit's own limit (8) is made
 * for a city: on this 60 m floor it stops the fit at 480 pixels, so the plan
 * stayed small on a wide page and the wheel could not make it larger. At 48
 * the fit fills a page of 1400 pixels and a room can still be looked at
 * twice as close.
 */
export const FLOOR_MAX_ZOOM = 48;

/**
 * The lowest zoom, in CSS pixels per metre. It is given because the kit,
 * when only a highest zoom is given, keeps the lowest zoom at the fit of the
 * first canvas size; after a resize to a smaller canvas the floor then no
 * longer fits. At 3 the 60 m floor fits a canvas from 200 pixels wide.
 */
export const FLOOR_MIN_ZOOM = 3;

/** How many frames a refused fit is tried again. */
const FIT_RETRY_FRAMES = 3;

export interface FloorViewDeps {
  engine: Engine;
  canvas: HTMLCanvasElement;
  liveRegion: HTMLElement;
  /** Decodes the floor plan picture; rejects when it cannot. */
  loadPicture: () => Promise<ImageEntry>;
  /** Plain text for the page (notices and errors). */
  show: (text: string) => void;
  /**
   * Plain text for the quiet status line: a note of the view that is not an
   * error (a zoom limit, for example). Without it a note goes to `show`.
   */
  note?: (text: string) => void;
  /** Calls the callback whenever the canvas container changes size. */
  watchResize: (callback: () => void) => void;
  /**
   * True while the canvas has a size. A hidden container has none, and the kit
   * refuses a resize at size 0, so the resize is skipped until the size is back.
   * Defaults to always true.
   */
  hasSize?: () => boolean;
  /** Takes the page message away again (used when a resize error has passed). */
  clear?: () => void;
  /**
   * Runs the callback at the next frame. Used to try a refused fit again once
   * the kit has built its view. Without it a refused fit is not tried again.
   */
  nextFrame?: (callback: () => void) => void;
  /** Receives a Full_Map selection; the page passes `Game.applySelection` here. */
  onSelect?: (selection: FullMapSelection) => void;
  /** The kit mount function; replaced by a fake in tests. */
  mount?: typeof mountFullMap;
}

export interface FloorView {
  /** The Full_Map handle, or undefined when the mount was refused. */
  handle: FullMapHandle | undefined;
  /** True when the floor plan picture was decoded. */
  pictureLoaded: boolean;
  /**
   * The id of the Room under a point of the canvas, in CSS pixels, or
   * undefined over bare floor or when there is no view. Nothing is selected.
   */
  placeAt(x: number, y: number): string | undefined;
}

function messageOf(result: unknown): string | undefined {
  if (isViewError(result)) return result.message;
  return undefined;
}

export async function mountFloorView(deps: FloorViewDeps): Promise<FloorView> {
  const mount = deps.mount ?? mountFullMap;
  const images: Record<string, ImageEntry> = {};
  let pictureLoaded = false;
  try {
    images[FLOOR_PLAN_REF] = await deps.loadPicture();
    pictureLoaded = true;
  } catch {
    deps.show(pictureMissing());
  }

  const sized = (): boolean => deps.hasSize === undefined || deps.hasSize();

  // View notes are the notices and errors that come from the view itself.
  // The missing-picture line is not one: it stays until the page is reloaded.
  // The kit gives no draw callback, so the size arriving (a resize or a fit
  // that works on a canvas with a size) is the sign that the view draws.
  let viewNoteShown = false;
  const showNote = (text: string): void => {
    viewNoteShown = true;
    deps.show(text);
  };
  const clearViewNotes = (): void => {
    if (!viewNoteShown) return;
    viewNoteShown = false;
    deps.clear?.();
    if (!pictureLoaded) deps.show(pictureMissing());
  };

  let probing = false;
  const result = mount(deps.canvas, deps.engine, {
    playerMarker: "arrow",
    minZoom: FLOOR_MIN_ZOOM,
    maxZoom: FLOOR_MAX_ZOOM,
    onNotice: (notice) => {
      // A canvas without a size is a view that waits, not an error for the
      // visitor; the note would also stay on the page after the size returns.
      if (!sized()) return;
      if (deps.note !== undefined) deps.note(viewNotice(notice.message));
      else showNote(viewNotice(notice.message));
    },
    liveRegion: deps.liveRegion,
    images,
    onSelect: (selection) => {
      // `placeAt` asks the kit what a click would hit; that answer is not a choice.
      if (probing) return;
      deps.onSelect?.(selection);
    },
  });
  const mountMessage = messageOf(result);
  if (mountMessage !== undefined) {
    deps.show(viewError(mountMessage));
    return { handle: undefined, pictureLoaded, placeAt: () => undefined };
  }
  const handle = result as FullMapHandle;

  // Fits the whole floor into the canvas. While the canvas has no size the kit
  // answers fit() with "The view is not ready ..." (kit `viewNotReady`). That
  // is a wait, so nothing is tried and nothing is shown: the next resize fits.
  // The kit builds its view at the first frame that has a size, so a fit made
  // right after the size came can still be refused; it is tried again at the
  // next frames. Only the first fit, at mount, tells the visitor when it fails.
  const fitWhole = (framesLeft: number, tell: boolean): void => {
    if (!sized()) return;
    const message = messageOf(handle.fit());
    if (message === undefined) return;
    if (framesLeft > 0 && deps.nextFrame !== undefined) {
      deps.nextFrame(() => fitWhole(framesLeft - 1, tell));
      return;
    }
    if (tell) showNote(viewNotice(message));
  };
  fitWhole(FIT_RETRY_FRAMES, true);

  deps.watchResize(() => {
    if (!sized()) return;
    const resizeMessage = messageOf(handle.resize());
    if (resizeMessage !== undefined) {
      showNote(viewError(resizeMessage));
    } else {
      clearViewNotes();
    }
    fitWhole(FIT_RETRY_FRAMES, false);
  });
  // The kit's handle has no hit test of its own. Its `select` answers with
  // what a click at the point would choose and hands that to `onSelect`; the
  // flag keeps that hand-over from reaching the page.
  const placeAt = (x: number, y: number): string | undefined => {
    probing = true;
    try {
      const answer = handle.select({ x, y });
      if (isViewError(answer)) return undefined;
      return answer.selection.kind === "place" ? answer.selection.placeId : undefined;
    } finally {
      probing = false;
    }
  };
  return { handle, pictureLoaded, placeAt };
}

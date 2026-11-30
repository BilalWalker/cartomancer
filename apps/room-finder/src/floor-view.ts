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

export interface FloorViewDeps {
  engine: Engine;
  canvas: HTMLCanvasElement;
  liveRegion: HTMLElement;
  /** Decodes the floor plan picture; rejects when it cannot. */
  loadPicture: () => Promise<ImageEntry>;
  /** Plain text for the page (notices and errors). */
  show: (text: string) => void;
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

  const result = mount(deps.canvas, deps.engine, {
    playerMarker: "arrow",
    onNotice: (notice) => {
      // A hidden canvas has no size and the kit says so; nobody can see the
      // view then, and the message would stay on the page after it returns.
      if (deps.hasSize !== undefined && !deps.hasSize()) return;
      deps.show(viewNotice(notice.message));
    },
    liveRegion: deps.liveRegion,
    images,
    onSelect: deps.onSelect ?? (() => {}),
  });
  const mountMessage = messageOf(result);
  if (mountMessage !== undefined) {
    deps.show(viewError(mountMessage));
    return { handle: undefined, pictureLoaded };
  }
  const handle = result as FullMapHandle;

  const fitMessage = messageOf(handle.fit());
  if (fitMessage !== undefined) deps.show(viewNotice(fitMessage));

  // Only a message this resize watcher put on the page is taken away again by
  // it; a missing picture or a mount notice stays.
  let resizeErrorShown = false;
  deps.watchResize(() => {
    if (deps.hasSize !== undefined && !deps.hasSize()) return;
    const resizeMessage = messageOf(handle.resize());
    if (resizeMessage !== undefined) {
      resizeErrorShown = true;
      deps.show(viewError(resizeMessage));
    } else if (resizeErrorShown) {
      resizeErrorShown = false;
      deps.clear?.();
    }
  });
  return { handle, pictureLoaded };
}

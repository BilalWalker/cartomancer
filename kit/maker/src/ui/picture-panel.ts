// The Picture tool's row: choose a picture to trace over (a floor plan, a
// sketch, a screenshot), set its width on the map and how strongly it shows,
// or remove it. The picture lies under the map from its top left corner.
// The map file keeps only its name, scale and strength; the picture itself
// stays in this page, so a map opened later names a picture that has to be
// chosen again. Every change is one History step through `commit`.

import { asImageHandle } from "@kit/index.js";
import type { ImageEntry, ImageLookup } from "@kit/index.js";
import {
  DEFAULT_PICTURE_OPACITY,
  fitPictureScale,
  PICTURE_FILE_TYPES,
  pictureRefFor,
  pictureWidthOnMap,
  removeBackgroundPicture,
  scaleForWidth,
  setBackgroundPicture,
} from "../model/background-picture.js";
import type { Document } from "../model/types.js";
import { picture as say } from "../voice.js";
import type { BoxLike, ButtonLike, NoteLike } from "./dom-like.js";

/** A chosen file: its name and kind, and whatever the loader needs to read it. */
export interface PictureFileLike {
  name: string;
  type: string;
}

export interface PictureFileFieldLike {
  files: ArrayLike<PictureFileLike> | null;
  value: string;
  click(): void;
  addEventListener(type: string, listener: () => void): void;
}

export interface PictureNumberFieldLike {
  value: string;
  disabled: boolean;
  addEventListener(type: string, listener: () => void): void;
}

/** A picture read from a file: something the canvas can draw, and its size in pixels. */
export interface LoadedPicture {
  image: unknown;
  width: number;
  height: number;
}

export interface PicturePanelDeps {
  row: BoxLike;
  chooseButton: ButtonLike;
  fileField: PictureFileFieldLike;
  widthField: PictureNumberFieldLike;
  strengthField: PictureNumberFieldLike;
  removeButton: ButtonLike;
  message: NoteLike;
  /** The Document as it is now. */
  present(): Document;
  /** Makes the Document a History step. */
  commit(doc: Document): void;
  /** Reads a chosen file as a picture; rejects when the browser cannot. */
  loadPicture(file: PictureFileLike): Promise<LoadedPicture>;
  /** The pictures this page has, for the editor and Try it; called after each picture is read. */
  picturesChanged(lookup: ImageLookup): void;
}

export interface PicturePanel {
  /** Shows the row while the Picture tool is active. */
  syncTool(tool: string): void;
  /** Fills the fields from the Document shown now. */
  show(doc: Document): void;
  /** The pictures read so far, by their name in the map file. */
  readonly lookup: ImageLookup;
  /** Waits for the picture being read, if any (for tests). */
  settled(): Promise<void>;
}

export function mountPicturePanel(deps: PicturePanelDeps): PicturePanel {
  const pictures = new Map<string, ImageEntry>();
  const lookup: ImageLookup = (ref) => pictures.get(ref);
  let reading: Promise<void> = Promise.resolve();
  let shownDoc: Document | undefined;
  /** A message about the last action; the row's own text otherwise. */
  let said: string | undefined;

  const set = (doc: Document, change: { ref: string; scale: number; opacity: number }): boolean => {
    const result = setBackgroundPicture(doc, change);
    if (result.error !== undefined) return false;
    if (result.doc !== doc) deps.commit(result.doc);
    return true;
  };

  function render(): void {
    const doc = shownDoc;
    const now = doc?.backgroundPicture;
    const entry = now === undefined ? undefined : pictures.get(now.ref);
    deps.removeButton.disabled = now === undefined;
    deps.strengthField.disabled = now === undefined;
    deps.widthField.disabled = entry === undefined;
    deps.strengthField.value = now === undefined ? String(Math.round(DEFAULT_PICTURE_OPACITY * 100)) : String(Math.round(now.opacity * 100));
    deps.widthField.value = now !== undefined && entry !== undefined ? String(pictureWidthOnMap(entry.width, now.scale)) : "";
    const text =
      said ?? (now === undefined ? say.none : entry === undefined ? say.missing(now.ref) : say.shown(now.ref));
    deps.message.textContent = text;
    deps.message.hidden = false;
  }

  /** Counts the files chosen: a file whose reading ends after a later one was chosen is dropped. */
  let chosen = 0;

  async function read(file: PictureFileLike): Promise<void> {
    const mine = ++chosen;
    if (!PICTURE_FILE_TYPES.includes(file.type)) {
      said = say.notAPicture;
      render();
      return;
    }
    let loaded: LoadedPicture;
    try {
      loaded = await deps.loadPicture(file);
    } catch {
      if (mine !== chosen) return;
      said = say.notRead;
      render();
      return;
    }
    // A large picture is read slowly: the file chosen last is the picture, not the one read last.
    if (mine !== chosen) return;
    if (!(loaded.width > 0) || !(loaded.height > 0)) {
      said = say.notRead;
      render();
      return;
    }
    const ref = pictureRefFor(file.name);
    pictures.set(ref, { image: asImageHandle(loaded.image), width: loaded.width, height: loaded.height });
    said = undefined;
    deps.picturesChanged(lookup);
    const doc = deps.present();
    const now = doc.backgroundPicture;
    if (now !== undefined && now.ref === ref) {
      // The picture the map names: it keeps the width and strength the map gives it.
      render();
      return;
    }
    const scale = fitPictureScale(loaded.width, loaded.height, doc.size);
    if (scale === undefined) {
      said = say.notRead;
      render();
      return;
    }
    set(doc, { ref, scale, opacity: now?.opacity ?? DEFAULT_PICTURE_OPACITY });
    render();
  }

  deps.chooseButton.addEventListener("click", () => deps.fileField.click());
  deps.fileField.addEventListener("change", () => {
    const file = deps.fileField.files?.[0];
    // The same file can be chosen again after it was changed on disk.
    deps.fileField.value = "";
    if (file === undefined) return;
    reading = read(file);
  });
  deps.widthField.addEventListener("change", () => {
    const doc = deps.present();
    const now = doc.backgroundPicture;
    const entry = now === undefined ? undefined : pictures.get(now.ref);
    if (now === undefined || entry === undefined) return;
    const scale = scaleForWidth(entry.width, Number(deps.widthField.value));
    said = scale === undefined || !set(doc, { ...now, scale }) ? say.badWidth : undefined;
    render();
  });
  deps.strengthField.addEventListener("change", () => {
    const doc = deps.present();
    const now = doc.backgroundPicture;
    if (now === undefined) return;
    const opacity = Math.min(100, Math.max(0, Number(deps.strengthField.value))) / 100;
    if (Number.isFinite(opacity)) set(doc, { ...now, opacity });
    said = undefined;
    render();
  });
  deps.removeButton.addEventListener("click", () => {
    const doc = deps.present();
    if (doc.backgroundPicture === undefined) return;
    deps.commit(removeBackgroundPicture(doc));
    said = say.removed;
    render();
  });

  return {
    syncTool(tool) {
      const on = tool === "picture";
      if (deps.row.hidden === on) deps.row.hidden = !on;
    },
    show(doc) {
      if (doc !== shownDoc && shownDoc !== undefined && doc.backgroundPicture !== shownDoc.backgroundPicture) said = undefined;
      shownDoc = doc;
      render();
    },
    lookup,
    settled: () => reading,
  };
}

/**
 * Reads a picture file in the browser as a bitmap: no address is made for it
 * and nothing is requested, so the page stays within its own files.
 */
export function browserPictureLoader(
  decode: (file: Blob) => Promise<{ width: number; height: number }>,
): (file: PictureFileLike) => Promise<LoadedPicture> {
  return async (file) => {
    const bitmap = await decode(file as unknown as Blob);
    return { image: bitmap, width: bitmap.width, height: bitmap.height };
  };
}

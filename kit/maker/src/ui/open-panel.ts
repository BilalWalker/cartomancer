// Open: a file chooser, the text read through a fresh Engine, notes for fields
// the format does not keep. A refused file keeps the current Document.

import type { CheckEngine } from "../model/check.js";
import { MAX_FILE_CHARS, textToDocument } from "../model/serialize.js";
import type { Document } from "../model/types.js";
import { importErrors, importNoteText, openErrors, statusOpened } from "../voice.js";
import type { ButtonLike, FileFieldLike, FileLike, NoteLike, TextLike } from "./dom-like.js";

export interface OpenDeps {
  openButton: ButtonLike;
  fileField: FileFieldLike;
  /** Shows the notes of an opened file; hidden when there are none. */
  notesLine: NoteLike;
  statusLine: TextLike;
  /** A fresh Engine for each file, so a refused file cannot leave a half-loaded map. */
  makeEngine: () => CheckEngine;
  /** Replaces the Document. The page makes this one History step. */
  apply: (doc: Document, fileName: string) => void;
}

export interface OpenPanel {
  /** Reads and opens one file. Resolves when done, also when the file was refused. */
  openFile(file: FileLike): Promise<void>;
}

export function mountOpenPanel(deps: OpenDeps): OpenPanel {
  const refuse = (message: string): void => {
    deps.statusLine.textContent = openErrors.refused(message);
  };

  const openFile = async (file: FileLike): Promise<void> => {
    deps.notesLine.textContent = "";
    deps.notesLine.hidden = true;
    if (file.size > MAX_FILE_CHARS) return refuse(importErrors.tooLarge);
    let text: string;
    try {
      text = await file.text();
    } catch {
      return refuse(importErrors.notText);
    }
    const result = textToDocument(text, deps.makeEngine());
    if ("error" in result) return refuse(result.error);
    deps.notesLine.textContent = result.notes.map(importNoteText).join(" ");
    deps.notesLine.hidden = result.notes.length === 0;
    deps.apply(result.doc, file.name);
    deps.statusLine.textContent = statusOpened(file.name);
  };

  deps.openButton.addEventListener("click", () => deps.fileField.click());
  deps.fileField.addEventListener("change", () => {
    const file = deps.fileField.files?.[0];
    if (file === undefined) return;
    void openFile(file).finally(() => {
      // The same file can then be chosen again.
      deps.fileField.value = "";
    });
  });

  return { openFile };
}

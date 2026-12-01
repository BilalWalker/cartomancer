// Save: downloads the map file, shows the "use it in your page" snippet beside
// it, and refuses (naming the Problem to fix) when the Check has a kit error.

import type { CheckEngine } from "../model/check.js";
import { cleanFileName, DEFAULT_FILE_NAME, planSave } from "../model/save.js";
import type { Document } from "../model/types.js";
import { saveErrors, snippet, statusCopied, statusCopyFailed, statusSaved } from "../voice.js";
import type { ButtonLike, FieldLike, TextLike } from "./dom-like.js";

export interface SaveDeps {
  saveButton: ButtonLike;
  nameField: FieldLike;
  /** The block that shows the snippet. */
  snippetBox: TextLike;
  copyButton: ButtonLike;
  statusLine: TextLike;
  /** The Document to save: the one in the History. */
  getDocument: () => Document;
  makeEngine: () => CheckEngine;
  /** Starts the download of `text` as `fileName`. */
  download: (fileName: string, text: string) => void;
  /** Puts text on the clipboard. May refuse. */
  copy: (text: string) => Promise<void>;
  /** Called after a file was handed to the download. */
  onSaved: (doc: Document) => void;
}

export interface SavePanel {
  /** The snippet text now shown. */
  snippetText(): string;
}

export function mountSavePanel(deps: SaveDeps): SavePanel {
  const showSnippet = (): string => {
    const text = snippet(cleanFileName(deps.nameField.value));
    deps.snippetBox.textContent = text;
    return text;
  };

  deps.nameField.value = DEFAULT_FILE_NAME;
  showSnippet();
  deps.nameField.addEventListener("input", showSnippet);

  deps.saveButton.addEventListener("click", () => {
    const doc = deps.getDocument();
    const plan = planSave(doc, deps.makeEngine, deps.nameField.value);
    if (!plan.ok) {
      const message = plan.fix.params["message"];
      deps.statusLine.textContent = saveErrors.kitError(message === undefined ? "" : String(message));
      return;
    }
    deps.nameField.value = plan.fileName;
    showSnippet();
    deps.download(plan.fileName, plan.text);
    deps.onSaved(doc);
    deps.statusLine.textContent = statusSaved(plan.fileName, plan.problems.length);
  });

  deps.copyButton.addEventListener("click", () => {
    deps.copy(showSnippet()).then(
      () => {
        deps.statusLine.textContent = statusCopied;
      },
      () => {
        deps.statusLine.textContent = statusCopyFailed;
      },
    );
  });

  return { snippetText: showSnippet };
}

// The New map dialog. Two fields (width and height), plain errors that name
// the wrong field, and a confirmation step when there are changes that are not
// saved. Nothing changes until the user confirms; every refusal keeps the
// current Document.

import { newDocument, parseNewMapSize } from "../model/new-map.js";
import type { Document, WorkAreaSize } from "../model/types.js";
import { newMapErrors, statusNewMap, statusNewMapCancelled } from "../voice.js";
import type { BoxLike, ButtonLike, FieldLike, KeyEventLike, NoteLike, TextLike } from "./dom-like.js";

export const DEFAULT_NEW_WIDTH = 800;
export const DEFAULT_NEW_HEIGHT = 600;

export interface NewMapDeps {
  box: BoxLike;
  widthField: FieldLike;
  heightField: FieldLike;
  /** Shows the errors; role alert on the page. */
  errorLine: NoteLike;
  /** The question shown while the user is asked to confirm. */
  confirmLine: NoteLike;
  /** The header button that opens the dialog. */
  openButton: ButtonLike;
  createButton: ButtonLike & { hidden?: boolean };
  discardButton: ButtonLike & { hidden?: boolean; focus?(): void };
  cancelButton: ButtonLike;
  statusLine: TextLike;
  /** True when the Document has changes since the last save or new map. */
  isDirty: () => boolean;
  /** Replaces the Document. The page makes this one History step. */
  apply: (doc: Document) => void;
  /** Called after the dialog closes by creating a map or by cancelling. */
  onClosed: () => void;
}

export type NewMapStage = "closed" | "form" | "confirm";

export interface NewMapDialog {
  readonly stage: NewMapStage;
}

export function mountNewMapDialog(deps: NewMapDeps): NewMapDialog {
  let stage: NewMapStage = "closed";
  let pending: WorkAreaSize | null = null;

  const show = (next: NewMapStage): void => {
    stage = next;
    deps.box.hidden = next === "closed";
    deps.confirmLine.hidden = next !== "confirm";
    deps.createButton.hidden = next === "confirm";
    deps.discardButton.hidden = next !== "confirm";
  };

  const clearErrors = (): void => {
    deps.errorLine.textContent = "";
    deps.errorLine.hidden = true;
    deps.widthField.setAttribute("aria-invalid", "false");
    deps.heightField.setAttribute("aria-invalid", "false");
  };

  const open = (): void => {
    deps.widthField.value = String(DEFAULT_NEW_WIDTH);
    deps.heightField.value = String(DEFAULT_NEW_HEIGHT);
    pending = null;
    clearErrors();
    show("form");
    deps.openButton.setAttribute("aria-expanded", "true");
    deps.widthField.focus?.();
  };

  const close = (): void => {
    pending = null;
    show("closed");
    deps.openButton.setAttribute("aria-expanded", "false");
  };

  const create = (): void => {
    const result = parseNewMapSize(deps.widthField.value, deps.heightField.value);
    if ("problems" in result) {
      deps.errorLine.textContent = newMapErrors(result.problems);
      deps.errorLine.hidden = false;
      const first = result.problems[0]?.field;
      deps.widthField.setAttribute("aria-invalid", String(result.problems.some((p) => p.field === "width")));
      deps.heightField.setAttribute("aria-invalid", String(result.problems.some((p) => p.field === "height")));
      (first === "height" ? deps.heightField : deps.widthField).focus?.();
      return;
    }
    clearErrors();
    if (deps.isDirty()) {
      pending = result.size;
      show("confirm");
      deps.discardButton.focus?.();
      return;
    }
    finish(result.size);
  };

  const finish = (size: WorkAreaSize): void => {
    close();
    deps.apply(newDocument(size));
    deps.statusLine.textContent = statusNewMap(size.width, size.height);
    deps.onClosed();
  };

  const cancel = (): void => {
    if (stage === "closed") return;
    close();
    deps.statusLine.textContent = statusNewMapCancelled;
    deps.onClosed();
  };

  deps.openButton.addEventListener("click", open);
  deps.createButton.addEventListener("click", create);
  deps.discardButton.addEventListener("click", () => {
    if (pending !== null) finish(pending);
  });
  deps.cancelButton.addEventListener("click", cancel);
  deps.box.addEventListener("keydown", (event: KeyEventLike) => {
    if (event.key === "Escape") cancel();
  });

  show("closed");
  return {
    get stage(): NewMapStage {
      return stage;
    },
  };
}

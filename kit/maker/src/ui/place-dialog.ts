// The add-Place dialog. The Place Tool asks for it at a point; the user types
// a name and a category. A wrong name or category is said in plain words and
// the dialog stays open; Escape and Cancel add nothing.

import { DEFAULT_CATEGORY, parsePlaceInput } from "../model/places.js";
import type { Pt } from "../model/types.js";
import { placeError, status } from "../voice.js";
import type { BoxLike, ButtonLike, FieldLike, KeyEventLike, NoteLike, TextLike } from "./dom-like.js";

export interface PlaceDialogDeps {
  box: BoxLike;
  nameField: FieldLike;
  categoryField: FieldLike;
  /** Shows the error; role alert on the page. */
  errorLine: NoteLike;
  addButton: ButtonLike;
  cancelButton: ButtonLike;
  statusLine: TextLike;
  /** Adds the Place as one History step. */
  add: (at: Pt, name: string, category: string) => void;
  /** Gives the focus back to the canvas when the dialog closes. */
  restoreFocus?: () => void;
}

export interface PlaceDialog {
  /** Opens the dialog for a Place at `at`. A dialog already open moves to the new point. */
  open(at: Pt): void;
  readonly isOpen: boolean;
}

export function mountPlaceDialog(deps: PlaceDialogDeps): PlaceDialog {
  let at: Pt | null = null;

  const clearError = (): void => {
    deps.errorLine.textContent = "";
    deps.errorLine.hidden = true;
    deps.nameField.setAttribute("aria-invalid", "false");
    deps.categoryField.setAttribute("aria-invalid", "false");
  };

  const close = (): void => {
    at = null;
    deps.box.hidden = true;
  };

  const open = (point: Pt): void => {
    const wasOpen = at !== null;
    at = point;
    if (!wasOpen) {
      deps.nameField.value = "";
      deps.categoryField.value = DEFAULT_CATEGORY;
      clearError();
    }
    deps.box.hidden = false;
    deps.nameField.focus?.();
  };

  const confirm = (): void => {
    if (at === null) return;
    const input = parsePlaceInput(deps.nameField.value, deps.categoryField.value);
    if ("error" in input) {
      deps.errorLine.textContent = placeError(input.error, "add");
      deps.errorLine.hidden = false;
      const nameWrong = input.error === "name-empty" || input.error === "name-long";
      deps.nameField.setAttribute("aria-invalid", String(nameWrong));
      deps.categoryField.setAttribute("aria-invalid", String(!nameWrong));
      (nameWrong ? deps.nameField : deps.categoryField).focus?.();
      return;
    }
    const point = at;
    clearError();
    close();
    deps.add(point, input.name, input.category);
    deps.restoreFocus?.();
  };

  const cancel = (): void => {
    if (at === null) return;
    close();
    deps.statusLine.textContent = status.placeAddCancelled;
    deps.restoreFocus?.();
  };

  const onKey = (event: KeyEventLike): void => {
    if (event.key === "Enter") confirm();
    else if (event.key === "Escape") cancel();
  };

  deps.addButton.addEventListener("click", confirm);
  deps.cancelButton.addEventListener("click", cancel);
  deps.nameField.addEventListener("keydown", onKey);
  deps.categoryField.addEventListener("keydown", onKey);
  deps.box.addEventListener("keydown", (event: KeyEventLike) => {
    if (event.key === "Escape") cancel();
  });

  deps.box.hidden = true;
  return {
    open,
    get isOpen(): boolean {
      return at !== null;
    },
  };
}

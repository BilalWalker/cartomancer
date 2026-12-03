// The Place part of the Details panel: rename, change the category, delete.
// Every change is one History step. A wrong name or category is said in plain
// words, the old text is put back and the Document is kept.

import { deletePlace, renamePlace, setPlaceCategory, setPlaceColor, setPlaceIcon } from "../model/places.js";
import type { PlaceErrorCode } from "../model/places.js";
import type { Document, ItemRef } from "../model/types.js";
import { placeError, status } from "../voice.js";
import type { BoxLike, ButtonLike, FieldLike, NoteLike, TextLike } from "./dom-like.js";

export interface PlaceDetailsDeps {
  /** The fields; shown only while a Place is selected. */
  form: BoxLike;
  nameField: FieldLike;
  categoryField: FieldLike;
  /** The icon of the marker: one of the kit's icon names, or "" for the plain marker. */
  iconField?: FieldLike;
  /** The colour of a marker with an icon. */
  colorField?: FieldLike;
  deleteButton: ButtonLike;
  /** The error under the fields; role alert on the page. */
  errorLine: NoteLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

/** What the colour field shows for a Place that has no colour of its own. */
export const DEFAULT_MARKER_COLOUR = "#3b78c4";

export interface PlaceDetails {
  /** Shows the fields of the selected Place, or hides them. */
  show(doc: Document, selection: ItemRef | null): void;
}

export function mountPlaceDetails(deps: PlaceDetailsDeps): PlaceDetails {
  let placeId: string | null = null;

  const clearError = (): void => {
    deps.errorLine.textContent = "";
    deps.errorLine.hidden = true;
    deps.nameField.setAttribute("aria-invalid", "false");
    deps.categoryField.setAttribute("aria-invalid", "false");
  };

  const fill = (doc: Document): void => {
    const place = doc.places.find((p) => p.id === placeId);
    if (place === undefined) return;
    deps.nameField.value = place.name;
    deps.categoryField.value = place.category;
    if (deps.iconField) deps.iconField.value = place.icon ?? "";
    if (deps.colorField) deps.colorField.value = place.color ?? DEFAULT_MARKER_COLOUR;
  };

  const show = (doc: Document, selection: ItemRef | null): void => {
    const place = selection?.type === "place" ? doc.places.find((p) => p.id === selection.id) : undefined;
    if (place === undefined) {
      placeId = null;
      deps.form.hidden = true;
      clearError();
      return;
    }
    // A change of Place forgets an error about the earlier one.
    if (place.id !== placeId) clearError();
    placeId = place.id;
    deps.form.hidden = false;
    fill(doc);
  };

  const refuse = (error: PlaceErrorCode, field: FieldLike): void => {
    deps.errorLine.textContent = placeError(error, "change");
    deps.errorLine.hidden = false;
    field.setAttribute("aria-invalid", "true");
    fill(deps.getDocument());
  };

  const apply = (field: FieldLike, other: FieldLike, change: (doc: Document, id: string, text: string) => ReturnType<typeof renamePlace>, done: string): void => {
    if (placeId === null) return;
    const before = deps.getDocument();
    const result = change(before, placeId, field.value);
    if ("error" in result) {
      refuse(result.error, field);
      return;
    }
    clearError();
    other.setAttribute("aria-invalid", "false");
    if (result.doc === before) {
      // Nothing changed, so there is no History step; show the text as it is kept.
      fill(before);
      return;
    }
    deps.commit(result.doc);
    deps.statusLine.textContent = done;
  };

  deps.nameField.addEventListener("change", () =>
    apply(deps.nameField, deps.categoryField, renamePlace, status.placeRenamed),
  );
  deps.categoryField.addEventListener("change", () =>
    apply(deps.categoryField, deps.nameField, setPlaceCategory, status.placeCategoryChanged),
  );
  // The look of the marker: each choice is one History step; nothing can be wrong in it.
  const look = (field: FieldLike | undefined, change: typeof setPlaceIcon, done: string): void => {
    field?.addEventListener("change", () => {
      if (placeId === null) return;
      const before = deps.getDocument();
      const result = change(before, placeId, field.value);
      if (result.doc === before) {
        fill(before);
        return;
      }
      deps.commit(result.doc);
      deps.statusLine.textContent = done;
    });
  };
  look(deps.iconField, setPlaceIcon, status.placeIconChanged);
  look(deps.colorField, setPlaceColor, status.placeColorChanged);

  deps.deleteButton.addEventListener("click", () => {
    if (placeId === null) return;
    const result = deletePlace(deps.getDocument(), placeId);
    if (result.doc === deps.getDocument()) return;
    deps.commit(result.doc);
    deps.statusLine.textContent = status.deleted;
  });

  deps.form.hidden = true;
  clearError();
  return { show };
}

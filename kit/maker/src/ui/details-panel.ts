// The Details panel. For a Road it holds the kind, the width (above 0), the
// one-way box and "Reverse direction"; every change is one History step. For
// any other selection it says in words what is selected.

import { reverseRoad, setRoad } from "../model/edit.js";
import type { RoadSettings } from "../model/edit.js";
import { isRoadKind, parseWidthText, roadFormValues } from "../model/road-details.js";
import type { Document, ItemRef } from "../model/types.js";
import { editError, selectionText, status } from "../voice.js";
import type { BoxLike, ButtonLike, CheckLike, FieldLike, NoteLike, TextLike } from "./dom-like.js";

export interface DetailsDeps {
  /** The sentence about the selection. */
  body: NoteLike;
  /** The Road fields; shown only while a Road is selected. */
  form: BoxLike;
  kindField: FieldLike;
  widthField: FieldLike;
  oneWayField: CheckLike;
  reverseButton: ButtonLike;
  /** The error under the fields; role alert on the page. */
  errorLine: NoteLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

export interface DetailsPanel {
  /** Shows what the selection is, with the fields of a Road. */
  show(doc: Document, selection: ItemRef | null): void;
}

export function mountDetailsPanel(deps: DetailsDeps): DetailsPanel {
  let roadId: string | null = null;

  const clearError = (): void => {
    deps.errorLine.textContent = "";
    deps.errorLine.hidden = true;
    deps.widthField.setAttribute("aria-invalid", "false");
  };

  const show = (doc: Document, selection: ItemRef | null): void => {
    deps.body.textContent = selection === null ? status.nothingSelected : selectionText(doc, selection);
    const values = roadFormValues(doc, selection);
    if (values === null) {
      roadId = null;
      deps.form.hidden = true;
      clearError();
      return;
    }
    // A change of Road forgets an error about the earlier one.
    if (values.id !== roadId) clearError();
    roadId = values.id;
    deps.form.hidden = false;
    deps.kindField.value = values.kind;
    deps.widthField.value = String(values.width);
    deps.oneWayField.checked = values.oneWay;
  };

  const change = (settings: RoadSettings): void => {
    if (roadId === null) return;
    const now = roadFormValues(deps.getDocument(), { type: "road", id: roadId });
    if (now === null) return;
    const same =
      (settings.kind === undefined || settings.kind === now.kind) &&
      (settings.width === undefined || settings.width === now.width) &&
      (settings.oneWay === undefined || settings.oneWay === now.oneWay);
    // Choosing what is already there is not a change, so it is not a History step.
    if (same) return;
    const result = setRoad(deps.getDocument(), roadId, settings);
    if ("error" in result) {
      deps.errorLine.textContent = editError(result.error);
      deps.errorLine.hidden = false;
      return;
    }
    deps.commit(result.doc);
    deps.statusLine.textContent = status.roadChanged;
  };

  deps.kindField.addEventListener("change", () => {
    const kind = deps.kindField.value;
    if (isRoadKind(kind)) change({ kind });
  });

  deps.widthField.addEventListener("change", () => {
    const width = parseWidthText(deps.widthField.value);
    if (width === null) {
      // Say what is wrong, put the old width back and keep the Document.
      deps.errorLine.textContent = editError("bad-number");
      deps.errorLine.hidden = false;
      deps.widthField.setAttribute("aria-invalid", "true");
      const values = roadFormValues(deps.getDocument(), roadId === null ? null : { type: "road", id: roadId });
      if (values !== null) deps.widthField.value = String(values.width);
      return;
    }
    clearError();
    change({ width });
  });

  deps.oneWayField.addEventListener("change", () => change({ oneWay: deps.oneWayField.checked }));

  deps.reverseButton.addEventListener("click", () => {
    if (roadId === null) return;
    deps.commit(reverseRoad(deps.getDocument(), roadId).doc);
    deps.statusLine.textContent = status.roadReversed;
  });

  deps.form.hidden = true;
  clearError();
  return { show };
}

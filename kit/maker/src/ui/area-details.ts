// The blocked area part of the Details panel: change the kind, delete. Every
// change is one History step. Choosing the kind the area already has is not
// a change, so it is not a History step.

import { deleteArea, isAreaKind, setAreaKind } from "../model/areas.js";
import type { Document, ItemRef } from "../model/types.js";
import { status } from "../voice.js";
import type { BoxLike, ButtonLike, FieldLike, TextLike } from "./dom-like.js";

export interface AreaDetailsDeps {
  /** The fields; shown only while a blocked area is selected. */
  form: BoxLike;
  kindField: FieldLike;
  deleteButton: ButtonLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

export interface AreaDetails {
  /** Shows the fields of the selected area, or hides them. */
  show(doc: Document, selection: ItemRef | null): void;
}

export function mountAreaDetails(deps: AreaDetailsDeps): AreaDetails {
  let areaId: string | null = null;

  const show = (doc: Document, selection: ItemRef | null): void => {
    const area = selection?.type === "area" ? doc.blockedAreas.find((a) => a.id === selection.id) : undefined;
    if (area === undefined) {
      areaId = null;
      deps.form.hidden = true;
      return;
    }
    areaId = area.id;
    deps.form.hidden = false;
    deps.kindField.value = area.kind;
  };

  deps.kindField.addEventListener("change", () => {
    if (areaId === null) return;
    const kind = deps.kindField.value;
    const before = deps.getDocument();
    if (!isAreaKind(kind)) return;
    const result = setAreaKind(before, areaId, kind);
    if ("error" in result || result.doc === before) return;
    deps.commit(result.doc);
    deps.statusLine.textContent = status.areaChanged;
  });

  deps.deleteButton.addEventListener("click", () => {
    if (areaId === null) return;
    const before = deps.getDocument();
    const result = deleteArea(before, areaId);
    if (result.doc === before) return;
    deps.commit(result.doc);
    deps.statusLine.textContent = status.deleted;
  });

  deps.form.hidden = true;
  return { show };
}

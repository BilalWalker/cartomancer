// The ground shape part of the Details panel: change the colour, put the
// shape on top of the others or under them, delete.
// Every change is one History step. The colour the shape already has is not
// a change, so it is not a History step.

import { deleteGround, orderGround, setGroundColour } from "../model/ground.js";
import type { Document, ItemRef } from "../model/types.js";
import { status } from "../voice.js";
import type { BoxLike, ButtonLike, FieldLike, TextLike } from "./dom-like.js";

export interface GroundDetailsDeps {
  /** The fields; shown only while a ground shape is selected. */
  form: BoxLike;
  colourField: FieldLike;
  deleteButton: ButtonLike;
  /** Puts the shape on top of the other ground shapes, and under them. */
  frontButton: ButtonLike;
  backButton: ButtonLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

export interface GroundDetails {
  /** Shows the fields of the selected ground shape, or hides them. */
  show(doc: Document, selection: ItemRef | null): void;
}

export function mountGroundDetails(deps: GroundDetailsDeps): GroundDetails {
  let groundId: string | null = null;

  const show = (doc: Document, selection: ItemRef | null): void => {
    const ground = selection?.type === "ground" ? (doc.groundAreas ?? []).find((g) => g.id === selection.id) : undefined;
    if (ground === undefined) {
      groundId = null;
      deps.form.hidden = true;
      return;
    }
    groundId = ground.id;
    deps.form.hidden = false;
    deps.colourField.value = ground.color;
  };

  deps.colourField.addEventListener("change", () => {
    if (groundId === null) return;
    const before = deps.getDocument();
    const result = setGroundColour(before, groundId, deps.colourField.value);
    if ("error" in result || result.doc === before) return;
    deps.commit(result.doc);
    deps.statusLine.textContent = status.groundChanged;
  });

  const order = (to: "front" | "back"): void => {
    if (groundId === null) return;
    const before = deps.getDocument();
    const result = orderGround(before, groundId, to);
    if (result.doc === before) {
      deps.statusLine.textContent = to === "front" ? status.groundAlreadyFront : status.groundAlreadyBack;
      return;
    }
    deps.commit(result.doc);
    deps.statusLine.textContent = to === "front" ? status.groundToFront : status.groundToBack;
  };
  deps.frontButton.addEventListener("click", () => order("front"));
  deps.backButton.addEventListener("click", () => order("back"));

  deps.deleteButton.addEventListener("click", () => {
    if (groundId === null) return;
    const before = deps.getDocument();
    const result = deleteGround(before, groundId);
    if (result.doc === before) return;
    deps.commit(result.doc);
    deps.statusLine.textContent = status.deleted;
  });

  deps.form.hidden = true;
  return { show };
}

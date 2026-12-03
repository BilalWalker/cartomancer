// The name and the speed of the selected road's street, in the Road part of
// the Details panel. Both go to the whole street. Every change is one
// History step; a name that is too long is said in plain words and the old
// name is put back.

import { isStreetSpeedName, setStreetName, setStreetSpeed, streetNameOf, streetSpeedOf } from "../model/street-fields.js";
import type { Document, ItemRef } from "../model/types.js";
import { status, streetErrors } from "../voice.js";
import type { FieldLike, TextLike } from "./dom-like.js";

export interface StreetFieldsDeps {
  nameField: FieldLike;
  speedField: FieldLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

export interface StreetFields {
  /** Shows the name and the speed of the selected road. */
  show(doc: Document, selection: ItemRef | null): void;
}

export function mountStreetFields(deps: StreetFieldsDeps): StreetFields {
  let roadId: string | null = null;

  const show = (doc: Document, selection: ItemRef | null): void => {
    const road = selection?.type === "road" ? doc.roads.find((r) => r.id === selection.id) : undefined;
    roadId = road?.id ?? null;
    if (road === undefined) return;
    deps.nameField.value = streetNameOf(doc, road.id);
    deps.speedField.value = streetSpeedOf(doc, road.id);
  };

  deps.nameField.addEventListener("change", () => {
    if (roadId === null) return;
    const before = deps.getDocument();
    const result = setStreetName(before, roadId, deps.nameField.value);
    if ("error" in result) {
      deps.statusLine.textContent = streetErrors[result.error];
      deps.nameField.value = streetNameOf(before, roadId);
      return;
    }
    if (result.doc === before) {
      deps.nameField.value = streetNameOf(before, roadId);
      return;
    }
    deps.commit(result.doc);
    deps.statusLine.textContent = streetNameOf(result.doc, roadId) === "" ? status.streetNameRemoved : status.streetNamed;
  });

  deps.speedField.addEventListener("change", () => {
    if (roadId === null) return;
    const speed = deps.speedField.value;
    if (!isStreetSpeedName(speed)) return;
    const before = deps.getDocument();
    const result = setStreetSpeed(before, roadId, speed);
    if (result.doc === before) return;
    deps.commit(result.doc);
    deps.statusLine.textContent = status.streetSpeedChanged;
  });

  return { show };
}

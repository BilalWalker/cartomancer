// The centre line part of the Road fields in the Details panel: a box that
// turns the line on and off, and its colour. The line goes to the whole
// street the selected road is part of. Every change is one History step.

import { CENTRE_LINE_COLOUR, centreLineOf, setCentreLine } from "../model/centre-line.js";
import type { Document, ItemRef } from "../model/types.js";
import { status } from "../voice.js";
import type { CheckLike, FieldLike, TextLike } from "./dom-like.js";

export interface LineDetailsDeps {
  /** Ticked while the selected road has a centre line. */
  lineField: CheckLike;
  /** The colour of the line; the colour a new line gets while there is none. */
  colourField: FieldLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

export interface LineDetails {
  /** Shows the centre line of the selected road. */
  show(doc: Document, selection: ItemRef | null): void;
}

export function mountLineDetails(deps: LineDetailsDeps): LineDetails {
  let roadId: string | null = null;

  const show = (doc: Document, selection: ItemRef | null): void => {
    const road = selection?.type === "road" ? doc.roads.find((r) => r.id === selection.id) : undefined;
    if (road === undefined) {
      roadId = null;
      return;
    }
    const line = centreLineOf(doc, road.id);
    // Another road without a line starts from the plain colour again; the
    // same road keeps the colour just chosen for a line not yet turned on.
    if (line !== null) deps.colourField.value = line;
    else if (road.id !== roadId) deps.colourField.value = CENTRE_LINE_COLOUR;
    roadId = road.id;
    deps.lineField.checked = line !== null;
  };

  const apply = (colour: string | null, done: string): void => {
    if (roadId === null) return;
    const before = deps.getDocument();
    const result = setCentreLine(before, roadId, colour);
    if ("error" in result || result.doc === before) return;
    deps.commit(result.doc);
    deps.statusLine.textContent = done;
  };

  deps.lineField.addEventListener("change", () => {
    if (deps.lineField.checked) apply(deps.colourField.value, status.centreLineOn);
    else apply(null, status.centreLineOff);
  });

  deps.colourField.addEventListener("change", () => {
    // Without a line the colour only waits for the box to be ticked.
    if (deps.lineField.checked) apply(deps.colourField.value, status.centreLineColour);
  });

  return { show };
}

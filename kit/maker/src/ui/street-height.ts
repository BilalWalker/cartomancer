// The bridge field of the Road part of the Details panel: one height for
// every point between the two ends of the selected road's street. The ends
// stay, so the road slopes up from them. A change is one History step.

import { innerPointsOf, nodeHeightOf, setStreetHeight } from "../model/node-height.js";
import type { Document, ItemRef } from "../model/types.js";
import { nodeErrors, status, streetRaised } from "../voice.js";
import type { FieldLike, TextLike } from "./dom-like.js";

export interface StreetHeightDeps {
  heightField: FieldLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

export interface StreetHeight {
  /** Shows the height of the selected road's street. */
  show(doc: Document, selection: ItemRef | null): void;
}

/** The height the field shows: the highest point between the ends of the street, 0 on the ground. */
export function streetHeightOf(doc: Document, roadId: string): number {
  return Math.max(0, ...innerPointsOf(doc, roadId).map((id) => nodeHeightOf(doc, id)));
}

export function mountStreetHeight(deps: StreetHeightDeps): StreetHeight {
  let roadId: string | null = null;

  const show = (doc: Document, selection: ItemRef | null): void => {
    const road = selection?.type === "road" ? doc.roads.find((r) => r.id === selection.id) : undefined;
    roadId = road?.id ?? null;
    if (road !== undefined) deps.heightField.value = String(streetHeightOf(doc, road.id));
  };

  deps.heightField.addEventListener("change", () => {
    if (roadId === null) return;
    const before = deps.getDocument();
    const text = deps.heightField.value.trim();
    const result = setStreetHeight(before, roadId, text === "" ? NaN : Number(text));
    if ("error" in result) {
      deps.statusLine.textContent = result.error === "bad-height" ? nodeErrors["bad-height"] : status.streetNoInnerPoints;
      deps.heightField.value = String(streetHeightOf(before, roadId));
      return;
    }
    if (result.doc === before) {
      deps.heightField.value = String(streetHeightOf(before, roadId));
      return;
    }
    deps.commit(result.doc);
    deps.statusLine.textContent = streetRaised(result.points);
  });

  return { show };
}

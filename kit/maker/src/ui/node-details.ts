// The point part of the Details panel: the height of the road at a point.
// A change is one History step. A wrong number is said in plain words, the
// old value is put back and the Document is kept.

import { nodeHeightOf, setNodeHeight } from "../model/node-height.js";
import type { Document, ItemRef } from "../model/types.js";
import { nodeErrors, status } from "../voice.js";
import type { BoxLike, FieldLike, NoteLike, TextLike } from "./dom-like.js";

export interface NodeDetailsDeps {
  /** The field; shown only while a point is selected. */
  form: BoxLike;
  heightField: FieldLike;
  /** The error under the field; role alert on the page. */
  errorLine: NoteLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

export interface NodeDetails {
  /** Shows the height of the selected point, or hides the field. */
  show(doc: Document, selection: ItemRef | null): void;
}

export function mountNodeDetails(deps: NodeDetailsDeps): NodeDetails {
  let nodeId: string | null = null;

  const clearError = (): void => {
    deps.errorLine.textContent = "";
    deps.errorLine.hidden = true;
    deps.heightField.setAttribute("aria-invalid", "false");
  };

  const show = (doc: Document, selection: ItemRef | null): void => {
    const node = selection?.type === "node" ? doc.nodes.find((n) => n.id === selection.id) : undefined;
    if (node === undefined) {
      nodeId = null;
      deps.form.hidden = true;
      clearError();
      return;
    }
    // A change of point forgets an error about the earlier one.
    if (node.id !== nodeId) clearError();
    nodeId = node.id;
    deps.form.hidden = false;
    deps.heightField.value = String(nodeHeightOf(doc, node.id));
  };

  deps.heightField.addEventListener("change", () => {
    if (nodeId === null) return;
    const before = deps.getDocument();
    const text = deps.heightField.value.trim();
    const result = setNodeHeight(before, nodeId, text === "" ? NaN : Number(text));
    if ("error" in result) {
      deps.errorLine.textContent = nodeErrors[result.error];
      deps.errorLine.hidden = false;
      deps.heightField.setAttribute("aria-invalid", "true");
      deps.heightField.value = String(nodeHeightOf(before, nodeId));
      return;
    }
    clearError();
    if (result.doc === before) {
      deps.heightField.value = String(nodeHeightOf(before, nodeId));
      return;
    }
    deps.commit(result.doc);
    deps.statusLine.textContent = nodeHeightOf(result.doc, nodeId) > 0 ? status.pointRaised : status.pointOnGround;
  });

  deps.form.hidden = true;
  clearError();
  return { show };
}

// The block part of the Details panel: kind, width, depth, height of the
// block, rotation, colour, delete. Every change is one History step. A wrong number
// is said in plain words, the old value is put back and the Document is kept.
// A Prop that is not a block shows no fields: it is kept as the file has it.

import {
  BLOCK_PLAIN_COLOUR,
  deleteBlock,
  isBlockKind,
  isBlockProp,
  setBlockColour,
  setBlockDepth,
  setBlockHeight,
  setBlockKind,
  setBlockRotation,
  setBlockWidth,
} from "../model/props.js";
import type { PropResult } from "../model/props.js";
import type { Document, ItemRef, PropData } from "../model/types.js";
import { propErrors, status } from "../voice.js";
import type { BoxLike, ButtonLike, FieldLike, NoteLike, TextLike } from "./dom-like.js";

export interface BlockDetailsDeps {
  /** The fields; shown only while a block is selected. */
  form: BoxLike;
  kindField: FieldLike;
  widthField: FieldLike;
  depthField: FieldLike;
  heightField: FieldLike;
  rotationField: FieldLike;
  /** The block's own colour; a block without one shows the plain colour. */
  colourField: FieldLike;
  /** Takes the block's own colour away. */
  plainColourButton: ButtonLike;
  deleteButton: ButtonLike;
  /** The error under the fields; role alert on the page. */
  errorLine: NoteLike;
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
}

export interface BlockDetails {
  /** Shows the fields of the selected block, or hides them. */
  show(doc: Document, selection: ItemRef | null): void;
}

/** The number a field holds; an empty or unreadable text gives NaN, which every command refuses. */
function readNumber(text: string): number {
  return text.trim() === "" ? NaN : Number(text);
}

export function mountBlockDetails(deps: BlockDetailsDeps): BlockDetails {
  let blockId: string | null = null;
  const numberFields = [deps.widthField, deps.depthField, deps.heightField, deps.rotationField];

  const clearError = (): void => {
    deps.errorLine.textContent = "";
    deps.errorLine.hidden = true;
    for (const f of numberFields) f.setAttribute("aria-invalid", "false");
  };

  const fillFrom = (prop: PropData): void => {
    deps.kindField.value = prop.kind;
    deps.widthField.value = String(prop.width);
    deps.depthField.value = String(prop.height);
    deps.heightField.value = String(prop.blockHeight ?? 0);
    deps.rotationField.value = String(prop.rotationDegrees);
    deps.colourField.value = prop.color ?? BLOCK_PLAIN_COLOUR;
  };

  const current = (doc: Document): PropData | undefined => {
    const prop = doc.props.find((p) => p.id === blockId);
    return prop !== undefined && isBlockProp(prop) ? prop : undefined;
  };

  const show = (doc: Document, selection: ItemRef | null): void => {
    const prop = selection?.type === "prop" ? doc.props.find((p) => p.id === selection.id) : undefined;
    if (prop === undefined || !isBlockProp(prop)) {
      blockId = null;
      deps.form.hidden = true;
      clearError();
      return;
    }
    // A change of block forgets an error about the earlier one.
    if (prop.id !== blockId) clearError();
    blockId = prop.id;
    deps.form.hidden = false;
    fillFrom(prop);
  };

  const apply = (field: FieldLike, change: (doc: Document, id: string, value: number) => PropResult): void => {
    if (blockId === null) return;
    const before = deps.getDocument();
    const result = change(before, blockId, readNumber(field.value));
    if ("error" in result) {
      deps.errorLine.textContent = propErrors[result.error as keyof typeof propErrors] ?? "";
      deps.errorLine.hidden = false;
      field.setAttribute("aria-invalid", "true");
      const prop = current(before);
      if (prop) fillFrom(prop);
      return;
    }
    clearError();
    if (result.doc === before) {
      const prop = current(before);
      if (prop) fillFrom(prop);
      return;
    }
    deps.commit(result.doc);
    deps.statusLine.textContent = status.blockChanged;
  };

  deps.widthField.addEventListener("change", () => apply(deps.widthField, setBlockWidth));
  deps.depthField.addEventListener("change", () => apply(deps.depthField, setBlockDepth));
  deps.heightField.addEventListener("change", () => apply(deps.heightField, setBlockHeight));
  deps.rotationField.addEventListener("change", () => apply(deps.rotationField, setBlockRotation));

  deps.kindField.addEventListener("change", () => {
    if (blockId === null) return;
    const kind = deps.kindField.value;
    const before = deps.getDocument();
    if (!isBlockKind(kind)) return;
    const result = setBlockKind(before, blockId, kind);
    if ("error" in result || result.doc === before) return;
    clearError();
    deps.commit(result.doc);
    deps.statusLine.textContent = status.blockChanged;
  });

  const colour = (to: string | null): void => {
    if (blockId === null) return;
    const before = deps.getDocument();
    const result = setBlockColour(before, blockId, to);
    if ("error" in result) return;
    if (result.doc === before) {
      if (to === null) deps.statusLine.textContent = status.blockColourAlreadyPlain;
      return;
    }
    clearError();
    deps.commit(result.doc);
    deps.statusLine.textContent = to === null ? status.blockColourPlain : status.blockColourChanged;
  };
  deps.colourField.addEventListener("change", () => colour(deps.colourField.value));
  deps.plainColourButton.addEventListener("click", () => colour(null));

  deps.deleteButton.addEventListener("click", () => {
    if (blockId === null) return;
    const before = deps.getDocument();
    const result = deleteBlock(before, blockId);
    if (result.doc === before) return;
    deps.commit(result.doc);
    deps.statusLine.textContent = status.deleted;
  });

  deps.form.hidden = true;
  clearError();
  return { show };
}

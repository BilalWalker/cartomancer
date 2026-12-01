// Remembers which Document was last saved, opened or started new, so the
// page can tell whether there are changes. Documents are never mutated, so
// "the same reference" means "no change". Pure code.

import type { Document } from "./types.js";

export class SavedMark {
  constructor(private baseline: Document) {}

  /** Call after a save, an open or a new map. */
  mark(doc: Document): void {
    this.baseline = doc;
  }

  /** True when `doc` is not the Document last marked. */
  isDirty(doc: Document): boolean {
    return doc !== this.baseline;
  }
}

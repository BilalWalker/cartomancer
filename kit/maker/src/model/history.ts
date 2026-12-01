// Undo and redo. Holds references to immutable values (Documents share
// structure), so many steps cost little. Pure code: no clock, no DOM.

/** Most undo steps kept. The requirement is at least 200. */
export const HISTORY_LIMIT = 300;

export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private current: T;

  constructor(initial: T) {
    this.current = initial;
  }

  /** The value now shown. */
  get present(): T {
    return this.current;
  }

  get undoDepth(): number {
    return this.past.length;
  }

  get redoDepth(): number {
    return this.future.length;
  }

  /**
   * Makes `next` the present. The old present becomes an undo step, redo
   * steps are dropped, and the oldest step beyond the limit is forgotten.
   * The same reference as the present is ignored. Returns whether a step was made.
   */
  push(next: T): boolean {
    if (Object.is(next, this.current)) return false;
    this.past.push(this.current);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.current = next;
    this.future = [];
    return true;
  }

  /** Goes one step back. Returns the new present, or undefined when there is nothing to undo. */
  undo(): T | undefined {
    const previous = this.past.pop();
    if (previous === undefined) return undefined;
    this.future.push(this.current);
    this.current = previous;
    return previous;
  }

  /** Goes one step forward. Returns the new present, or undefined when there is nothing to redo. */
  redo(): T | undefined {
    const next = this.future.pop();
    if (next === undefined) return undefined;
    this.past.push(this.current);
    this.current = next;
    return next;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }
}

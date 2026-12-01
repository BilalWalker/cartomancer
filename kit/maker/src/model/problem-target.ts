// Where a Problem in the list points to. Pure code.

import { itemExists } from "./tool-machine.js";
import type { Document, ItemRef, Problem, Pt } from "./types.js";

export interface ProblemTarget {
  ref: ItemRef;
  /** A place in the world to bring into view. */
  at: Pt;
}

/**
 * The item a Problem names and where it is. Null when the Problem names no
 * item (a kit error, a map with no road) or the item has gone since the
 * Check ran.
 */
export function problemTarget(doc: Document, problem: Problem): ProblemTarget | null {
  const ref = problem.item;
  if (ref === undefined || !itemExists(doc, ref)) return null;
  return { ref, at: problem.at };
}

/** True when the list holds a crossing that "Join crossings" can fix. */
export function hasCrossing(problems: readonly Problem[]): boolean {
  return problems.some((p) => p.code === "crossing");
}

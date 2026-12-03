// The Problems panel. The list comes from the Check, run 250 ms after the last
// change through the Debouncer and the page's scheduler. A click on a row
// selects the item and brings it into view; "Join crossings" is one History
// step; with nothing wrong the panel says so.

import { runCheck } from "../model/check.js";
import type { CheckEngine } from "../model/check.js";
import { checkWaitMs, Debouncer } from "../model/debounce.js";
import type { Scheduler } from "../model/debounce.js";
import { joinCrossings } from "../model/junction.js";
import { hasCrossing, problemTarget } from "../model/problem-target.js";
import type { Document, ItemRef, Problem, Pt } from "../model/types.js";
import {
  problem as problemSentence,
  checking,
  problemCount,
  problemDetail,
  problemKindLabels,
  problemRowText,
  status,
} from "../voice.js";
import type { ButtonLike, TextLike } from "./dom-like.js";

/** One line of the list, ready to show. */
export interface ProblemRow {
  /** The number on the canvas mark. */
  number: number;
  kind: string;
  text: string;
  /** The kit's own sentence, shown as a tooltip; empty when there is none. */
  detail: string;
  /** The line as one text. */
  line: string;
}

/** The list element: it can swap all its rows at once, and take more rows after them. */
export interface ListLike {
  replaceChildren(...rows: unknown[]): void;
  append?(...rows: unknown[]): void;
}

/** Most rows handed to the list in one call. */
export const ROWS_PER_CALL = 2000;

/**
 * Puts `rows` in the list in place of what it shows. A call takes each row
 * as one argument, and a map opened from a file can have tens of thousands
 * of Problems: more arguments than a call may take ("Maximum call stack
 * size exceeded"). So the rows go in a few thousand at a time.
 */
export function showRows(list: ListLike, rows: readonly unknown[]): void {
  if (rows.length <= ROWS_PER_CALL || list.append === undefined) {
    list.replaceChildren(...rows);
    return;
  }
  list.replaceChildren(...rows.slice(0, ROWS_PER_CALL));
  for (let from = ROWS_PER_CALL; from < rows.length; from += ROWS_PER_CALL) {
    list.append(...rows.slice(from, from + ROWS_PER_CALL));
  }
}

export interface ProblemsDeps {
  scheduler: Scheduler;
  makeEngine: () => CheckEngine;
  /** The count, or the "no problems" line. */
  body: TextLike;
  /** The `role="status"` line "Checking...", hidden when not checking. */
  checkingLine: TextLike & { hidden: boolean };
  list: ListLike;
  /** Makes one row; `pick` is what a click on it does. */
  createRow: (row: ProblemRow, pick: () => void) => unknown;
  joinButton: ButtonLike & { hidden: boolean };
  statusLine: TextLike;
  /** The Document now shown. */
  getDocument: () => Document;
  select: (ref: ItemRef) => void;
  bringIntoView: (at: Pt) => void;
  /** Makes `doc` the present Document as one History step. */
  commit: (doc: Document) => void;
  /** Called with each new list, for the marks on the canvas. */
  onProblems: (problems: readonly Problem[]) => void;
}

export interface ProblemsPanel {
  /** The Document changed: run the Check after 250 ms with no further change. */
  documentChanged(doc: Document): void;
  /** Runs the Check now (the first time the page opens). */
  runNow(doc: Document): void;
  readonly problems: readonly Problem[];
}

export function rowsOf(problems: readonly Problem[]): ProblemRow[] {
  return problems.map((p, index) => {
    const kind = problemKindLabels[p.code];
    const text = problemSentence(p);
    return { number: index + 1, kind, text, detail: problemDetail(p), line: problemRowText(index + 1, kind, text) };
  });
}

export function mountProblemsPanel(deps: ProblemsDeps): ProblemsPanel {
  let problems: readonly Problem[] = [];

  const pick = (p: Problem): void => {
    const target = problemTarget(deps.getDocument(), p);
    if (target === null) {
      // Nothing to select: the sentence itself says what to do.
      deps.statusLine.textContent = problemSentence(p);
      return;
    }
    deps.select(target.ref);
    deps.bringIntoView(target.at);
  };

  const render = (list: readonly Problem[]): void => {
    problems = list;
    deps.body.textContent = problemCount(list.length);
    showRows(
      deps.list,
      rowsOf(list).map((row, index) => deps.createRow(row, () => pick(list[index]!))),
    );
    deps.joinButton.hidden = !hasCrossing(list);
    deps.onProblems(list);
  };

  const check = (doc: Document): void => render(runCheck(doc, deps.makeEngine));

  // After the pause: say "Checking...", give the page one frame to show it,
  // then run the Check and show the Problems.
  let cancelYield: (() => void) | undefined;
  const stopChecking = (): void => {
    cancelYield?.();
    cancelYield = undefined;
    deps.checkingLine.hidden = true;
  };
  const checkAfterPause = (doc: Document): void => {
    stopChecking();
    deps.checkingLine.textContent = checking;
    deps.checkingLine.hidden = false;
    cancelYield = deps.scheduler.after(0, () => {
      cancelYield = undefined;
      try {
        check(doc);
      } finally {
        deps.checkingLine.hidden = true;
      }
    });
  };
  const debouncer = new Debouncer<Document>(deps.scheduler, checkAfterPause, checkWaitMs);

  deps.joinButton.addEventListener("click", () => {
    const doc = deps.getDocument();
    const joined = joinCrossings(doc);
    if (joined === doc) {
      deps.statusLine.textContent = status.nothingToJoin;
      return;
    }
    deps.commit(joined);
    deps.statusLine.textContent = status.crossingsJoined;
  });

  deps.joinButton.hidden = true;
  return {
    documentChanged: (doc) => {
      stopChecking();
      debouncer.schedule(doc);
    },
    runNow: (doc) => {
      debouncer.cancel();
      stopChecking();
      check(doc);
    },
    get problems(): readonly Problem[] {
      return problems;
    },
  };
}

/** The DOM part: one list item holding one button, built with the page's `document`. */
export interface RowFactoryDocument {
  createElement(tag: string): RowElement;
}

export interface RowElement {
  textContent: string | null;
  type?: string;
  title?: string;
  append(child: RowElement): void;
  addEventListener(type: string, listener: () => void): void;
}

export function domRowFactory(doc: RowFactoryDocument): ProblemsDeps["createRow"] {
  return (row, pick) => {
    const item = doc.createElement("li");
    const button = doc.createElement("button");
    button.type = "button";
    button.textContent = row.line;
    if (row.detail !== "") button.title = row.detail;
    button.addEventListener("click", pick);
    item.append(button);
    return item;
  };
}

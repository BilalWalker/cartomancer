import { Engine } from "@kit/index.js";
import { describe, expect, it } from "vitest";

import { checkWaitMs } from "../src/model/debounce.js";
import type { Scheduler } from "../src/model/debounce.js";
import { generateDocument } from "../src/model/generate.js";
import { blankDocument } from "../src/model/blank.js";
import { DEFAULT_SIZE } from "../src/model/serialize.js";
import { mountProblemsPanel } from "../src/ui/problems-panel.js";
import { checking, noProblems } from "../src/voice.js";

class FakeScheduler implements Scheduler {
  readonly waits: number[] = [];
  private tasks: Array<{ fn: () => void; live: boolean }> = [];
  after(ms: number, fn: () => void): () => void {
    this.waits.push(ms);
    const task = { fn, live: true };
    this.tasks.push(task);
    return () => {
      task.live = false;
    };
  }
  /** Runs the tasks that are waiting now (not those they add). */
  step(): void {
    const due = this.tasks;
    this.tasks = [];
    for (const task of due) if (task.live) task.fn();
  }
}

function setup() {
  const scheduler = new FakeScheduler();
  const body = { textContent: "" as string | null };
  const checkingLine = { textContent: "" as string | null, hidden: true };
  const seen: Array<string | null> = [];
  const panel = mountProblemsPanel({
    scheduler,
    makeEngine: () => new Engine(),
    body,
    checkingLine,
    list: { replaceChildren: () => undefined },
    createRow: () => ({}),
    joinButton: {
      hidden: true,
      disabled: false,
      setAttribute: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
    statusLine: { textContent: "" },
    getDocument: () => blankDocument(DEFAULT_SIZE),
    select: () => undefined,
    bringIntoView: () => undefined,
    commit: () => undefined,
    onProblems: () => void seen.push(body.textContent),
  });
  return { scheduler, body, checkingLine, panel };
}

describe("Check pause", () => {
  it("waits 250 ms under 1,000 roads and 600 ms from 1,000", () => {
    expect(checkWaitMs(generateDocument(999, 1))).toBe(250);
    expect(checkWaitMs(generateDocument(1000, 1))).toBe(600);
    const t = setup();
    t.panel.documentChanged(blankDocument(DEFAULT_SIZE));
    t.panel.documentChanged(generateDocument(1000, 1));
    expect(t.scheduler.waits).toEqual([250, 600]);
  });

  it("restarts the quiet period on a change", () => {
    const t = setup();
    t.panel.documentChanged(blankDocument(DEFAULT_SIZE));
    t.panel.documentChanged(blankDocument(DEFAULT_SIZE));
    // Only the last wait is alive: one Check starts, not two.
    t.scheduler.step();
    expect(t.scheduler.waits).toEqual([250, 250, 0]);
    t.scheduler.step();
    expect(t.body.textContent).toBe(noProblems);
  });

  it("shows Checking, yields one frame, then shows the Problems", () => {
    const t = setup();
    t.panel.documentChanged(blankDocument(DEFAULT_SIZE));
    t.scheduler.step();
    expect(t.checkingLine.textContent).toBe(checking);
    expect(t.checkingLine.hidden).toBe(false);
    expect(t.body.textContent).toBe("");
    expect(t.scheduler.waits).toEqual([250, 0]);
    t.scheduler.step();
    expect(t.checkingLine.hidden).toBe(true);
    expect(t.body.textContent).toBe(noProblems);
  });

  it("drops a Check that is waiting for its frame when the map changes again", () => {
    const t = setup();
    t.panel.documentChanged(blankDocument(DEFAULT_SIZE));
    t.scheduler.step();
    t.panel.documentChanged(blankDocument(DEFAULT_SIZE));
    expect(t.checkingLine.hidden).toBe(true);
    t.scheduler.step();
    expect(t.body.textContent).toBe("");
  });
});

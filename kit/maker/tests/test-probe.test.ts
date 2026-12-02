import { describe, expect, it } from "vitest";
import { blankDocument } from "../src/model/blank";
import { History } from "../src/model/history";
import type { Document, ItemRef, Problem } from "../src/model/types";
import { installProbe, wantsProbe } from "../src/test-probe";
import type { AutosaveStatus } from "../src/ui/autosave-panel";
import type { TryProbeData } from "../src/ui/try-panel";
import type { ProbeSources, ProbeTarget } from "../src/test-probe";

const tryData: TryProbeData = {
  start: { placeId: "p1" },
  destination: { placeId: "p2" },
  routeLength: 180,
  rerouteCount: 0,
  mapVersion: 1,
  noWay: null,
  view: "flat",
  viewShown: true,
};

const autosaveData: AutosaveStatus = { available: true, savedAtMs: 5, pending: false, refused: false, opened: "none" };

function stubSources(): { sources: ProbeSources; history: History<Document>; problems: Problem[]; sel: { ref: ItemRef | null } } {
  const history = new History(blankDocument({ width: 200, height: 100 }));
  const problems: Problem[] = [];
  const sel: { ref: ItemRef | null } = { ref: null };
  const sources: ProbeSources = {
    getDocument: () => history.present,
    getSelection: () => sel.ref,
    getTool: () => "road",
    getProblems: () => problems,
    getHistory: () => ({ undoDepth: history.undoDepth, redoDepth: history.redoDepth }),
    getAutosave: () => autosaveData,
    getTry: () => tryData,
  };
  return { sources, history, problems, sel };
}

describe("test probe", () => {
  it("asks for the probe only with the query test", () => {
    expect(wantsProbe("?test")).toBe(true);
    expect(wantsProbe("?a=1&test=1")).toBe(true);
    expect(wantsProbe("")).toBe(false);
    expect(wantsProbe("?testing")).toBe(false);
  });

  it("is not installed without the query", () => {
    const page: ProbeTarget = {};
    expect(installProbe(page, "", stubSources().sources)).toBe(false);
    expect(page.__mapMaker).toBeUndefined();
  });

  it("fills every field on a stub page", () => {
    const { sources, history, problems, sel } = stubSources();
    const page: ProbeTarget = {};
    expect(installProbe(page, "?test", sources)).toBe(true);
    const probe = page.__mapMaker!;

    expect(probe.getDocumentCounts()).toEqual({
      nodes: 0,
      roads: 0,
      places: 0,
      blockedAreas: 0,
      props: 0,
      hasBackgroundPicture: false,
    });
    expect(probe.getTool()).toBe("road");
    expect(probe.getSelection()).toBeNull();
    expect(probe.getProblems()).toEqual([]);
    expect(probe.getHistoryDepth()).toEqual({ undo: 0, redo: 0 });

    history.push({ ...history.present, nodes: [{ id: "n1", x: 1, y: 2 }] });
    sel.ref = { type: "node", id: "n1" };
    problems.push({ code: "loose-node", at: { x: 1, y: 2 }, params: {} });
    expect(probe.getDocumentCounts().nodes).toBe(1);
    expect(probe.getSelection()).toEqual({ type: "node", id: "n1" });
    expect(probe.getProblems()).toHaveLength(1);
    expect(probe.getHistoryDepth()).toEqual({ undo: 1, redo: 0 });

    expect(probe.getAutosaveStatus()).toEqual(autosaveData);
    expect(probe.getTry()).toEqual(tryData);
    expect("getCamera" in probe).toBe(false);
  });
});

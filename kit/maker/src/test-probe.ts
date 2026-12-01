// The test probe: `window.__mapMaker`, installed only when the page address
// has the query `test`. It reads the maker's own state and nothing else; it
// has no camera field. Autosave (Stage 4) does not exist yet, so its field
// says so in plain words. See docs/template-notes.md.

import type { Document, ItemRef, Problem } from "./model/types.js";
import type { TryProbeData } from "./ui/try-panel.js";
import { probeAutosaveNotAvailable } from "./voice.js";

export interface DocumentCounts {
  nodes: number;
  roads: number;
  places: number;
  blockedAreas: number;
  props: number;
  hasBackgroundPicture: boolean;
}

export interface NotAvailable {
  available: false;
  note: string;
}

export interface ProbeSources {
  getDocument(): Document;
  getSelection(): ItemRef | null;
  getTool(): string;
  getProblems(): readonly Problem[];
  getHistory(): { undoDepth: number; redoDepth: number };
  getTry(): TryProbeData;
}

export interface MapMakerProbe {
  getDocumentCounts(): DocumentCounts;
  getSelection(): ItemRef | null;
  getTool(): string;
  getProblems(): readonly Problem[];
  getHistoryDepth(): { undo: number; redo: number };
  getAutosaveStatus(): NotAvailable;
  getTry(): TryProbeData;
}

export interface ProbeTarget {
  __mapMaker?: MapMakerProbe;
}

/** True when the address query has `test` (`?test`, `?test=1`, `?a=1&test`). */
export function wantsProbe(search: string): boolean {
  const query = search.startsWith("?") ? search.slice(1) : search;
  return query.split("&").some((part) => part === "test" || part.startsWith("test="));
}

export function createProbe(sources: ProbeSources): MapMakerProbe {
  return {
    getDocumentCounts: () => {
      const doc = sources.getDocument();
      return {
        nodes: doc.nodes.length,
        roads: doc.roads.length,
        places: doc.places.length,
        blockedAreas: doc.blockedAreas.length,
        props: doc.props.length,
        hasBackgroundPicture: doc.backgroundPicture !== undefined,
      };
    },
    getSelection: () => sources.getSelection(),
    getTool: () => sources.getTool(),
    getProblems: () => sources.getProblems(),
    getHistoryDepth: () => {
      const h = sources.getHistory();
      return { undo: h.undoDepth, redo: h.redoDepth };
    },
    getAutosaveStatus: () => ({ available: false, note: probeAutosaveNotAvailable }),
    getTry: () => sources.getTry(),
  };
}

/** Puts the probe on `target` when `search` asks for it. Returns whether it did. */
export function installProbe(target: ProbeTarget, search: string, sources: ProbeSources): boolean {
  if (!wantsProbe(search)) return false;
  target.__mapMaker = createProbe(sources);
  return true;
}

// An empty Document of a given Work_Area_Size.

import type { Document, WorkAreaSize } from "./types.js";

export function blankDocument(size: WorkAreaSize): Document {
  return {
    size: { width: size.width, height: size.height },
    nodes: [],
    roads: [],
    places: [],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
    counters: { node: 1, road: 1, place: 1, area: 1, prop: 1, building: 1 },
  };
}

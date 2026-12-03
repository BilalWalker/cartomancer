// Document model of the Map_Maker. Pure data, never mutated: a command
// copies the arrays it changes and shares the rest.

import type {
  BackgroundPictureData,
  BlockedAreaData,
  GroundAreaData,
  NodeData,
  PlaceData,
  PropData,
  RoadData,
  StyleData,
} from "@kit/index.js";

export type {
  BackgroundPictureData,
  BlockedAreaData,
  GroundAreaData,
  NodeData,
  PlaceData,
  PropData,
  RoadData,
  StyleData,
};

export interface Pt {
  x: number;
  y: number;
}

export interface WorkAreaSize {
  width: number;
  height: number;
}

/** Next number to try for each kind of id. */
export interface Counters {
  node: number;
  road: number;
  place: number;
  area: number;
  prop: number;
  building: number;
}

export interface Document {
  size: WorkAreaSize;
  nodes: NodeData[];
  roads: RoadData[];
  places: PlaceData[];
  blockedAreas: BlockedAreaData[];
  props: PropData[];
  /** Shapes of the ground (land, sand, parks) of a map that has them; kept and shown as they are. */
  groundAreas?: GroundAreaData[];
  backgroundPicture?: BackgroundPictureData;
  style: StyleData;
  counters: Counters;
}

/** The lists of a Document that hold items with ids. */
export type ListKind = "node" | "road" | "place" | "area" | "prop";

export interface ItemRef {
  /** A list of the Document, or "ground" for a ground shape (which has no counter and is never a Problem's item). */
  type: ListKind | "ground";
  id: string;
  /** Vertex index, for area vertices only. */
  vertex?: number;
}

export type SnapKind = "node" | "road" | "grid" | "free";

export interface SnapResult {
  kind: SnapKind;
  point: Pt;
  nodeId?: string;
  roadId?: string;
}

export interface SnapOptions {
  /** Snap radius in world units (the view converts 12 px). */
  radiusWorld: number;
  /** Grid step in world units, or null when the Grid is off. */
  gridStep: number | null;
  size: WorkAreaSize;
}

/** A plain remark a command returns next to the new Document. */
export interface EditNote {
  code: "overlap" | "doubled-point";
  at: Pt;
}

export type EditErrorCode = "bad-number";

export type EditError = { error: EditErrorCode };

export type ProblemCode =
  | "kit-error"
  | "blocked-road"
  | "cut-off-place"
  | "far-place"
  | "no-road"
  | "loose-node"
  | "crossing"
  | "same-name";

/** A reference to an item of one of the Document's lists: what a Problem can point at. */
export interface ListItemRef extends ItemRef {
  type: ListKind;
}

export interface Problem {
  code: ProblemCode;
  item?: ListItemRef;
  at: Pt;
  params: Record<string, string | number>;
}

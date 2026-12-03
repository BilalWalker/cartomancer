// Shared data models for the engine core.

export type FormatVersion = 1;

export interface NodeData {
  id: string;
  x: number;
  y: number;
  /**
   * Optional height above the ground in world units, 0 or more. A road rises
   * evenly between its two nodes; the tilted views draw it at that height.
   */
  elevation?: number;
}

export type RoadKind = "main" | "side" | "footpath" | "corridor";

export interface RoadData {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  width: number;
  kind: RoadKind;
  /** Travel is allowed only fromNodeId -> toNodeId when true. */
  oneWay?: boolean;
  /** Optional: a CSS colour. A thin line in this colour is drawn along the middle of the road. */
  centerLine?: string;
  /**
   * Optional: the name of the street this road is part of. Roads of one name
   * that follow one another are one street, and the views write the name
   * along it.
   */
  name?: string;
  /**
   * Optional: how fast the road is, as a number above 0. 1 (or no field) is
   * an ordinary road, 2 a road twice as fast. The route finder then looks
   * for the quickest way, not the shortest: a road counts as its length
   * divided by its speed. A map with no speed on any road is routed by
   * length alone, as before.
   */
  speed?: number;
}

export interface PlaceData {
  id: string;
  name: string;
  category: string;
  x: number;
  y: number;
  /** Optional: the name of a kit icon ("food", "shop", "park", "civic", "depot", "star") drawn on the marker. */
  icon?: string;
  /** Optional: a CSS colour for the marker when it has an icon. */
  color?: string;
}

export type BlockedAreaKind = "mountain" | "water" | "wall";

export interface BlockedAreaData {
  id: string;
  kind: BlockedAreaKind;
  /** At least three points. */
  polygon: { x: number; y: number }[];
}

export interface PropData {
  id: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDegrees: number;
  /** Optional: a CSS colour for this prop instead of the style's (the roof, when it is a raised block). */
  color?: string;
  /** Optional: a CSS colour for the walls of this prop when it is a raised block. */
  sideColor?: string;
  /**
   * Optional height of a raised block in the tilted view, in world units.
   * Finite, 0 or more. Not called `height` because `width` and `height`
   * are the ground footprint.
   */
  blockHeight?: number;
  /**
   * Optional shape of a raised block above its base: tiers that stand one on
   * another, each moved in from the sides of the part below, and the roof of
   * the top part. Absent: a plain block of `blockHeight`.
   */
  shape?: BuildingShape;
}

/** One tier of a shaped building, standing on the part below it. */
export interface BuildingTier {
  /** How far each side moves in from the part below, in world units: finite, 0 or more. */
  inset: number;
  /** How high the tier is, in world units: finite, above 0. */
  height: number;
}

/** The roof of a shaped building's top part. */
export type BuildingRoof = "flat" | "pitched" | "spire";

/** The shape of a raised block above its base (see `PropData.shape`). */
export interface BuildingShape {
  /** The tiers on the base block, lowest first; at most `MAX_BUILDING_TIERS`. */
  tiers?: BuildingTier[];
  /** The roof of the top part; flat when absent. */
  roof?: BuildingRoof;
  /** A spire's height above the top part, in world units: finite, above 0. Absent: the top part's shorter side. */
  spireHeight?: number;
}

/** A shaped building has at most this many tiers. */
export const MAX_BUILDING_TIERS = 12;

export interface BackgroundPictureData {
  ref: string;
  /** Greater than 0. */
  scale: number;
  /** 0 to 1 inclusive. */
  opacity: number;
}

/**
 * A shape of the ground: a filled polygon in its own colour, drawn on the
 * ground colour and under everything else, in list order. It is decoration
 * only: it blocks no road and no route, and nothing can be chosen on it.
 */
export interface GroundAreaData {
  id: string;
  /** A CSS colour, for example "#e3e0d8". */
  color: string;
  /** At least three points. */
  polygon: { x: number; y: number }[];
}

export interface StyleData {
  colors: Record<string, string>;
  lineStyles: Record<string, { dash?: number[]; width: number }>;
}

export interface MapFile {
  formatVersion: FormatVersion;
  nodes: NodeData[];
  roads: RoadData[];
  places: PlaceData[];
  blockedAreas: BlockedAreaData[];
  props: PropData[];
  /** Optional shapes of the ground (land, sand, parks), drawn in list order. */
  groundAreas?: GroundAreaData[];
  backgroundPicture?: BackgroundPictureData;
  style: StyleData;
}

/** The in-memory map: the file contents plus fields derived when loading. */
export interface EngineMap extends MapFile {
  usableRoadIds: Set<string>;
  blockedRoads: { roadId: string; blockedAreaId: string }[];
}

/**
 * Screen_Convention: x grows right, y grows down. A heading is in degrees
 * clockwise from the positive x axis (0 is right, 90 is down the screen).
 */
export interface Position {
  x: number;
  y: number;
  headingDegrees: number;
}

export interface EngineOptions {
  /** Default 100 world units. */
  searchWindow: number;
  /** Default 15, measured from the road edge. */
  rerouteMargin: number;
  /** Default 1000. */
  rerouteDelayMs: number;
  /** Default 10, measured along the remaining route. */
  arrivalRadius: number;
  /**
   * Default 0: a turn costs nothing and the route is the shortest (or, with
   * road speeds, the quickest). Above 0 each turn of 30 degrees or more adds
   * this many world units to what the route finder adds up, and a turn of
   * 135 degrees or more (back the way one came) twice as much, so of two
   * ways about as long the one with fewer turns is taken.
   */
  turnCost?: number;
  /**
   * Default none. A text of 1 to 8 characters (no control characters)
   * written after each distance in the guidance sentence, as in
   * "Turn right in 92 m".
   */
  distanceUnitLabel?: string;
}

/** Follower state: distance along the original route, never decreases. */
export interface FollowerState {
  progress: number;
}

/**
 * Distance from the position to the nearest remaining-route point minus half
 * the road width. Beyond the margin when greater than the reroute margin.
 */
export type OffRouteDistance = number;

export type Destination =
  | { placeId: string }
  | { point: { x: number; y: number } };

export interface SnappedPoint {
  x: number;
  y: number;
  roadId: string;
  distanceAlongRoad: number;
}

export interface RoutePart {
  roadId: string;
  /** Relative to fromNodeId -> toNodeId. */
  direction: "forward" | "backward";
  start: { x: number; y: number };
  end: { x: number; y: number };
}

export interface Route {
  parts: RoutePart[];
  lengthWorldUnits: number;
  destination: Destination;
}

export type NoWayReason =
  | "no-usable-road"
  | "separate-parts"
  | "one-way-blocks-the-way"
  | "blocked-roads-cut-the-way"
  | "missing-place";

export interface NoWayResult {
  reason: NoWayReason;
  message: string;
  placeId?: string;
}

export interface Notice {
  roadId: string;
  blockedAreaId: string;
  message: string;
}

/** Classification of any turn point. */
export type Turn = "left" | "right" | "straight-on" | "turn-back";

/** Only these can be reported as the next turn; straight-on points are skipped. */
export type NextTurn = Exclude<Turn, "straight-on">;

export interface Guidance {
  active: boolean;
  distanceLeftWorldUnits?: number;
  /** Absent when no left, right or turn-back point remains. */
  nextTurn?: NextTurn;
  distanceToTurnWorldUnits?: number;
  arrived?: boolean;
}

export interface EngineError {
  message: string;
  field?: string;
  item?: string;
  position?: { line: number; column: number };
}

export type LoadResult =
  | { map: EngineMap; notices: Notice[] }
  | { errors: EngineError[] };

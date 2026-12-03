// Public surface of the engine.

// The Views are re-exported with `export *` (documented in docs/views-api.md,
// not in api.md, which lists only the explicit exports below).
export * from "./views/index.js";
// The generators (documented in docs/generate-api.md).
export * from "./generate/index.js";
export { Engine } from "./engine.js";
export { saveMap } from "./map-saver.js";
export { mirrorHeading, mirrorMap } from "./mirror.js";
export { headingOfSegment, classifyTurn } from "./geometry.js";
export { isNoUsableRoad, snapToRoad } from "./snapping.js";
export type { NoUsableRoadResult } from "./snapping.js";
export type {
  BackgroundPictureData,
  BlockedAreaData,
  GroundAreaData,
  BlockedAreaKind,
  BuildingRoof,
  BuildingShape,
  BuildingTier,
  Destination,
  EngineError,
  EngineMap,
  EngineOptions,
  FormatVersion,
  Guidance,
  LoadResult,
  MapFile,
  NextTurn,
  NodeData,
  NoWayReason,
  NoWayResult,
  Notice,
  PlaceData,
  Position,
  PropData,
  RoadData,
  RoadKind,
  Route,
  RoutePart,
  StyleData,
  Turn,
} from "./types.js";
export { MAX_BUILDING_TIERS } from "./types.js";

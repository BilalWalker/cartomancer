// The generators of the kit: smooth lines through hand-placed points, a road
// network from hand-drawn streets, and buildings along the streets of any
// road network. Pure and seeded; see docs/generate-api.md.
export { lengthOf, pointAlong, smooth, totalTurn } from "./curve.js";
export { buildRoadNet } from "./road-net.js";
export type { RoadNet, StreetChain, StreetPlan } from "./road-net.js";
export { buildFrontage, buildFrontageLots } from "./frontage.js";
export type { FrontageInput, FrontageProfile, Lot } from "./frontage.js";
export type { BuildingPart } from "./rect.js";
export { buildBlockLots, cutIntoLots, findBlocks, insetBlock } from "./lots.js";
export type { BlockLot, LotsInput, LotsResult } from "./lots.js";
export { gridStreets, ringStreets } from "./street-patterns.js";
export type { GridPattern, RingPattern } from "./street-patterns.js";

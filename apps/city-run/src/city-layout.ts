// Data for the invented town: a 13 by 9 grid of nodes with a ring road.
// Streets carry no names. Places, areas and props are added in task 5.2.
import type {
  BlockedAreaData,
  NodeData,
  PlaceData,
  PropData,
  RoadData,
  RoadKind,
} from "@kit/index.js";

export interface CityLayout {
  nodes: NodeData[];
  roads: RoadData[];
  places: PlaceData[];
  blockedAreas: BlockedAreaData[];
  props: PropData[];
}

export const GRID_COLUMNS = 13;
export const GRID_ROWS = 9;
export const SPACING = 100;
export const MARGIN_Y = 50;
export const WORLD_WIDTH = (GRID_COLUMNS - 1) * SPACING;
export const WORLD_HEIGHT = (GRID_ROWS - 1) * SPACING + 2 * MARGIN_Y;

export const MAIN_WIDTH = 10;
export const SIDE_WIDTH = 7;
export const FOOTPATH_WIDTH = 4;

/** Middle row and column carry main roads, besides the ring. */
const MID_COLUMN = 6;
const MID_ROW = 4;

/** One-way streets: row 2 runs east, row 6 runs west (interior only). */
const EAST_ROW = 2;
const WEST_ROW = 6;

/** Footpaths replace two grid edges, written as "from-to" node ids. */
const FOOTPATHS = new Set<string>([
  "n-2-1|n-3-1",
  "n-9-7|n-9-8",
]);

function nodeId(col: number, row: number): string {
  return `n-${col}-${row}`;
}

function isRing(col: number, row: number): boolean {
  return col === 0 || col === GRID_COLUMNS - 1 || row === 0 || row === GRID_ROWS - 1;
}

function makeRoad(
  fromCol: number,
  fromRow: number,
  toCol: number,
  toRow: number,
  horizontal: boolean,
): RoadData {
  const from = nodeId(fromCol, fromRow);
  const to = nodeId(toCol, toRow);
  const onRing = isRing(fromCol, fromRow) && isRing(toCol, toRow) &&
    (horizontal ? fromRow === 0 || fromRow === GRID_ROWS - 1 : fromCol === 0 || fromCol === GRID_COLUMNS - 1);
  const onMiddle = horizontal ? fromRow === MID_ROW : fromCol === MID_COLUMN;
  let kind: RoadKind = onRing || onMiddle ? "main" : "side";
  if (FOOTPATHS.has(`${from}|${to}`)) kind = "footpath";
  const width = kind === "main" ? MAIN_WIDTH : kind === "side" ? SIDE_WIDTH : FOOTPATH_WIDTH;
  const road: RoadData = { id: `r-${from}-${to}`, fromNodeId: from, toNodeId: to, width, kind };
  if (kind === "side" && horizontal) {
    const interior = fromCol >= 1 && toCol <= GRID_COLUMNS - 2;
    if (interior && fromRow === EAST_ROW) road.oneWay = true;
    if (interior && fromRow === WEST_ROW) {
      // Reverse the direction so travel runs west.
      return { ...road, id: `r-${to}-${from}`, fromNodeId: to, toNodeId: from, oneWay: true };
    }
  }
  return road;
}

function buildNodes(): NodeData[] {
  const nodes: NodeData[] = [];
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLUMNS; col += 1) {
      nodes.push({ id: nodeId(col, row), x: col * SPACING, y: MARGIN_Y + row * SPACING });
    }
  }
  return nodes;
}

function buildRoads(): RoadData[] {
  const roads: RoadData[] = [];
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      roads.push(makeRoad(col, row, col + 1, row, true));
    }
  }
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS; col += 1) {
      roads.push(makeRoad(col, row, col, row + 1, false));
    }
  }
  return roads;
}

export const layout: CityLayout = {
  nodes: buildNodes(),
  roads: buildRoads(),
  places: [],
  blockedAreas: [],
  props: [],
};

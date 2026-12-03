// Data for the invented town: 13 by 9 crossings with a ring road, laid out on
// a grid and then bent, so the streets curve instead of running dead straight.
// Streets carry no names. Places, areas and props sit in blocks between streets.
import type {
  BlockedAreaData,
  GroundAreaData,
  NodeData,
  PlaceData,
  PropData,
  RoadData,
  RoadKind,
} from "@kit/index.js";
import { buildBuildings, type BuildingSite } from "./building-generator.js";
import {
  GRID_COLUMNS,
  GRID_ROWS,
  MARGIN_Y,
  PIECES_PER_STREET,
  SPACING,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  bend,
  round1,
} from "./city-plan.js";
import { shoreTrees } from "./land.js";
import { STREET_WORDS } from "./maps/street-names.js";

export * from "./city-plan.js";

export interface CityLayout {
  /** The ground picture; written into the map file by the map builder. */
  backgroundPicture?: { ref: string; scale: number; opacity: number };
  /** Shapes of the ground the kit draws itself; a map plan uses these instead of a picture. */
  groundAreas?: GroundAreaData[];
  nodes: NodeData[];
  roads: RoadData[];
  places: PlaceData[];
  blockedAreas: BlockedAreaData[];
  props: PropData[];
}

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
  // A street across the town is one row of the grid, a street down it one column: each has one name.
  road.name = horizontal
    ? `${STREET_WORDS[(fromRow * 2 + 1) % STREET_WORDS.length] as string} Street`
    : `${STREET_WORDS[(fromCol * 2) % STREET_WORDS.length] as string} Avenue`;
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

/** The crossing ids of a street piece chain: crossing, inner points, crossing. */
function chainIds(from: string, to: string): string[] {
  const ids = [from];
  for (let k = 1; k < PIECES_PER_STREET; k += 1) ids.push(`${from}~${to}~${k}`);
  ids.push(to);
  return ids;
}

interface PlanStreet {
  road: RoadData;
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
}

function planStreets(): PlanStreet[] {
  const streets: PlanStreet[] = [];
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      streets.push({ road: makeRoad(col, row, col + 1, row, true), fromCol: col, fromRow: row, toCol: col + 1, toRow: row });
    }
  }
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS; col += 1) {
      streets.push({ road: makeRoad(col, row, col, row + 1, false), fromCol: col, fromRow: row, toCol: col, toRow: row + 1 });
    }
  }
  return streets;
}

function planPoint(col: number, row: number): { x: number; y: number } {
  return { x: col * SPACING, y: MARGIN_Y + row * SPACING };
}

function buildNodes(streets: readonly PlanStreet[]): NodeData[] {
  const nodes: NodeData[] = [];
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLUMNS; col += 1) {
      const p = planPoint(col, row);
      nodes.push({ id: nodeId(col, row), ...bend(p.x, p.y) });
    }
  }
  // Inner points of every street, placed on the bent line between its crossings.
  for (const street of streets) {
    const a = planPoint(street.fromCol, street.fromRow);
    const b = planPoint(street.toCol, street.toRow);
    const ids = chainIds(nodeId(street.fromCol, street.fromRow), nodeId(street.toCol, street.toRow));
    for (let k = 1; k < PIECES_PER_STREET; k += 1) {
      const t = k / PIECES_PER_STREET;
      nodes.push({ id: ids[k] as string, ...bend(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) });
    }
  }
  return nodes;
}

/**
 * Every street becomes a chain of short pieces. The first piece keeps the
 * street's own id; the others add "~1", "~2" and so on. A one-way street
 * written against the grid direction keeps its direction piece by piece.
 */
function buildRoads(streets: readonly PlanStreet[]): RoadData[] {
  const roads: RoadData[] = [];
  for (const street of streets) {
    const gridFrom = nodeId(street.fromCol, street.fromRow);
    const gridTo = nodeId(street.toCol, street.toRow);
    const reversed = street.road.fromNodeId !== gridFrom;
    const ids = chainIds(gridFrom, gridTo);
    if (reversed) ids.reverse();
    for (let k = 0; k < PIECES_PER_STREET; k += 1) {
      roads.push({
        ...street.road,
        id: k === 0 ? street.road.id : `${street.road.id}~${k}`,
        fromNodeId: ids[k] as string,
        toNodeId: ids[k + 1] as string,
      });
    }
  }
  return roads;
}

/** Id of the place where every run starts. */
export const DEPOT_ID = "depot";

/**
 * Invented places, written on the straight grid plan. Each sits beside a
 * street, within 15 units of its centre; the bend moves it with its street.
 */
const PLAN_PLACES: PlaceData[] = [
  { id: "depot", name: "Depot Yard", category: "depot", x: 606, y: 458 },
  { id: "lantern-market", name: "Lantern Market", category: "shop", x: 300, y: 358 },
  { id: "copper-kettle", name: "Copper Kettle", category: "food", x: 500, y: 242 },
  { id: "moss-library", name: "Moss Library", category: "civic", x: 708, y: 342 },
  { id: "willow-green", name: "Willow Green", category: "park", x: 900, y: 442 },
  { id: "brindle-bakery", name: "Brindle Bakery", category: "food", x: 400, y: 658 },
  { id: "tin-whistle-hall", name: "Tin Whistle Hall", category: "civic", x: 1000, y: 552 },
  { id: "fern-court", name: "Fern Court", category: "park", x: 200, y: 758 },
  { id: "quill-post", name: "Quill Post Office", category: "civic", x: 1108, y: 642 },
  { id: "saffron-stall", name: "Saffron Stall", category: "food", x: 800, y: 160 },
  { id: "ember-hardware", name: "Ember Hardware", category: "shop", x: 300, y: 558 },
  { id: "pine-hollow", name: "Pine Hollow", category: "park", x: 500, y: 842 },
  { id: "clock-hall", name: "Clock Hall", category: "civic", x: 108, y: 242 },
  { id: "dandelion-grocery", name: "Dandelion Grocery", category: "shop", x: 900, y: 758 },
  { id: "rustic-diner", name: "Rustic Diner", category: "food", x: 1008, y: 342 },
  { id: "birch-bend-garden", name: "Birch Bend Garden", category: "park", x: 408, y: 142 },
];

/**
 * A lake that cuts the street between columns 1 and 2 on the middle row,
 * and a ridge in the north-east that closes one crossing. Neither holds a
 * place, and the ring road stays whole.
 */
const PLAN_BLOCKED_AREAS: BlockedAreaData[] = [
  {
    id: "lake",
    kind: "water",
    polygon: [
      { x: 114, y: 392 },
      { x: 150, y: 384 },
      { x: 186, y: 400 },
      { x: 188, y: 500 },
      { x: 150, y: 516 },
      { x: 112, y: 504 },
    ],
  },
  {
    id: "ridge",
    kind: "mountain",
    polygon: [
      { x: 1020, y: 80 },
      { x: 1180, y: 90 },
      { x: 1190, y: 210 },
      { x: 1090, y: 230 },
      { x: 1015, y: 200 },
    ],
  },
];

const PLACES: PlaceData[] = PLAN_PLACES.map((p) => ({ ...p, ...bend(p.x, p.y) }));
const BLOCKED_AREAS: BlockedAreaData[] = PLAN_BLOCKED_AREAS.map((a) => ({
  ...a,
  polygon: a.polygon.map((pt) => bend(pt.x, pt.y)),
}));

/** Blocks (columns 0 to 11, rows 0 to 7) that the lake or ridge touches. */
const NO_PROP_BLOCKS = new Set<string>(["1-3", "1-4", "10-0", "10-1", "11-0", "11-1"]);

/** Seed of the building generator. Changing it changes the town's buildings. */
export const CITY_SEED = 1;

/** The way the plan's x direction points after the bend at a plan point, in degrees. */
function streetAngle(x: number, y: number): number {
  const a = bend(x - 10, y);
  const b = bend(x + 10, y);
  return round1((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
}

/**
 * One site per street block that the lake and ridge leave free. A building
 * turns with the streets around its block, so it faces them squarely.
 */
export function buildSites(): BuildingSite[] {
  const sites: BuildingSite[] = [];
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      if (NO_PROP_BLOCKS.has(`${col}-${row}`)) continue;
      sites.push({
        id: `building-${col}-${row}`,
        // Centre of the block between four streets, moved with the bend.
        cx: bend(col * SPACING + SPACING / 2, MARGIN_Y + row * SPACING + SPACING / 2).x,
        cy: bend(col * SPACING + SPACING / 2, MARGIN_Y + row * SPACING + SPACING / 2).y,
        rotationDegrees:
          ((col + row) % 2 === 0 ? 0 : 90) +
          streetAngle(col * SPACING + SPACING / 2, MARGIN_Y + row * SPACING + SPACING / 2),
      });
    }
  }
  return sites;
}

function buildTrees(): PropData[] {
  const trees: PropData[] = [];
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      if (NO_PROP_BLOCKS.has(`${col}-${row}`)) continue;
      if ((col + 2 * row) % 3 === 0) {
        trees.push({
          id: `tree-${col}-${row}`,
          kind: "tree",
          ...bend(col * SPACING + SPACING / 2 + 32, MARGIN_Y + row * SPACING + SPACING / 2 + 32),
          width: 12,
          height: 12,
          rotationDegrees: 0,
        });
      }
    }
  }
  return trees;
}

const STREETS = planStreets();
const NODES = buildNodes(STREETS);
const ROADS = buildRoads(STREETS);

/** Roof and wall colours of the town centre: glass blues with one warm one among them. */
const CENTRE_COLOURS: readonly (readonly [string, string])[] = [
  ["#9db7d1", "#7391b0"],
  ["#b4c9dc", "#8aa5bf"],
  ["#7f9fc0", "#5d7ea0"],
  ["#eda57b", "#c77c54"],
];

/** Roof and wall colours of the rest of the town: sand, terracotta, cream and sage. */
const OUTER_COLOURS: readonly (readonly [string, string])[] = [
  ["#e3b98f", "#b98a63"],
  ["#e89b78", "#c06f4e"],
  ["#f1ddb8", "#cbb387"],
  ["#c3d4ab", "#99ad7f"],
  ["#ecc98a", "#c7a062"],
];

/** The centre of town reaches this far from the middle of the map, as a share of the map's smaller half. */
const CENTRE_REACH = 0.42;

/**
 * The roof and wall colour of the building `index` at (x, y): one of the
 * centre's colours near the middle of the map, one of the outer colours
 * elsewhere. Every part of a building gets the same pair.
 */
export function buildingColours(x: number, y: number, index: number): readonly [string, string] {
  const fromMiddle = Math.hypot(x - WORLD_WIDTH / 2, y - WORLD_HEIGHT / 2);
  const centre = fromMiddle < CENTRE_REACH * Math.min(WORLD_WIDTH, WORLD_HEIGHT);
  const list = centre ? CENTRE_COLOURS : OUTER_COLOURS;
  // A fixed mix of the index, so neighbours differ and every run gives the same town.
  return list[(index * 7 + Math.floor(index / 3)) % list.length] as readonly [string, string];
}

/** The town's props (building parts, then trees) for one generator seed. */
export function buildProps(seed: number): PropData[] {
  const buildings = buildBuildings(buildSites(), seed, {
    nodes: NODES,
    roads: ROADS,
    blockedAreas: BLOCKED_AREAS,
  });
  const parts: PropData[] = buildings.flatMap((b, index) => {
    const first = b.parts[0];
    const [color, sideColor] = buildingColours(first?.x ?? 0, first?.y ?? 0, index);
    return b.parts.map((part) => ({ ...part, color, sideColor }));
  });
  return [...parts, ...buildTrees(), ...shoreTrees()];
}

/** The reference and scale of the ground picture (drawn by src/ground-art.ts). */
export const GROUND_PICTURE = { ref: "city-ground", scale: 0.5, opacity: 1 } as const;

export const layout: CityLayout = {
  backgroundPicture: { ...GROUND_PICTURE },
  nodes: NODES,
  roads: ROADS,
  places: PLACES,
  blockedAreas: BLOCKED_AREAS,
  props: buildProps(CITY_SEED),
};

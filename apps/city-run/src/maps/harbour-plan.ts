// Harbour city: an island town drawn by hand. A long south bay with a
// promenade, a peninsula in the south-east, a marina in the east bay, one
// wide highway that sweeps round the north, a dense centre and low suburbs.
// An invented layout; data only.
import { palette as basePalette, type Palette } from "../palette.js";
import type { FrontageProfile } from "./frontage.js";
import type { MapPlan } from "./plan.js";
import { box, oval } from "./shapes.js";

const HIGHWAY = 16;
const MAIN = 10;
const SIDE = 7;
const PATH = 4;

/** Roof and wall colours by district. */
const STEEL: readonly (readonly [string, string])[] = [
  ["#8fb0cf", "#6588aa"],
  ["#a9c3da", "#7f9dba"],
  ["#7397bd", "#547799"],
  ["#f29a6b", "#cf6f45"],
];
const WARM: readonly (readonly [string, string])[] = [
  ["#f29a6b", "#cf6f45"],
  ["#f3c98b", "#cfa262"],
  ["#e9866a", "#c2634a"],
  ["#a9c3da", "#7f9dba"],
];
const PASTEL: readonly (readonly [string, string])[] = [
  ["#f6e3c5", "#d2b98f"],
  ["#f2b79a", "#cc8d70"],
  ["#c5d9ae", "#9bb382"],
  ["#f3d58f", "#cfae66"],
];

export const DOWNTOWN: FrontageProfile = {
  lot: [28, 44],
  depth: [24, 32],
  height: [18, 40],
  gap: [3, 6],
  setback: 3,
  skip: 0.05,
  split: 0.5,
  colors: STEEL,
};

export const MIDTOWN: FrontageProfile = {
  lot: [22, 34],
  depth: [18, 26],
  height: [9, 20],
  gap: [4, 9],
  setback: 3,
  skip: 0.14,
  split: 0.3,
  colors: WARM,
};

export const SUBURB: FrontageProfile = {
  lot: [15, 21],
  depth: [12, 16],
  height: [5, 8],
  gap: [10, 20],
  setback: 5,
  skip: 0.22,
  split: 0,
  houses: true,
  colors: PASTEL,
};

/** The ground colours every plan's picture needs besides the first town's. */
export const PLAN_GROUND: Record<string, string> = {
  wood: "#a9c48f",
  woodLight: "#b6cf9c",
  woodDark: "#98b67f",
  fieldA: "#dfd9a0",
  fieldB: "#cfdc9f",
  fieldLine: "#c3c98a",
  rockFoot: "#b5ad98",
  rock: "#c4bdaa",
  rockLight: "#d6d0c0",
  snow: "#f1eee6",
  water: "#8fc1d6",
  bank: "#ecdcb0",
  verge: "#c3d4ae",
  boat: "#fbf7ec",
  boatAlt: "#e3b98f",
};

/**
 * Harbour city's look: flat, clean colours. Pale stone land, white streets,
 * one warm colour for every building with a darker side, deep teal water
 * that grows lighter towards the shore, green only where there is a park.
 */
export const harbourPalette: Palette = {
  ...basePalette,
  colors: {
    ...basePalette.colors,
    "road.main": "#fbe6b0",
    "road.side": "#f8f6f1",
    "road.footpath": "#efe6cf",
    roadOutline: "#c8c2b6",
    ground: "#2c93a8",
    raisedBlockTop: "#f29a6b",
    raisedBlockSide: "#cf6f45",
    raisedBlockRoofRim: "#f8bf9f",
    raisedBlockShadow: "#1c2f3838",
    prop: "#8fc27c",
    placeLabelBackground: "#ffffff",
  },
  lineStyles: {
    ...basePalette.lineStyles,
    roadOutline: { width: 1.5 },
    propOutline: { width: 0.75 },
  },
  ground: {
    ...basePalette.ground,
    ...PLAN_GROUND,
    sea: "#2c93a8",
    shelf: "#45a9bb",
    shallows: "#74c6d0",
    shoreLine: "#1c6a7c",
    sand: "#f3dc9a",
    grass: "#e3e0d8",
    paved: "#eeebe4",
    sidewalk: "#d3cfc5",
    yard: "#cfe3b8",
    yardAlt: "#d8e8c5",
    treeDot: "#7fb96b",
    pad: "#efece6",
    lot: "#8e969c",
    lotLine: "#eef0f0",
    stand: "#c9ccd2",
    pitch: "#8fca7a",
    pitchLine: "#e9f6e2",
    quay: "#cdd0d3",
    plaza: "#f4efe2",
    verge: "#d3cfc5",
    casing: "#5d6b7c",
    park: "#a9d391",
    parkPath: "#e9f1dc",
    wood: "#94c680",
    woodLight: "#a3d08f",
    woodDark: "#84b872",
    pier: "#8a6b4c",
    pierEdge: "#5c4630",
    boat: "#ffffff",
    boatAlt: "#f29a6b",
  },
};

export const harbourPlan: MapPlan = {
  id: "harbour",
  name: "Harbour city",
  world: { width: 2200, height: 1600 },
  seed: 11,
  palette: harbourPalette,
  beach: 14,
  towers: true,
  blockDetail: { windows: false, roofRim: false, shadow: true, outline: false, roadShapes: true, shading: true, roofs: true, facades: true, trees: true, hills: true },
  beaches: [
    { id: "bay-beach", x: 1290, y: 1165, r: 85 },
    { id: "west-beach", x: 250, y: 1150, r: 80 },
    { id: "point-beach", x: 2080, y: 1440, r: 70 },
  ],
  lands: [
    [
      [180, 300], [420, 170], [700, 140], [980, 190], [1130, 300], [1290, 290], [1500, 170], [1760, 200],
      [1960, 330], [2060, 560], [2010, 760], [1850, 850], [1810, 1000], [1900, 1120], [2060, 1200],
      [2140, 1330], [2130, 1480], [2010, 1540], [1880, 1480], [1790, 1340], [1700, 1250], [1570, 1170],
      [1500, 1160], [1486, 1250], [1500, 1330], [1565, 1385], [1570, 1450], [1490, 1505], [1385, 1500],
      [1320, 1440], [1335, 1370], [1405, 1330], [1444, 1250], [1436, 1158], [1380, 1150], [1200, 1215],
      [1080, 1340], [940, 1440], [720, 1470], [520, 1400], [380, 1260], [240, 1080], [150, 860],
      [200, 640], [130, 460],
    ],
    [
      [1180, 110], [1230, 90], [1275, 115], [1260, 160], [1205, 165],
    ],
    [
      [1660, 1400], [1705, 1385], [1735, 1420], [1705, 1455], [1662, 1445],
    ],
    [
      [1150, 1420], [1215, 1400], [1250, 1440], [1215, 1485], [1160, 1470],
    ],
    [
      [2040, 880], [2085, 865], [2110, 905], [2080, 940], [2045, 925],
    ],
  ],
  streets: [
    // The highway: in from the west shore, round the north of the centre, down to the marina.
    { id: "hw", name: "Coast Highway", kind: "main", width: HIGHWAY, frontage: false, centerLine: "#f2b84b", points: [[300, 900], [370, 640], [620, 440], [1000, 370], [1380, 410], [1680, 530], [1830, 720], [1770, 900]] },
    // Main streets.
    { id: "spine", kind: "main", width: MAIN, points: [[300, 900], [520, 870], [800, 810], [1110, 770], [1400, 790], [1640, 850], [1770, 900]] },
    { id: "bay", kind: "main", width: MAIN, points: [[440, 1230], [640, 1330], [900, 1320], [1050, 1220], [1210, 1120], [1420, 1070], [1600, 1100], [1740, 1190], [1850, 1310], [1940, 1390]] },
    { id: "mid", kind: "main", width: MAIN, points: [[1000, 370], [1050, 560], [1110, 770], [1150, 950], [1210, 1120]] },
    { id: "west", kind: "main", width: MAIN, points: [[620, 440], [600, 640], [560, 860], [540, 1080], [610, 1315]] },
    { id: "east", kind: "main", width: MAIN, points: [[1680, 530], [1620, 700], [1640, 850], [1610, 1100]] },
    { id: "north", kind: "main", width: MAIN, points: [[620, 440], [520, 330], [700, 250], [940, 270], [1000, 370]] },
    { id: "head", kind: "main", width: MAIN, points: [[1380, 410], [1500, 300], [1700, 280], [1880, 400], [1920, 580], [1830, 720]] },
    // Side streets of the centre, none of them straight.
    { id: "s1", kind: "side", width: SIDE, points: [[600, 640], [830, 570], [1050, 560], [1300, 570], [1500, 610], [1620, 700]] },
    { id: "s2", kind: "side", width: SIDE, points: [[830, 690], [960, 670], [1080, 665], [1310, 680], [1510, 730], [1630, 775]] },
    { id: "s3", kind: "side", width: SIDE, points: [[560, 960], [800, 935], [970, 915], [1150, 950], [1290, 905], [1500, 930], [1625, 975]] },
    { id: "s4", kind: "side", width: SIDE, points: [[540, 1080], [780, 1065], [1000, 1055], [1150, 1000]] },
    { id: "t1", kind: "side", width: SIDE, points: [[820, 400], [830, 570], [830, 690], [800, 810], [800, 935], [780, 1065], [770, 1330]] },
    { id: "t2", kind: "side", width: SIDE, points: [[940, 560], [960, 670], [955, 790], [970, 915], [1000, 1055], [960, 1290]] },
    { id: "t3", kind: "side", width: SIDE, points: [[1290, 400], [1300, 570], [1310, 680], [1285, 780], [1290, 905], [1310, 1095]] },
    { id: "t4", kind: "side", width: SIDE, points: [[1500, 610], [1510, 730], [1495, 815], [1500, 930], [1510, 1080]] },
    { id: "t5", kind: "side", width: SIDE, points: [[1180, 385], [1190, 565], [1195, 672], [1200, 775]] },
    { id: "t6", kind: "side", width: SIDE, points: [[680, 610], [690, 760], [680, 950], [660, 1070]] },
    // A diagonal avenue through the centre, a back street and a lane, so the blocks are not all alike.
    { id: "diag", kind: "main", width: MAIN, points: [[830, 570], [960, 670], [1110, 770], [1290, 905], [1420, 1070]] },
    { id: "s0", kind: "side", width: SIDE, points: [[820, 480], [1050, 470], [1190, 475], [1290, 485], [1420, 505], [1560, 480]] },
    { id: "t7", kind: "side", width: SIDE, points: [[1400, 590], [1410, 700], [1400, 790], [1395, 915], [1410, 1072]] },
    // West suburbs: crescents.
    { id: "w1", kind: "side", width: SIDE, points: [[370, 640], [470, 700], [450, 800], [330, 895]] },
    { id: "w2", kind: "side", width: SIDE, points: [[330, 895], [330, 1000], [420, 1090], [540, 1080]] },
    { id: "w3", kind: "side", width: SIDE, points: [[450, 800], [560, 760]] },
    { id: "w4", kind: "side", width: SIDE, points: [[420, 1090], [400, 1170], [440, 1230]] },
    { id: "w5", kind: "side", width: SIDE, points: [[470, 700], [540, 610], [600, 640]] },
    // North shore.
    { id: "n1", kind: "side", width: SIDE, points: [[330, 420], [430, 370], [520, 330]] },
    { id: "n2", kind: "side", width: SIDE, points: [[700, 250], [720, 420]] },
    { id: "n3", kind: "side", width: SIDE, points: [[850, 258], [860, 395]] },
    { id: "n4", kind: "side", width: SIDE, points: [[330, 420], [300, 540], [370, 640]] },
    // Dead ends in the suburbs.
    { id: "c1", kind: "side", width: SIDE, points: [[300, 540], [225, 520], [205, 440]] },
    { id: "c2", kind: "side", width: SIDE, points: [[430, 370], [400, 285], [480, 235]] },
    { id: "c4", kind: "side", width: SIDE, points: [[330, 1000], [262, 1010], [235, 950]] },
    { id: "c5", kind: "side", width: SIDE, points: [[420, 1090], [335, 1130], [305, 1075]] },
    { id: "c6", kind: "side", width: SIDE, points: [[690, 1200], [600, 1190], [565, 1135]] },
    { id: "e3", kind: "side", width: SIDE, points: [[1760, 580], [1740, 700], [1632, 780]] },
    { id: "e4", kind: "side", width: SIDE, points: [[1740, 700], [1800, 650], [1920, 580]] },
    // The north-east headland.
    { id: "h1", kind: "side", width: SIDE, points: [[1500, 300], [1560, 410], [1560, 480]] },
    { id: "h2", kind: "side", width: SIDE, points: [[1700, 280], [1720, 420], [1760, 580]] },
    { id: "h3", kind: "side", width: SIDE, points: [[1560, 410], [1720, 420], [1890, 440]] },
    // East side, between the centre and the marina.
    { id: "e1", kind: "side", width: SIDE, points: [[1625, 975], [1720, 1000], [1770, 900]] },
    { id: "e2", kind: "side", width: SIDE, points: [[1720, 1000], [1740, 1190]] },
    // The peninsula.
    { id: "p1", kind: "side", width: SIDE, points: [[1850, 1310], [1960, 1250], [2020, 1330], [1940, 1390]] },
    // South-west lobe.
    { id: "l1", kind: "side", width: SIDE, points: [[610, 1315], [520, 1290], [440, 1230]] },
    { id: "l2", kind: "side", width: SIDE, points: [[660, 1070], [690, 1200], [640, 1330]] },
    { id: "l3", kind: "side", width: SIDE, points: [[770, 1330], [755, 1385], [800, 1412], [870, 1410], [905, 1380], [900, 1320]] },
    // The causeway to Tern Island and the loop round the island.
    { id: "causeway", name: "Tern Causeway", kind: "side", width: SIDE, frontage: false, points: [[1462, 1070], [1465, 1160], [1465, 1250], [1470, 1335], [1452, 1392]] },
    { id: "isle", kind: "side", width: SIDE, closed: true, points: [[1452, 1392], [1392, 1418], [1402, 1462], [1482, 1466], [1512, 1414]] },
    // Footpaths: the bay promenade, the pier walk, the lighthouse walk.
    { id: "prom", name: "Harbour Promenade", kind: "footpath", width: PATH, points: [[1050, 1220], [1130, 1215], [1230, 1165], [1400, 1115], [1560, 1130], [1600, 1100]] },
    { id: "light", kind: "footpath", width: PATH, points: [[1940, 1390], [2000, 1440], [2060, 1470]] },
  ],
  places: [
    { id: "depot", name: "Depot Yard", category: "depot", x: 1120, y: 800 },
    { id: "gull-market", name: "Gull Market", category: "shop", x: 960, y: 700 },
    { id: "anchor-cafe", name: "Anchor Cafe", category: "food", x: 1700, y: 890 },
    { id: "tide-hall", name: "Tide Hall", category: "civic", x: 1250, y: 680 },
    { id: "saltwind-park", name: "Saltwind Park", category: "park", x: 700, y: 740 },
    { id: "lantern-point", name: "Lantern Point", category: "park", x: 1990, y: 1300 },
    { id: "bay-bakery", name: "Bay Bakery", category: "food", x: 1330, y: 1070 },
    { id: "north-shore-store", name: "North Shore Store", category: "shop", x: 780, y: 250 },
    { id: "headland-post", name: "Headland Post", category: "civic", x: 1730, y: 400 },
    { id: "ferry-steps", name: "Ferry Steps", category: "civic", x: 1760, y: 1010 },
    { id: "cedar-crescent", name: "Cedar Crescent", category: "park", x: 400, y: 800 },
    { id: "pebble-diner", name: "Pebble Diner", category: "food", x: 560, y: 1310 },
    { id: "kite-green", name: "Kite Green", category: "park", x: 860, y: 1370 },
    { id: "brass-works", name: "Brass Works", category: "shop", x: 1510, y: 760 },
    { id: "harbour-library", name: "Harbour Library", category: "civic", x: 1000, y: 940 },
    { id: "quay-grocer", name: "Quay Grocer", category: "shop", x: 1580, y: 1080 },
    { id: "westgate-store", name: "Westgate Store", category: "shop", x: 580, y: 720 },
    { id: "cliff-kitchen", name: "Cliff Kitchen", category: "food", x: 1880, y: 520 },
    { id: "tern-island", name: "Tern Island", category: "park", x: 1440, y: 1480 },
  ],
  districts: [
    { x: 1130, y: 770, r: 270, profile: DOWNTOWN, paved: true },
    { x: 1130, y: 770, r: 520, profile: MIDTOWN },
    { x: 1700, y: 930, r: 170, profile: MIDTOWN, paved: true },
    { x: 1100, y: 800, r: 1400, profile: SUBURB },
  ],
  parks: [
    { id: "saltwind", x: 745, y: 750, r: 38 },
    { id: "square", x: 1245, y: 845, r: 30 },
    { id: "lantern", x: 1975, y: 1325, r: 30 },
    { id: "cedar", x: 395, y: 760, r: 30 },
    { id: "kite", x: 830, y: 1365, r: 26 },
    { id: "north-green", x: 610, y: 345, r: 34 },
  ],
  woods: [
    { id: "west-wood", x: 250, y: 720, r: 62 },
    { id: "north-wood", x: 1130, y: 250, r: 46 },
    { id: "head-wood", x: 2000, y: 470, r: 32 },
    { id: "south-wood", x: 1975, y: 1475, r: 30 },
    { id: "lobe-wood", x: 420, y: 1330, r: 40 },
    { id: "isle-wood", x: 1448, y: 1432, r: 20 },
  ],
  trees: 170,
  shoals: [
    { id: "east-bank", x: 2120, y: 1060, r: 24 },
    { id: "north-bank", x: 930, y: 62, r: 26 },
    { id: "south-bank", x: 700, y: 1555, r: 22 },
    { id: "west-bank", x: 70, y: 1180, r: 20 },
  ],
  landmarks: [
    {
      // The stadium: an oval of stands round a pitch.
      id: "stadium",
      x: 880,
      y: 1185,
      r: 78,
      areas: [
        { color: "plaza", points: oval(880, 1185, 76, 62, 8) },
        { color: "stand", points: oval(880, 1185, 64, 50, 8) },
        { color: "pitch", points: box(880, 1185, 78, 50, 8) },
        { color: "pitchLine", points: box(880, 1185, 1.2, 50, 8) },
        { color: "pitchLine", points: oval(880, 1185, 9, 9, 8, 16) },
        { color: "pitch", points: oval(880, 1185, 7.8, 7.8, 8, 16) },
      ],
      blocks: [
        { x: 873.5, y: 1140, w: 92, d: 10, h: 12, turn: 8, color: "#dfe2e7", sideColor: "#aeb4bd" },
        { x: 886.5, y: 1230, w: 92, d: 10, h: 12, turn: 8, color: "#dfe2e7", sideColor: "#aeb4bd" },
        { x: 829, y: 1178, w: 10, d: 56, h: 9, turn: 8, color: "#dfe2e7", sideColor: "#aeb4bd" },
        { x: 931, y: 1192, w: 10, d: 56, h: 9, turn: 8, color: "#dfe2e7", sideColor: "#aeb4bd" },
      ],
    },
    {
      // The port: a quay with warehouses and stacks of containers.
      id: "port",
      x: 1955,
      y: 700,
      r: 80,
      areas: [
        { color: "quay", points: box(1958, 698, 124, 128, 0) },
        { color: "lot", points: box(1936, 739, 100, 30, 0) },
      ],
      blocks: [
        { x: 1976, y: 650, w: 56, d: 20, h: 10, color: "#9fb4c8", sideColor: "#7892aa" },
        { x: 1976, y: 676, w: 56, d: 20, h: 10, color: "#b9c7d4", sideColor: "#8ea1b3" },
        { x: 1976, y: 702, w: 56, d: 20, h: 10, color: "#9fb4c8", sideColor: "#7892aa" },
        { x: 1918, y: 690, w: 22, d: 30, h: 16, color: "#e7d7b7", sideColor: "#c2b08c" },
        { x: 1896, y: 730, w: 13, d: 5.5, h: 3, color: "#d9603f", sideColor: "#b3492d" },
        { x: 1912, y: 730, w: 13, d: 5.5, h: 3, color: "#3f7fb8", sideColor: "#2f6394" },
        { x: 1928, y: 730, w: 13, d: 5.5, h: 6, color: "#e9b54a", sideColor: "#c39233" },
        { x: 1944, y: 730, w: 13, d: 5.5, h: 3, color: "#5a9e6b", sideColor: "#447c52" },
        { x: 1960, y: 730, w: 13, d: 5.5, h: 3, color: "#d9603f", sideColor: "#b3492d" },
        { x: 1976, y: 730, w: 13, d: 5.5, h: 6, color: "#3f7fb8", sideColor: "#2f6394" },
        { x: 1896, y: 739, w: 13, d: 5.5, h: 6, color: "#e9b54a", sideColor: "#c39233" },
        { x: 1912, y: 739, w: 13, d: 5.5, h: 9, color: "#5a9e6b", sideColor: "#447c52" },
        { x: 1928, y: 739, w: 13, d: 5.5, h: 3, color: "#d9603f", sideColor: "#b3492d" },
        { x: 1944, y: 739, w: 13, d: 5.5, h: 6, color: "#3f7fb8", sideColor: "#2f6394" },
        { x: 1960, y: 739, w: 13, d: 5.5, h: 9, color: "#e9b54a", sideColor: "#c39233" },
        { x: 1976, y: 739, w: 13, d: 5.5, h: 3, color: "#5a9e6b", sideColor: "#447c52" },
        { x: 1896, y: 748, w: 13, d: 5.5, h: 3, color: "#d9603f", sideColor: "#b3492d" },
        { x: 1912, y: 748, w: 13, d: 5.5, h: 6, color: "#3f7fb8", sideColor: "#2f6394" },
        { x: 1928, y: 748, w: 13, d: 5.5, h: 3, color: "#e9b54a", sideColor: "#c39233" },
        { x: 1944, y: 748, w: 13, d: 5.5, h: 3, color: "#5a9e6b", sideColor: "#447c52" },
        { x: 1960, y: 748, w: 13, d: 5.5, h: 6, color: "#d9603f", sideColor: "#b3492d" },
        { x: 1976, y: 748, w: 13, d: 5.5, h: 3, color: "#3f7fb8", sideColor: "#2f6394" },
      ],
    },
    {
      // The lighthouse on the point.
      id: "lighthouse",
      x: 2072,
      y: 1476,
      r: 18,
      areas: [{ color: "plaza", points: oval(2072, 1476, 17, 17) }],
      blocks: [
        { x: 2072, y: 1484, w: 13, d: 10, h: 5, color: "#f6f2ea", sideColor: "#d3ccbe" },
        { x: 2072, y: 1471, w: 7, d: 7, h: 38, color: "#e0533d", sideColor: "#f6f2ea" },
      ],
    },
    {
      // The harbour tower on its plaza, the tallest thing in town.
      id: "tower",
      x: 1148,
      y: 722,
      r: 22,
      areas: [
        { color: "plaza", points: box(1148, 722, 42, 42, 4) },
        { color: "pitch", points: oval(1148, 738, 4, 4, 0, 14) },
      ],
      blocks: [
        { x: 1148, y: 716, w: 18, d: 18, h: 40, turn: 4, color: "#f0c868", sideColor: "#c9a244" },
        { x: 1129, y: 716, w: 14, d: 18, h: 14, turn: 4, color: "#fbf3df", sideColor: "#d8ccb0" },
      ],
    },
    {
      // The pavilion at the end of the pier.
      id: "pavilion",
      x: 1331,
      y: 1254,
      r: 0,
      blocks: [{ x: 1331, y: 1254, w: 15, d: 15, h: 6, turn: 11, color: "#f6f2ea", sideColor: "#d9703a" }],
    },
  ],
  rivers: [],
  lakes: [],
  hills: [],
  fields: [],
  jetties: [
    { from: [1826, 880], to: [1935, 880], width: 6, boats: 8 },
    { from: [1816, 915], to: [1935, 915], width: 6, boats: 8 },
    { from: [1808, 950], to: [1930, 950], width: 6, boats: 8 },
    { from: [1804, 985], to: [1925, 985], width: 6, boats: 8 },
    { from: [1806, 1020], to: [1920, 1020], width: 6, boats: 8 },
    { from: [1818, 1055], to: [1915, 1055], width: 6, boats: 6 },
    { from: [1310, 1150], to: [1330, 1250], width: 8, boats: 0 },
  ],
};

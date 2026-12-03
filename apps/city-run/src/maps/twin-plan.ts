// Twin Shores: two lands across a strait, drawn by hand. A highway sweeps
// in from the south-west, passes over a north-south highway in a four-leaf
// interchange, crosses the strait on a long bridge and swings round the far
// shore in one wide turn. A second road hops the strait over a small island
// on two shorter bridges. An invented layout; data and two small helpers.
import type { FrontageProfile } from "./frontage.js";
import { DOWNTOWN, MIDTOWN, SUBURB, harbourPalette } from "./harbour-plan.js";
import type { MapPlan, XY } from "./plan.js";
import type { StreetPlan } from "./road-net.js";
import { box, oval } from "./shapes.js";

const HIGHWAY = 16;
const MAIN = 10;
const SIDE = 7;
const RAMP = 6;
const LINE = "#f2b84b";

/** The middle of the interchange, and the directions of its two highways there. */
const HUB: XY = [700, 560];
const ALONG_A: XY = [0.924, -0.382];
const ALONG_B: XY = [0, 1];

function at(u: number, v: number): XY {
  return [
    Math.round((HUB[0] + ALONG_A[0] * u + ALONG_B[0] * v) * 10) / 10,
    Math.round((HUB[1] + ALONG_A[1] * u + ALONG_B[1] * v) * 10) / 10,
  ];
}

/**
 * The ramps of a four-leaf interchange: in each quarter between the two
 * highways a round leaf from one highway back to the other, close to the
 * crossing, and a long outer ramp further out.
 */
function interchange(): StreetPlan[] {
  const ramps: StreetPlan[] = [];
  const quarters: [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  quarters.forEach(([su, sv], k) => {
    ramps.push({
      id: `leaf-${k}`,
      kind: "side",
      width: RAMP,
      frontage: false,
      points: [at(50 * su, 0), at(108 * su, 24 * sv), at(124 * su, 84 * sv), at(84 * su, 124 * sv), at(24 * su, 108 * sv), at(0, 50 * sv)],
    });
    ramps.push({
      id: `ramp-${k}`,
      kind: "side",
      width: RAMP,
      frontage: false,
      points: [at(250 * su, 0), at(168 * su, 168 * sv), at(0, 250 * sv)],
    });
  });
  return ramps;
}

const VILLAS: FrontageProfile = { ...SUBURB, gap: [12, 24], skip: 0.25 };

export const twinPlan: MapPlan = {
  id: "twin",
  name: "Twin Shores",
  world: { width: 2600, height: 1700 },
  seed: 31,
  palette: {
    ...harbourPalette,
    ground: {
      ...harbourPalette.ground,
      bridge: "#eceae4",
      bridgeEdge: "#5d6b7c",
      bridgeShadow: "#1c6a7c",
      interchange: "#b9d8a2",
    },
  },
  beach: 14,
  builtLands: 3,
  towers: true,
  blockDetail: { windows: false, roofRim: false, shadow: true, outline: false, roadShapes: true, shading: true, roofs: true, facades: true, trees: true, hills: true },
  lands: [
    // The west shore: the old city.
    [
      [160, 420], [330, 230], [620, 170], [900, 210], [1110, 330], [1160, 520], [1120, 700], [1170, 880],
      [1130, 1080], [1010, 1300], [800, 1450], [540, 1480], [320, 1380], [190, 1150], [120, 880], [110, 620],
    ],
    // The east shore.
    [
      [1500, 430], [1560, 260], [1800, 170], [2100, 180], [2360, 300], [2470, 560], [2440, 860], [2480, 1100],
      [2380, 1350], [2140, 1490], [1860, 1470], [1640, 1330], [1530, 1090], [1560, 900], [1500, 700],
    ],
    // Midway island, in the strait.
    [
      [1248, 800], [1300, 742], [1382, 750], [1422, 830], [1392, 922], [1310, 950], [1254, 900],
    ],
    // Scenery.
    [
      [1290, 1240], [1345, 1215], [1390, 1255], [1370, 1320], [1305, 1315],
    ],
    [
      [1300, 210], [1350, 190], [1385, 230], [1355, 275], [1305, 262],
    ],
    [
      [2300, 1560], [2350, 1540], [2385, 1580], [2350, 1620], [2305, 1608],
    ],
  ],
  streets: [
    // Highway A: south-west to the interchange, over the strait, and round the east shore in one wide turn.
    {
      id: "hwa",
      kind: "main",
      width: HIGHWAY,
      frontage: false,
      centerLine: LINE,
      // It passes over highway B at the hub; the leaves and ramps carry the traffic between the two.
      over: ["hwb"],
      points: [[230, 1050], [330, 860], at(-250, 0), at(-125, 0), HUB, at(125, 0), at(250, 0), [1130, 512], [1330, 498], [1520, 482], [1760, 470], [1985, 560], [2120, 740], [2140, 960], [2035, 1150], [1830, 1232], [1645, 1182]],
    },
    // Highway B: north to south through the west shore.
    {
      id: "hwb",
      kind: "main",
      width: HIGHWAY,
      frontage: false,
      centerLine: LINE,
      points: [[660, 232], at(0, -250), at(0, -125), HUB, at(0, 125), at(0, 250), [640, 920], [560, 1100], [522, 1300], [560, 1436]],
    },
    ...interchange(),
    // The island road: from the west centre over Midway island to the east shore.
    {
      id: "hop",
      kind: "main",
      width: MAIN,
      centerLine: LINE,
      points: [at(0, 250), [850, 826], [1000, 860], [1140, 890], [1262, 862], [1330, 850], [1396, 842], [1512, 880], [1640, 930], [1800, 960], [1985, 962], [2140, 960]],
    },
    // West shore, main streets.
    { id: "w-cross", kind: "main", width: MAIN, points: [[330, 860], [480, 900], [640, 920], [820, 960], [1000, 1010], [1100, 1004]] },
    { id: "w-south", kind: "main", width: MAIN, points: [[820, 960], [800, 1150], [740, 1320], [650, 1430]] },
    { id: "w-bay", kind: "main", width: MAIN, points: [[560, 1100], [700, 1130], [800, 1150], [960, 1180], [1040, 1230]] },
    { id: "w-north", kind: "main", width: MAIN, points: [at(-250, 0), [370, 540], [410, 380], [550, 290], [660, 232]] },
    { id: "w-head", kind: "main", width: MAIN, points: [at(250, 0), [965, 380], [885, 285], [770, 245], [660, 232]] },
    // West shore, side streets.
    { id: "w1", kind: "side", width: SIDE, points: [[480, 900], [462, 1050], [522, 1300]] },
    { id: "w2", kind: "side", width: SIDE, points: [[640, 920], [700, 1130]] },
    { id: "w3", kind: "side", width: SIDE, points: [[1000, 860], [1000, 1010], [960, 1180]] },
    { id: "w4", kind: "side", width: SIDE, points: [[330, 860], [262, 1000], [300, 1180], [462, 1050]] },
    { id: "w5", kind: "side", width: SIDE, points: [[300, 1180], [400, 1330], [540, 1392], [740, 1320]] },
    { id: "w6", kind: "side", width: SIDE, points: [[850, 826], [820, 960]] },
    { id: "w7", kind: "side", width: SIDE, points: [[370, 540], [250, 560], [215, 700], [330, 860]] },
    { id: "w8", kind: "side", width: SIDE, points: [[965, 380], [1060, 420], [1080, 512]] },
    { id: "w9", kind: "side", width: SIDE, points: [[800, 1150], [900, 1300], [800, 1400]] },
    { id: "w10", kind: "side", width: SIDE, points: [[920, 830], [930, 700], [1060, 660], [1080, 512]] },
    // East shore: a ring road along the coast, a spine, and streets between.
    {
      id: "e-ring",
      kind: "main",
      width: MAIN,
      points: [[1540, 470], [1592, 350], [1800, 300], [2050, 320], [2280, 420], [2380, 600], [2362, 860], [2380, 1100], [2300, 1300], [2120, 1400], [1900, 1390], [1705, 1290], [1645, 1182]],
    },
    { id: "e-spine", kind: "main", width: MAIN, points: [[1760, 470], [1780, 640], [1800, 960], [1830, 1232]] },
    { id: "e1", kind: "side", width: SIDE, points: [[1780, 640], [1985, 560]] },
    { id: "e2", kind: "side", width: SIDE, points: [[1780, 640], [1640, 700], [1580, 800], [1640, 930]] },
    { id: "e3", kind: "side", width: SIDE, points: [[1985, 962], [2000, 1060], [2035, 1150]] },
    { id: "e4", kind: "side", width: SIDE, points: [[2120, 740], [2368, 722]] },
    { id: "e5", kind: "side", width: SIDE, points: [[2140, 960], [2366, 962]] },
    { id: "e6", kind: "side", width: SIDE, points: [[1830, 1232], [1900, 1390]] },
    { id: "e7", kind: "side", width: SIDE, points: [[2050, 320], [2020, 440], [1985, 560]] },
    { id: "e8", kind: "side", width: SIDE, points: [[1640, 930], [1652, 1060], [1645, 1182]] },
    { id: "e9", kind: "side", width: SIDE, points: [[2035, 1150], [2200, 1180], [2300, 1300]] },
    { id: "e10", kind: "side", width: SIDE, points: [[1800, 300], [1790, 380], [1760, 470]] },
    // Midway island: a small loop off the island road.
    { id: "mid", kind: "side", width: SIDE, points: [[1330, 850], [1300, 800], [1345, 775], [1396, 842]] },
  ],
  places: [
    { id: "depot", name: "Depot Yard", category: "depot", x: 830, y: 975 },
    { id: "strait-market", name: "Strait Market", category: "shop", x: 720, y: 1140 },
    { id: "old-quay-cafe", name: "Old Quay Cafe", category: "food", x: 1050, y: 1010 },
    { id: "west-hall", name: "West Hall", category: "civic", x: 560, y: 915 },
    { id: "north-head", name: "North Head", category: "park", x: 870, y: 270 },
    { id: "pine-flats", name: "Pine Flats", category: "park", x: 250, y: 620 },
    { id: "southgate-store", name: "Southgate Store", category: "shop", x: 420, y: 1340 },
    { id: "bayside-diner", name: "Bayside Diner", category: "food", x: 1000, y: 1200 },
    { id: "midway", name: "Midway", category: "park", x: 1345, y: 790 },
    { id: "east-landing", name: "East Landing", category: "civic", x: 1720, y: 930 },
    { id: "ring-market", name: "Ring Market", category: "shop", x: 1800, y: 800 },
    { id: "far-shore-cafe", name: "Far Shore Cafe", category: "food", x: 2350, y: 740 },
    { id: "kestrel-hall", name: "Kestrel Hall", category: "civic", x: 2040, y: 400 },
    { id: "sandy-end", name: "Sandy End", category: "park", x: 2110, y: 1390 },
    { id: "eastgate-store", name: "Eastgate Store", category: "shop", x: 2210, y: 1190 },
    { id: "bridge-view", name: "Bridge View", category: "food", x: 1600, y: 360 },
  ],
  districts: [
    { x: 760, y: 1020, r: 210, profile: DOWNTOWN, paved: true },
    { x: 760, y: 1000, r: 400, profile: MIDTOWN },
    { x: 1840, y: 860, r: 230, profile: MIDTOWN, paved: true },
    { x: 1300, y: 850, r: 4000, profile: VILLAS },
  ],
  parks: [
    { id: "quay-green", x: 905, y: 1085, r: 30 },
    { id: "ring-green", x: 1900, y: 760, r: 34 },
    { id: "midway-green", x: 1340, y: 880, r: 24 },
  ],
  woods: [
    { id: "pine-flats", x: 290, y: 690, r: 56 },
    { id: "head-wood", x: 990, y: 300, r: 40 },
    { id: "south-wood", x: 900, y: 1370, r: 36 },
    { id: "east-wood", x: 2230, y: 560, r: 60 },
    { id: "far-wood", x: 2180, y: 1290, r: 40 },
    { id: "landing-wood", x: 1650, y: 560, r: 44 },
  ],
  trees: 160,
  rivers: [],
  lakes: [],
  hills: [],
  fields: [],
  beaches: [
    { id: "west-beach", x: 250, y: 1230, r: 70 },
    { id: "sandy-end", x: 2150, y: 1460, r: 80 },
    { id: "north-beach", x: 500, y: 220, r: 60 },
  ],
  shoals: [
    { id: "strait-bank", x: 1330, y: 1090, r: 26 },
    { id: "north-bank", x: 1320, y: 360, r: 22 },
    { id: "far-bank", x: 2540, y: 800, r: 22 },
  ],
  landmarks: [
    {
      // The interchange stands on its own green; nothing is built inside it.
      id: "interchange",
      x: HUB[0],
      y: HUB[1],
      r: 232,
      areas: [{ color: "interchange", points: oval(HUB[0], HUB[1], 236, 236, 0, 40) }],
    },
    {
      // The ferry sheds at the east landing.
      id: "sheds",
      x: 1560,
      y: 1000,
      r: 34,
      areas: [{ color: "quay", points: box(1562, 1000, 56, 74, 6) }],
      blocks: [
        { x: 1556, y: 980, w: 40, d: 18, h: 9, turn: 6, color: "#9fb4c8", sideColor: "#7892aa" },
        { x: 1560, y: 1006, w: 40, d: 18, h: 9, turn: 6, color: "#b9c7d4", sideColor: "#8ea1b3" },
        { x: 1568, y: 1028, w: 13, d: 5.5, h: 6, turn: 6, color: "#d9603f", sideColor: "#b3492d" },
        { x: 1552, y: 1028, w: 13, d: 5.5, h: 3, turn: 6, color: "#3f7fb8", sideColor: "#2f6394" },
      ],
    },
  ],
  jetties: [
    { from: [1128, 1100], to: [1210, 1112], width: 6, boats: 6 },
    { from: [1118, 1140], to: [1200, 1154], width: 6, boats: 6 },
    { from: [1100, 1180], to: [1185, 1196], width: 6, boats: 6 },
    { from: [1534, 1040], to: [1470, 1046], width: 7, boats: 2 },
  ],
};

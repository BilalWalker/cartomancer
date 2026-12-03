// Highmoor valley: countryside drawn by hand. Three hill massifs along the
// north with a pass between two of them, a river that winds from the pass
// down to a lake, large woods, fields, one main road, lanes, winding trails
// and four small settlements. An invented layout; data only.
import { palette as basePalette, type Palette } from "../palette.js";
import type { FrontageProfile } from "./frontage.js";
import { PLAN_GROUND } from "./harbour-plan.js";
import type { MapPlan } from "./plan.js";
import { box } from "./shapes.js";

const MAIN = 9;
const LANE = 6;
const TRAIL = 4;

const VILLAGE: FrontageProfile = {
  lot: [15, 22],
  depth: [12, 17],
  height: [5, 9],
  gap: [8, 18],
  setback: 4,
  skip: 0.15,
  split: 0.1,
  houses: true,
  colors: [
    ["#f6e3c5", "#d2b98f"],
    ["#f2b79a", "#cc8d70"],
    ["#e9866a", "#c2634a"],
  ],
};

// A few cottages along the road, far apart, in stone, white and the village tones.
const HAMLET: FrontageProfile = {
  lot: [13, 19],
  depth: [10, 14],
  height: [4, 7],
  gap: [12, 26],
  setback: 5,
  skip: 0.25,
  split: 0.05,
  houses: true,
  colors: [
    ["#e8e2d4", "#bdb4a2"],
    ["#f7f3ea", "#cfc6b4"],
    ["#f2b79a", "#cc8d70"],
    ["#d9a48a", "#b27a60"],
  ],
};

const MARKET: FrontageProfile = {
  lot: [18, 28],
  depth: [15, 20],
  height: [8, 14],
  gap: [3, 8],
  setback: 3,
  skip: 0.08,
  split: 0.3,
  colors: [
    ["#f29a6b", "#cf6f45"],
    ["#f3c98b", "#cfa262"],
  ],
};

const GRASS = "#cfe3b0";

export const countryPalette: Palette = {
  ...basePalette,
  colors: {
    ...basePalette.colors,
    // The ground is meadow, so the land runs on past the ground picture.
    ground: GRASS,
    "road.main": "#fbe6b0",
    "road.side": "#f6efdc",
    "road.footpath": "#e2cf9f",
    roadOutline: "#b9b199",
    raisedBlockTop: "#f29a6b",
    raisedBlockSide: "#cf6f45",
    raisedBlockShadow: "#1c2f3838",
    prop: "#6fa860",
    placeLabelBackground: "#ffffff",
    // Faint: the ground picture draws the water and the hills in full.
    "blockedArea.water": "#4fb0c400",
    "blockedArea.mountain": "#9b948400",
  },
  ground: {
    ...basePalette.ground,
    ...PLAN_GROUND,
    grass: GRASS,
    wood: "#7fb56c",
    woodLight: "#8fc27c",
    woodDark: "#6fa860",
    verge: "#bcd3a0",
    sidewalk: "#d9d3bf",
    yard: "#bfdc9c",
    yardAlt: "#c7e0a6",
    pad: "#e6e1cf",
    lot: "#b9b199",
    lotLine: "#e6e1cf",
    orchard: "#b6d98f",
    campGround: "#d8cf9c",
    paved: "#e6e1cf",
    fieldA: "#e8dc8e",
    fieldB: "#c4dd94",
    farmyard: "#d9cfb2",
    wheat: "#e9d68a",
    wheatRows: "#d6c071",
    greenCrop: "#b9d68a",
    greenCropRows: "#9fc272",
    ploughed: "#c9a57e",
    ploughedRows: "#b38d66",
    pasture: "#c8df9e",
    barley: "#e2cf7c",
    barleyRows: "#cdb764",
    beans: "#a9cf86",
    beansRows: "#8fb96e",
    rockFoot: "#a9b08f",
    rock: "#b3a98f",
    rockLight: "#c6bda6",
    rockPale: "#dad3c2",
    snow: "#f6f4ee",
    water: "#4fb0c4",
    bank: "#e9dba6",
    park: "#a9d391",
    parkPath: "#e9f1dc",
    pier: "#8a6b4c",
    pierEdge: "#5c4630",
    boat: "#ffffff",
    boatAlt: "#f29a6b",
  },
};

export const countryPlan: MapPlan = {
  id: "country",
  name: "Highmoor valley",
  world: { width: 2200, height: 1600 },
  seed: 23,
  palette: countryPalette,
  beach: 0,
  blockDetail: { windows: false, roofRim: false, shadow: true, outline: false, roadShapes: true, shading: true, roofs: true, facades: true, trees: true, hills: true },
  lands: [],
  streets: [
    // The valley road, west to east through Millbrook and Highmoor.
    { id: "valley", name: "Valley Road", kind: "main", width: MAIN, centerLine: "#f2b84b", points: [[60, 950], [300, 930], [560, 860], [800, 760], [1000, 700], [1200, 690], [1450, 640], [1700, 620], [1950, 560], [2140, 500]] },
    // South from Millbrook to Lakeside.
    { id: "south", kind: "main", width: MAIN, points: [[1000, 700], [960, 900], [1000, 1100], [1100, 1260], [1180, 1380]] },
    // Lanes.
    { id: "pass", kind: "side", width: LANE, points: [[1450, 640], [1500, 480], [1480, 300], [1520, 150]] },
    { id: "east-lane", kind: "side", width: LANE, points: [[1100, 1260], [1250, 1200], [1400, 1190], [1600, 1150], [1800, 1050], [1850, 900], [1780, 760], [1700, 620]] },
    { id: "west-lane", kind: "side", width: LANE, points: [[300, 930], [330, 1010], [350, 1080], [420, 1180], [560, 1300], [760, 1380], [1000, 1400], [1180, 1380]] },
    // Village streets.
    { id: "mill-1", kind: "side", width: LANE, points: [[800, 760], [880, 650], [1000, 620], [1045, 698]] },
    { id: "mill-2", kind: "side", width: LANE, points: [[962, 880], [900, 800], [930, 730]] },
    { id: "moor-1", kind: "side", width: LANE, points: [[1700, 620], [1660, 520], [1760, 480], [1822, 590]] },
    { id: "pine-1", kind: "side", width: LANE, points: [[350, 1080], [280, 1120], [300, 1200], [420, 1180]] },
    { id: "lake-1", kind: "side", width: LANE, points: [[1180, 1380], [1200, 1460], [1100, 1480], [1060, 1396]] },
    // Trails: along the foothills, through the west wood, through the east wood to the lake.
    { id: "foothill", kind: "footpath", width: TRAIL, points: [[560, 860], [610, 720], [560, 600], [640, 500], [780, 470], [860, 430], [1000, 470], [1200, 470], [1320, 560], [1450, 640]] },
    { id: "west-trail", kind: "footpath", width: TRAIL, points: [[350, 1080], [250, 960], [200, 800], [330, 700], [480, 740], [560, 860]] },
    { id: "east-trail", kind: "footpath", width: TRAIL, points: [[1850, 900], [1960, 1000], [2000, 1150], [1880, 1260], [1740, 1290], [1690, 1330]] },
  ],
  places: [
    { id: "depot", name: "Millbrook Yard", category: "depot", x: 990, y: 720 },
    { id: "old-mill", name: "Old Mill", category: "shop", x: 1080, y: 680 },
    { id: "highmoor-inn", name: "Highmoor Inn", category: "food", x: 1730, y: 600 },
    { id: "stone-pass", name: "Stone Pass", category: "park", x: 1500, y: 200 },
    { id: "pinegate-sawmill", name: "Pinegate Sawmill", category: "shop", x: 330, y: 1150 },
    { id: "lakeside-store", name: "Lakeside Store", category: "shop", x: 1120, y: 1470 },
    { id: "heron-lake", name: "Heron Lake", category: "park", x: 1720, y: 1310 },
    { id: "foothill-view", name: "Foothill View", category: "park", x: 640, y: 520 },
    { id: "east-wood-camp", name: "East Wood Camp", category: "park", x: 1980, y: 1010 },
    { id: "bridge-farm", name: "Bridge Farm", category: "food", x: 1470, y: 1160 },
    { id: "fern-hollow", name: "Fern Hollow", category: "park", x: 215, y: 820 },
    { id: "highmoor-chapel", name: "Highmoor Chapel", category: "civic", x: 1700, y: 500 },
    { id: "westgate-farm", name: "Westgate Farm", category: "food", x: 180, y: 960 },
    { id: "millbrook-hall", name: "Millbrook Hall", category: "civic", x: 930, y: 640 },
  ],
  districts: [
    { x: 1000, y: 700, r: 70, profile: MARKET, paved: true },
    { x: 960, y: 740, r: 190, profile: VILLAGE },
    { x: 1730, y: 570, r: 150, profile: VILLAGE },
    { x: 340, y: 1130, r: 120, profile: VILLAGE },
    { x: 1150, y: 1420, r: 120, profile: VILLAGE },
    { x: 1450, y: 1180, r: 60, profile: VILLAGE },
    { x: 160, y: 950, r: 60, profile: VILLAGE },
    // Hamlets on the long empty stretches: the valley road west of Millbrook and on to
    // Highmoor, the south road, the west and east lanes, and the pass.
    { x: 600, y: 845, r: 60, profile: HAMLET },
    { x: 1320, y: 668, r: 60, profile: HAMLET },
    { x: 985, y: 1090, r: 60, profile: HAMLET },
    { x: 760, y: 1378, r: 60, profile: HAMLET },
    { x: 1815, y: 830, r: 70, profile: HAMLET },
    { x: 1492, y: 410, r: 50, profile: HAMLET },
  ],
  parks: [{ id: "green", x: 950, y: 690, r: 20 }],
  woods: [
    { id: "west-wood", x: 330, y: 800, r: 170 },
    { id: "pine-wood", x: 620, y: 1200, r: 150 },
    { id: "east-wood", x: 1930, y: 1020, r: 190 },
    { id: "south-wood", x: 860, y: 1500, r: 80 },
    { id: "foot-wood", x: 760, y: 560, r: 60 },
    { id: "pass-wood", x: 1390, y: 420, r: 55 },
    { id: "far-wood", x: 2080, y: 700, r: 80 },
    { id: "lake-wood", x: 1560, y: 1250, r: 60 },
  ],
  trees: 1200,
  openTrees: { spacing: 13, gaps: 0.35, lone: 140 },
  // Wheat, a green crop, ploughed earth, pasture, then the same again with other tones.
  farmyards: {
    every: 2,
    barn: { roof: "#7d6656", walls: "#b4553f" },
    shed: { roof: "#8f9396", walls: "#c9c4b8" },
    store: { roof: "#aeb3b5", walls: "#dcdad2" },
  },
  crops: [
    { color: "wheat", rows: "wheatRows" },
    { color: "greenCrop", rows: "greenCropRows" },
    { color: "ploughed", rows: "ploughedRows" },
    { color: "pasture" },
    { color: "barley", rows: "barleyRows" },
    { color: "beans", rows: "beansRows" },
  ],
  rivers: [
    { id: "river", width: 20, points: [[1440, 40], [1420, 300], [1300, 520], [1120, 640], [1060, 820], [1180, 1000], [1320, 1120], [1380, 1290], [1420, 1380]] },
  ],
  lakes: [
    { id: "lake", points: [[1310, 1350], [1450, 1310], [1610, 1350], [1650, 1460], [1500, 1540], [1340, 1490]] },
    { id: "tarn", points: [[735, 235], [795, 212], [832, 258], [796, 312], [738, 292]] },
  ],
  landmarks: [
    {
      // An orchard east of Millbrook: rows of trees on their own ground.
      id: "orchard",
      x: 1320,
      y: 760,
      r: 0,
      areas: [{ color: "orchard", points: box(1320, 760, 178, 108, -10) }],
      trees: [
        { from: [1244, 738], to: [1386, 713], count: 9, size: 9 },
        { from: [1248, 760], to: [1390, 735], count: 9, size: 9 },
        { from: [1252, 782], to: [1394, 757], count: 9, size: 9 },
        { from: [1256, 804], to: [1398, 779], count: 9, size: 9 },
      ],
    },
    {
      // Bridge Farm: a red barn, a silo and a shed.
      id: "barn",
      x: 1530,
      y: 1128,
      r: 30,
      areas: [{ color: "campGround", points: box(1530, 1128, 62, 44, -12) }],
      blocks: [
        { x: 1524, y: 1126, w: 30, d: 17, h: 11, turn: -12, color: "#d2573f", sideColor: "#a8402c" },
        { x: 1549, y: 1116, w: 8, d: 8, h: 18, turn: -12, color: "#d6dbe0", sideColor: "#a9b1ba" },
        { x: 1545, y: 1139, w: 14, d: 10, h: 5, turn: -12, color: "#e6d3a8", sideColor: "#c0aa7c" },
      ],
    },
    {
      // East Wood Camp: a clearing with tents.
      id: "camp",
      x: 2010,
      y: 1050,
      r: 0,
      areas: [{ color: "campGround", points: box(2010, 1050, 64, 48, 20) }],
      blocks: [
        { x: 1992, y: 1040, w: 8, d: 7, h: 4, turn: 20, color: "#e9b54a", sideColor: "#c39233" },
        { x: 2006, y: 1046, w: 8, d: 7, h: 4, turn: 20, color: "#d9603f", sideColor: "#b3492d" },
        { x: 2020, y: 1052, w: 8, d: 7, h: 4, turn: 20, color: "#3f7fb8", sideColor: "#2f6394" },
        { x: 2002, y: 1062, w: 8, d: 7, h: 4, turn: 20, color: "#5a9e6b", sideColor: "#447c52" },
        { x: 2018, y: 1066, w: 8, d: 7, h: 4, turn: 20, color: "#e9b54a", sideColor: "#c39233" },
      ],
    },
    {
      // The lookout at the top of the pass.
      id: "lookout",
      x: 1545,
      y: 150,
      r: 0,
      blocks: [{ x: 1545, y: 150, w: 8, d: 8, h: 20, color: "#d6dbe0", sideColor: "#a9b1ba" }],
    },
  ],
  hills: [
    { id: "west-fell", points: [[150, 140], [420, 80], [640, 160], [690, 320], [520, 410], [260, 400], [120, 280]] },
    { id: "mid-fell", points: [[900, 130], [1100, 60], [1270, 140], [1290, 290], [1160, 390], [960, 370], [860, 250]] },
    { id: "east-fell", points: [[1620, 150], [1850, 80], [2080, 170], [2120, 360], [1960, 450], [1740, 400], [1600, 300]] },
  ],
  fields: [
    { x: 700, y: 650, w: 150, h: 90, turn: -22 },
    { x: 1180, y: 590, w: 130, h: 80, turn: 8 },
    { x: 1320, y: 760, w: 170, h: 100, turn: -10 },
    { x: 820, y: 900, w: 140, h: 110, turn: 12 },
    { x: 1130, y: 1130, w: 120, h: 90, turn: 40 },
    { x: 1560, y: 760, w: 160, h: 110, turn: 6 },
    { x: 1620, y: 980, w: 150, h: 100, turn: -18 },
    { x: 1900, y: 660, w: 130, h: 90, turn: -14 },
    { x: 150, y: 1100, w: 140, h: 110, turn: 10 },
    { x: 470, y: 1010, w: 120, h: 80, turn: -30 },
    { x: 960, y: 1290, w: 150, h: 100, turn: 20 },
    { x: 1300, y: 1010, w: 110, h: 70, turn: 44 },
    { x: 430, y: 560, w: 130, h: 90, turn: 16 },
  ],
  jetties: [{ from: [1296, 1420], to: [1368, 1428], width: 5, boats: 3 }],
};

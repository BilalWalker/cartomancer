// Kingsmere: a large, dense city on a south coast, made of whole districts.
// Avenues cut the land into five quarters; each quarter is a grid of streets
// at its own angle, so the grids meet at the avenues as the quarters of a
// grown city do. A round district of rings and spokes stands in the west, a
// round plaza in the south, a park with a ring road in the east. Every block
// the streets enclose is cut into lots and built on. An invented layout:
// a few numbers for each district, and the generators of the kit.
import type { FrontageProfile } from "./frontage.js";
import { DOWNTOWN, MIDTOWN, SUBURB, harbourPalette } from "./harbour-plan.js";
import type { MapPlan, XY } from "./plan.js";
import type { StreetPlan } from "./road-net.js";
import { gridStreets, ringStreets } from "./street-patterns.js";

const AVENUE = 12;
const MAIN = 9;
const SIDE = 6;
const LINE = "#f2b84b";

/** The corners where the avenues meet. */
const NW: XY = [200, 200];
const N1: XY = [900, 190];
const N2: XY = [1650, 170];
const NE: XY = [2200, 230];
const W: XY = [200, 820];
const M1: XY = [900, 820];
const M2: XY = [1700, 770];
const SW: XY = [270, 1330];
const S1: XY = [1000, 1330];
const S2: XY = [1400, 1240];
const S3: XY = [1700, 1290];
const SE: XY = [2200, 1260];

/** The round district in the west, the plaza in the south and the park in the east. */
const ROUND = { x: 550, y: 510, r: 240 };
const PLAZA = { x: 1330, y: 1020, r: 150 };
const PARK = { x: 1950, y: 620, r: 105 };

/**
 * An avenue through its corners, with points between them, so the smoothed
 * street keeps to the straight line from corner to corner.
 */
function avenue(id: string, name: string, corners: readonly XY[]): StreetPlan {
  const points: XY[] = [];
  for (let i = 0; i + 1 < corners.length; i += 1) {
    const a = corners[i] as XY;
    const b = corners[i + 1] as XY;
    const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 110));
    for (let k = 0; k < steps; k += 1) {
      points.push([Math.round(a[0] + ((b[0] - a[0]) * k) / steps), Math.round(a[1] + ((b[1] - a[1]) * k) / steps)]);
    }
  }
  points.push(corners[corners.length - 1] as XY);
  return { id, name, kind: "main", width: AVENUE, centerLine: LINE, points };
}

/** Tall and close in the middle of the city. */
const CORE: FrontageProfile = { ...DOWNTOWN, lot: [20, 30], depth: [22, 30], height: [16, 40], gap: [1.5, 3], setback: 2.5, skip: 0.03 };
/** The quarters round it: lower, a little looser. */
const TOWN: FrontageProfile = { ...MIDTOWN, lot: [17, 25], depth: [18, 26], height: [7, 16], gap: [2, 4], setback: 3, skip: 0.06 };
/** The rim: houses with gardens between them. */
const RIM: FrontageProfile = { ...SUBURB, lot: [15, 21], depth: [15, 20], height: [5, 8], gap: [4, 7], setback: 3.5, skip: 0.12 };

export const kingsmerePlan: MapPlan = {
  id: "kingsmere",
  name: "Kingsmere",
  world: { width: 2400, height: 1700 },
  seed: 47,
  fill: "blocks",
  palette: harbourPalette,
  beach: 14,
  towers: true,
  blockDetail: { windows: false, roofRim: false, shadow: true, outline: false, roadShapes: true, shading: true, roofs: true, facades: true, trees: true, hills: true },
  lands: [
    // The coast: headlands and shallow bays all round, a deeper bay south of the plaza.
    [
      [70, 260], [160, 120], [360, 60], [620, 110], [860, 70], [1120, 50], [1380, 95], [1640, 55],
      [1900, 40], [2150, 90], [2300, 180], [2370, 360], [2330, 560], [2390, 760], [2350, 960],
      [2400, 1160], [2330, 1380], [2180, 1490], [1980, 1470], [1850, 1530], [1700, 1420], [1570, 1335],
      [1420, 1330], [1290, 1420], [1150, 1500], [960, 1470], [820, 1530], [640, 1480], [460, 1540],
      [280, 1490], [130, 1360], [60, 1140], [110, 940], [40, 740], [100, 520],
    ],
    // Scenery off the coast.
    [
      [1380, 1520], [1440, 1500], [1480, 1545], [1445, 1590], [1385, 1578],
    ],
    [
      [640, 1590], [700, 1575], [730, 1615], [690, 1650], [640, 1635],
    ],
    [
      [2290, 1560], [2350, 1540], [2390, 1585], [2350, 1630], [2295, 1615],
    ],
    [
      [1960, 1590], [2005, 1575], [2030, 1610], [1995, 1640], [1958, 1625],
    ],
  ],
  streets: [
    // The avenues: three across, four down. Every grid ends on them.
    avenue("north", "Northgate Avenue", [NW, N1, N2, NE]),
    avenue("middle", "Kingsway", [W, M1, M2]),
    avenue("south", "Shore Avenue", [SW, S1, S2, S3, SE]),
    avenue("west", "Westwall Avenue", [NW, W, SW]),
    avenue("second", "Chandler Avenue", [N1, M1, S1]),
    avenue("third", "Meridian Avenue", [N2, M2, S3]),
    avenue("east", "Eastwall Avenue", [NE, SE]),
    // The west quarter: a square grid round the round district.
    ...gridStreets({ id: "wq", within: [NW, N1, M1, W], holes: [ROUND], angleDegrees: 0, spacing: [86, 104], width: SIDE }),
    ...ringStreets({
      id: "rd",
      centre: [ROUND.x, ROUND.y],
      radii: [46, 104, 168, ROUND.r],
      spokes: 8,
      extraSpokes: 1,
      turnDegrees: 11,
      width: SIDE,
      outerWidth: MAIN,
    }),
    // The north quarter: turned a little, long blocks.
    ...gridStreets({ id: "nq", within: [N1, N2, M2, M1], angleDegrees: 14, spacing: [92, 120], width: SIDE, mainEvery: 3, mainWidth: MAIN }),
    // The east quarter: turned the other way, with the park in it.
    ...gridStreets({ id: "eq", within: [N2, NE, SE, S3, M2], holes: [PARK], angleDegrees: -9, spacing: [96, 110], width: SIDE, mainEvery: 4, mainWidth: MAIN }),
    ...ringStreets({ id: "pk", centre: [PARK.x, PARK.y], radii: [PARK.r], spokes: 0, width: MAIN }),
    // The south-west quarter: turned a good way, down to the shore.
    ...gridStreets({ id: "sq", within: [W, M1, S1, SW], angleDegrees: 33, spacing: [88, 100], width: SIDE }),
    // The centre: a close grid round the plaza.
    ...gridStreets({ id: "cq", within: [M1, M2, S3, S2, S1], holes: [PLAZA], angleDegrees: -3, spacing: [74, 82], width: SIDE, mainEvery: 3, mainWidth: MAIN }),
    ...ringStreets({
      id: "pz",
      centre: [PLAZA.x, PLAZA.y],
      radii: [38, 92, PLAZA.r],
      spokes: 6,
      extraSpokes: 1,
      turnDegrees: 30,
      width: SIDE,
      outerWidth: MAIN,
    }),
    // Two streets along the shore, south of Shore Avenue. Each leaves the avenue at one corner and comes back to it at the next.
    { id: "quay", name: "Long Quay", kind: "side", width: SIDE, points: [SW, [330, 1410], [600, 1425], [860, 1405], [1040, 1400], S1] },
    { id: "head", name: "Fishers Row", kind: "side", width: SIDE, points: [S3, [1760, 1340], [1930, 1385], [2100, 1400], [2200, 1340], SE] },
  ],
  places: [
    { id: "depot", name: "Depot Yard", category: "depot", x: 1180, y: 830 },
    { id: "plaza-hall", name: "Kingsmere Hall", category: "civic", x: 1330, y: 1020 },
    { id: "plaza-market", name: "Plaza Market", category: "shop", x: 1480, y: 1130 },
    { id: "quay-cafe", name: "Long Quay Cafe", category: "food", x: 700, y: 1405 },
    { id: "round-court", name: "Round Court", category: "civic", x: 550, y: 510 },
    { id: "ring-bakery", name: "Ring Bakery", category: "food", x: 700, y: 400 },
    { id: "westwall-store", name: "Westwall Store", category: "shop", x: 290, y: 700 },
    { id: "northgate-store", name: "Northgate Store", category: "shop", x: 1240, y: 260 },
    { id: "meridian-diner", name: "Meridian Diner", category: "food", x: 1640, y: 520 },
    { id: "kings-park", name: "Kings Park", category: "park", x: 1950, y: 620 },
    { id: "eastwall-post", name: "Eastwall Post", category: "civic", x: 2120, y: 980 },
    { id: "fishers-kitchen", name: "Fishers Kitchen", category: "food", x: 2010, y: 1380 },
    { id: "chandler-library", name: "Chandler Library", category: "civic", x: 980, y: 560 },
    { id: "weavers-market", name: "Weavers Market", category: "shop", x: 560, y: 1080 },
    { id: "shore-green", name: "Shore Green", category: "park", x: 1190, y: 1380 },
    { id: "lantern-works", name: "Lantern Works", category: "shop", x: 1900, y: 1120 },
  ],
  districts: [
    { x: PLAZA.x, y: PLAZA.y, r: 330, profile: CORE, paved: true },
    { x: ROUND.x, y: ROUND.y, r: ROUND.r + 10, profile: TOWN, paved: true },
    { x: 1250, y: 760, r: 760, profile: TOWN },
    { x: 1200, y: 800, r: 4000, profile: RIM },
  ],
  parks: [
    { id: "kings-park", x: PARK.x, y: PARK.y, r: PARK.r - 12 },
    { id: "round-court", x: ROUND.x, y: ROUND.y, r: 36 },
    { id: "plaza-green", x: PLAZA.x, y: PLAZA.y, r: 30 },
    { id: "shore-green", x: 1190, y: 1390, r: 40 },
  ],
  woods: [
    { id: "north-wood", x: 420, y: 140, r: 40 },
    { id: "east-wood", x: 2280, y: 760, r: 34 },
    { id: "west-wood", x: 140, y: 1100, r: 36 },
  ],
  trees: 150,
  rivers: [],
  lakes: [],
  hills: [],
  fields: [],
  beaches: [
    { id: "shore-beach", x: 900, y: 1470, r: 80 },
    { id: "bay-beach", x: 1500, y: 1340, r: 60 },
  ],
  jetties: [],
};

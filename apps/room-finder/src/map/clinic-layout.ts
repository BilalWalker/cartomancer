// Data for the invented clinic: one floor, about 800 by 600 world units.
// A ring corridor with a cross in the middle, so there are several loops.
// One wall area crosses the east corridor between the two east corners.
import type {
  BackgroundPictureData,
  BlockedAreaData,
  NodeData,
  PlaceData,
  PropData,
  RoadData,
} from "@kit/index.js";

export interface ClinicLayout {
  nodes: NodeData[];
  roads: RoadData[];
  places: PlaceData[];
  blockedAreas: BlockedAreaData[];
  props: PropData[];
  backgroundPicture?: BackgroundPictureData;
}

export const WORLD_WIDTH = 800;
export const WORLD_HEIGHT = 600;
export const CORRIDOR_WIDTH = 6;

/** The id of the Room where a visitor comes in. */
export const ENTRANCE_ID = "entrance";

/** The reference of the floor plan picture in the map file. */
export const FLOOR_PLAN_REF = "clinic-floor-plan";

const NODES: NodeData[] = [
  { id: "nw", x: 100, y: 100 },
  { id: "n", x: 400, y: 100 },
  { id: "ne", x: 700, y: 100 },
  { id: "e", x: 700, y: 300 },
  { id: "se", x: 700, y: 500 },
  { id: "s", x: 400, y: 500 },
  { id: "sw", x: 100, y: 500 },
  { id: "w", x: 100, y: 300 },
  { id: "c", x: 400, y: 300 },
  { id: "door", x: 400, y: 560 },
];

/** Pairs of node ids; each pair becomes one corridor. */
const LINKS: [string, string][] = [
  ["nw", "n"],
  ["n", "ne"],
  ["ne", "e"],
  ["e", "se"],
  ["se", "s"],
  ["s", "sw"],
  ["sw", "w"],
  ["w", "nw"],
  ["n", "c"],
  ["c", "s"],
  ["w", "c"],
  ["c", "e"],
  ["s", "door"],
];

const ROADS: RoadData[] = LINKS.map(([from, to]) => ({
  id: `c-${from}-${to}`,
  fromNodeId: from,
  toNodeId: to,
  width: CORRIDOR_WIDTH,
  kind: "corridor",
}));

function room(id: string, name: string, category: string, x: number, y: number): PlaceData {
  return { id, name, category, x, y };
}

const PLACES: PlaceData[] = [
  room(ENTRANCE_ID, "Entrance", "service", 400, 560),
  room("reception", "Reception", "service", 370, 530),
  room("waiting-north", "North Waiting Area", "waiting", 130, 70),
  room("exam-1", "Exam Room 1", "exam", 230, 70),
  room("exam-2", "Exam Room 2", "exam", 330, 70),
  room("exam-3", "Exam Room 3", "exam", 470, 70),
  room("exam-4", "Exam Room 4", "exam", 570, 70),
  room("office-director", "Director Office", "office", 670, 70),
  room("exam-5", "Exam Room 5", "exam", 150, 530),
  room("exam-6", "Exam Room 6", "exam", 250, 530),
  room("waiting-south", "South Waiting Area", "waiting", 550, 530),
  room("pharmacy", "Pharmacy", "service", 650, 530),
  room("laboratory", "Laboratory", "service", 200, 270),
  room("office-billing", "Billing Office", "office", 300, 330),
  room("office-records", "Records Office", "office", 500, 270),
  room("radiology", "Radiology", "service", 600, 330),
  room("office-nurses", "Nurses Station", "office", 370, 200),
  room("restroom-north", "Restroom North", "facilities", 430, 200),
  room("supply-room", "Supply Room", "facilities", 370, 400),
  room("restroom-south", "Restroom South", "facilities", 430, 400),
  room("exam-7", "Exam Room 7", "exam", 70, 200),
  room("waiting-west", "West Waiting Area", "waiting", 70, 400),
];

/** The wall sits across the east corridor between "e" and "se". */
const BLOCKED_AREAS: BlockedAreaData[] = [
  {
    id: "wall-east",
    kind: "wall",
    polygon: [
      { x: 690, y: 395 },
      { x: 710, y: 395 },
      { x: 710, y: 405 },
      { x: 690, y: 405 },
    ],
  },
];

export const clinicLayout: ClinicLayout = {
  nodes: NODES,
  roads: ROADS,
  places: PLACES,
  blockedAreas: BLOCKED_AREAS,
  props: [],
  backgroundPicture: { ref: FLOOR_PLAN_REF, scale: 1, opacity: 1 },
};

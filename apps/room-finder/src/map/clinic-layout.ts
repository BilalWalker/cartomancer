// Data for the invented clinic: one floor, 60 by 45 metres. One world unit is
// one metre. A ring corridor with a cross in the middle, so there are several
// loops. Corridors are 2 m wide. Every room is a rectangle beside a corridor,
// with its door in the middle of the side that faces the corridor.
// One wall area crosses the east corridor between the two east corners.
import type {
  BackgroundPictureData,
  BlockedAreaData,
  NodeData,
  PlaceData,
  PropData,
  RoadData,
} from "@kit/index.js";

/** The outline of a Room (left, top, width, height) and its door point on the outline. */
export interface RoomData {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** On the outline, on the side that faces the corridor. */
  door: { x: number; y: number };
}

export interface ClinicLayout {
  nodes: NodeData[];
  roads: RoadData[];
  places: PlaceData[];
  /** One outline and door per place, in the same order as `places`. */
  rooms: RoomData[];
  blockedAreas: BlockedAreaData[];
  props: PropData[];
  backgroundPicture?: BackgroundPictureData;
}

/** Floor size in metres. */
export const WORLD_WIDTH = 60;
export const WORLD_HEIGHT = 45;
/** Corridor width in metres. */
export const CORRIDOR_WIDTH = 2;

/** Picture pixels per metre; the picture is drawn at this size. */
export const PICTURE_PIXELS_PER_METRE = 20;
export const PICTURE_WIDTH_PX = WORLD_WIDTH * PICTURE_PIXELS_PER_METRE;
export const PICTURE_HEIGHT_PX = WORLD_HEIGHT * PICTURE_PIXELS_PER_METRE;
/** Metres per picture pixel: the `scale` of the background picture. */
export const PICTURE_SCALE = 1 / PICTURE_PIXELS_PER_METRE;

/** The id of the Room where a visitor comes in. */
export const ENTRANCE_ID = "entrance";

/** The reference of the floor plan picture in the map file. */
export const FLOOR_PLAN_REF = "clinic-floor-plan";

const NODES: NodeData[] = [
  { id: "nw", x: 6, y: 10 },
  { id: "n", x: 30, y: 10 },
  { id: "ne", x: 54, y: 10 },
  { id: "e", x: 54, y: 22 },
  { id: "se", x: 54, y: 34 },
  { id: "s", x: 30, y: 34 },
  { id: "sw", x: 6, y: 34 },
  { id: "w", x: 6, y: 22 },
  { id: "c", x: 30, y: 22 },
  { id: "door", x: 30, y: 40 },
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

/** The three long straight corridors, as chains of node ids (each 40 to 60 m). */
export const MAIN_CORRIDORS: readonly (readonly string[])[] = [
  ["nw", "n", "ne"],
  ["w", "c", "e"],
  ["sw", "s", "se"],
];

const ROADS: RoadData[] = LINKS.map(([from, to]) => ({
  id: `c-${from}-${to}`,
  fromNodeId: from,
  toNodeId: to,
  width: CORRIDOR_WIDTH,
  kind: "corridor",
}));

type Side = "top" | "bottom" | "left" | "right";

interface RoomSpec {
  id: string;
  name: string;
  category: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The side of the outline that faces the corridor. */
  side: Side;
}

function spec(
  id: string,
  name: string,
  category: string,
  x: number,
  y: number,
  width: number,
  height: number,
  side: Side,
): RoomSpec {
  return { id, name, category, x, y, width, height, side };
}

const SPECS: RoomSpec[] = [
  // The Entrance sits at the end of the short corridor that goes south.
  spec(ENTRANCE_ID, "Entrance", "service", 27, 41, 6, 3.5, "top"),
  // North of the north corridor.
  spec("waiting-north", "North Waiting Area", "waiting", 8, 4, 6, 5, "bottom"),
  spec("exam-1", "Exam Room 1", "exam", 15, 4, 5, 5, "bottom"),
  spec("exam-2", "Exam Room 2", "exam", 21, 4, 5, 5, "bottom"),
  spec("exam-3", "Exam Room 3", "exam", 34, 4, 5, 5, "bottom"),
  spec("exam-4", "Exam Room 4", "exam", 40, 4, 5, 5, "bottom"),
  spec("office-director", "Director Office", "office", 46, 4, 5, 5, "bottom"),
  // South of the south corridor.
  spec("exam-5", "Exam Room 5", "exam", 8, 35, 5, 5, "top"),
  spec("exam-6", "Exam Room 6", "exam", 15, 35, 5, 5, "top"),
  spec("reception", "Reception", "service", 23, 35, 5, 5, "top"),
  spec("waiting-south", "South Waiting Area", "waiting", 33, 35, 6, 5, "top"),
  spec("pharmacy", "Pharmacy", "service", 41, 35, 5, 5, "top"),
  // Between the north and the middle corridor.
  spec("laboratory", "Laboratory", "service", 8, 11, 6, 4, "top"),
  spec("exam-7", "Exam Room 7", "exam", 8, 17, 5, 4, "bottom"),
  spec("office-nurses", "Nurses Station", "office", 24, 14, 5, 5, "right"),
  spec("restroom-north", "Restroom North", "facilities", 31, 14, 5, 5, "left"),
  spec("office-records", "Records Office", "office", 38, 11, 5, 4, "top"),
  // Between the middle and the south corridor.
  spec("office-billing", "Billing Office", "office", 8, 23, 5, 4, "top"),
  spec("waiting-west", "West Waiting Area", "waiting", 8, 29, 6, 4, "bottom"),
  spec("supply-room", "Supply Room", "facilities", 24, 25, 5, 5, "right"),
  spec("restroom-south", "Restroom South", "facilities", 31, 25, 5, 5, "left"),
  spec("radiology", "Radiology", "service", 38, 23, 6, 4, "top"),
];

function doorOf(s: RoomSpec): { x: number; y: number } {
  switch (s.side) {
    case "top":
      return { x: s.x + s.width / 2, y: s.y };
    case "bottom":
      return { x: s.x + s.width / 2, y: s.y + s.height };
    case "left":
      return { x: s.x, y: s.y + s.height / 2 };
    case "right":
      return { x: s.x + s.width, y: s.y + s.height / 2 };
  }
}

/** A place sits at the centre of its room; the Engine snaps it to the nearest corridor point. */
const PLACES: PlaceData[] = SPECS.map((s) => ({
  id: s.id,
  name: s.name,
  category: s.category,
  x: s.x + s.width / 2,
  y: s.y + s.height / 2,
}));

const ROOMS: RoomData[] = SPECS.map((s) => ({
  id: s.id,
  x: s.x,
  y: s.y,
  width: s.width,
  height: s.height,
  door: doorOf(s),
}));

/** The wall sits across the east corridor between "e" and "se". */
const BLOCKED_AREAS: BlockedAreaData[] = [
  {
    id: "wall-east",
    kind: "wall",
    polygon: [
      { x: 52.5, y: 27.4 },
      { x: 55.5, y: 27.4 },
      { x: 55.5, y: 28.6 },
      { x: 52.5, y: 28.6 },
    ],
  },
];

export const clinicLayout: ClinicLayout = {
  nodes: NODES,
  roads: ROADS,
  places: PLACES,
  rooms: ROOMS,
  blockedAreas: BLOCKED_AREAS,
  props: [],
  backgroundPicture: { ref: FLOOR_PLAN_REF, scale: PICTURE_SCALE, opacity: 1 },
};

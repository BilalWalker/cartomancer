// The street closure of the Block the road Section: one wall polygon over one road.
// Pure: no DOM, no clock. Opening the street loads the original text again.

/** The City Run road that the closure crosses: the first piece of the side street by Clock Hall. */
export const CLOSED_ROAD_ID = "r-n-1-2-n-1-3";

/** The place beside that road, used to name the street for people. */
export const CLOSURE_PLACE_ID = "clock-hall";

const CLOSURE_AREA_ID = "street-closure";

/** Half the wall's size along the road, and how far it reaches past the road's edge. */
const HALF_ALONG = 4;
const PAST_EDGE = 3;

interface ParsedMap {
  nodes?: { id: string; x: number; y: number }[];
  roads?: { id: string; fromNodeId: string; toNodeId: string; width: number }[];
  blockedAreas?: unknown[];
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * A small rectangle across the middle of the closed road, turned with the
 * road, read from the map itself so it follows the street wherever the city
 * puts it. Undefined when the map has no such road.
 */
export function closurePolygon(map: ParsedMap): { x: number; y: number }[] | undefined {
  const road = map.roads?.find((r) => r.id === CLOSED_ROAD_ID);
  const from = map.nodes?.find((n) => n.id === road?.fromNodeId);
  const to = map.nodes?.find((n) => n.id === road?.toNodeId);
  if (road === undefined || from === undefined || to === undefined) return undefined;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (!(length > 0)) return undefined;
  const ux = (to.x - from.x) / length;
  const uy = (to.y - from.y) / length;
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const along = Math.min(HALF_ALONG, length / 4);
  const across = road.width / 2 + PAST_EDGE;
  const corner = (a: number, c: number) => ({
    x: round1(mx + ux * a - uy * c),
    y: round1(my + uy * a + ux * c),
  });
  return [corner(-along, -across), corner(along, -across), corner(along, across), corner(-along, across)];
}

/**
 * Returns the map text with one wall area added across the closed road. The
 * input text is not changed. A map without that road is returned as given.
 */
export function withStreetClosed(mapText: string): string {
  const parsed = JSON.parse(mapText) as ParsedMap;
  const polygon = closurePolygon(parsed);
  if (polygon === undefined) return mapText;
  const areas = Array.isArray(parsed.blockedAreas) ? parsed.blockedAreas : [];
  parsed.blockedAreas = [...areas, { id: CLOSURE_AREA_ID, kind: "wall", polygon }];
  return JSON.stringify(parsed, null, 2);
}

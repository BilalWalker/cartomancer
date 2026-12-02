// The street closure of the Block the road Section: one wall polygon over one road.
// Pure: no DOM, no clock. Opening the street loads the original text again.

/** The City Run road that the closure crosses (a side road, about 100 units long). */
export const CLOSED_ROAD_ID = "r-n-1-2-n-1-3";

/** The place beside that road, used to name the street for people. */
export const CLOSURE_PLACE_ID = "clock-hall";

const CLOSURE_AREA_ID = "street-closure";

// A rectangle across the middle of the road (x 100, y 250 to 350).
const CLOSURE_POLYGON: readonly { x: number; y: number }[] = [
  { x: 94, y: 290 },
  { x: 106, y: 290 },
  { x: 106, y: 310 },
  { x: 94, y: 310 },
];

/** Returns the map text with one wall area added. The input text is not changed. */
export function withStreetClosed(mapText: string): string {
  const parsed = JSON.parse(mapText) as { blockedAreas?: unknown[] };
  const areas = Array.isArray(parsed.blockedAreas) ? parsed.blockedAreas : [];
  parsed.blockedAreas = [
    ...areas,
    { id: CLOSURE_AREA_ID, kind: "wall", polygon: CLOSURE_POLYGON.map((p) => ({ ...p })) },
  ];
  return JSON.stringify(parsed, null, 2);
}

import { noWay } from "../../../apps/city-run/src/voice.js";

interface XY {
  x: number;
  y: number;
}

/** The part of the engine this module reads. */
export interface MapReader {
  getMap(): { blockedAreas: { id: string; polygon: XY[] }[] } | undefined;
}

/** Ray-casting point-in-polygon test. */
export function pointInPolygon(point: XY, polygon: readonly XY[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * The lake line when the point lies inside the `lake` blocked area of the loaded map,
 * built from City Run's voice with the engine's own message; otherwise undefined.
 */
export function lakeLine(engine: MapReader, point: XY, engineMessage: string): string | undefined {
  const lake = engine.getMap()?.blockedAreas.find((area) => area.id === "lake");
  if (!lake || !pointInPolygon(point, lake.polygon)) return undefined;
  return noWay("lake", engineMessage);
}

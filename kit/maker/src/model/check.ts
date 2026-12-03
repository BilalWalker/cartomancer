// The live Check: writes the Document as Map_File text, loads it into an
// Engine that is given in, and lists what is wrong in a stable order.

import { passesOver } from "./bridge-road.js";
import { isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { Engine, EngineError, NoWayResult, Route } from "@kit/index.js";
import { distance, segmentCrossing } from "./geometry.js";
import { documentToText } from "./serialize.js";
import type { Document, Problem, ProblemCode, Pt } from "./types.js";

/** The part of the Engine the Check uses. */
export type CheckEngine = Pick<Engine, "loadMap" | "getMap" | "getBlockedRoads" | "feedPosition" | "setDestination">;

/** A Place farther than this from the nearest usable Road is listed. */
export const FAR_PLACE_DISTANCE = 20;

const SEVERITY: Record<ProblemCode, number> = {
  "kit-error": 0,
  "blocked-road": 1,
  "cut-off-place": 1,
  "no-road": 1,
  "far-place": 1,
  "loose-node": 2,
  crossing: 2,
  "same-name": 3,
};

/** 0 is the most serious; `same-name` is a hint. */
export function severityOf(code: ProblemCode): number {
  return SEVERITY[code];
}

function isEngineError(result: Route | NoWayResult | EngineError): result is EngineError {
  return !("parts" in result) && !("reason" in result);
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareProblems(a: Problem, b: Problem): number {
  return (
    severityOf(a.code) - severityOf(b.code) ||
    compareText(a.code, b.code) ||
    compareText(a.item?.id ?? "", b.item?.id ?? "") ||
    compareText(JSON.stringify(a.params), JSON.stringify(b.params))
  );
}

/** The Problems of a Document, ordered by severity, code and item id. */
export function runCheck(doc: Document, makeEngine: () => CheckEngine): Problem[] {
  const problems: Problem[] = [];
  const nodeAt = new Map<string, Pt>(doc.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));

  // 1. Errors of the kit.
  const engine = makeEngine();
  const loaded = engine.loadMap(documentToText(doc));
  const map = "errors" in loaded ? undefined : engine.getMap();
  if ("errors" in loaded) {
    loaded.errors.forEach((error, index) => {
      problems.push({
        code: "kit-error",
        at: { x: 0, y: 0 },
        params: { message: error.message, index },
      });
    });
  }

  if (map !== undefined) {
    // 2. Roads left out because they meet a Blocked_Area.
    for (const entry of engine.getBlockedRoads()) {
      const road = doc.roads.find((r) => r.id === entry.roadId);
      const a = road ? nodeAt.get(road.fromNodeId) : undefined;
      const b = road ? nodeAt.get(road.toNodeId) : undefined;
      const first = entry.notices[0];
      problems.push({
        code: "blocked-road",
        item: { type: "road", id: entry.roadId },
        at: a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 },
        params: { message: first?.message ?? "", areaId: first?.blockedAreaId ?? "" },
      });
    }

    // 3 and 4. Places that cannot be reached, and Places far from any road.
    const places = doc.places;
    const noRoad = places.length > 0 && places.some((p) => isNoUsableRoad(snapToRoad(map, p)));
    if (noRoad) {
      problems.push({ code: "no-road", at: { x: places[0]!.x, y: places[0]!.y }, params: {} });
    } else {
      for (const place of places) {
        const snapped = snapToRoad(map, place);
        if (isNoUsableRoad(snapped)) continue;
        const away = distance(place, snapped);
        if (away > FAR_PLACE_DISTANCE) {
          problems.push({
            code: "far-place",
            item: { type: "place", id: place.id },
            at: { x: place.x, y: place.y },
            params: { name: place.name, distance: Math.round(away) },
          });
        }
      }
      const first = places[0];
      if (first !== undefined) {
        const fed = engine.feedPosition({ x: first.x, y: first.y, headingDegrees: 0 }, 0);
        if (fed !== undefined) {
          problems.push({ code: "kit-error", at: { x: 0, y: 0 }, params: { message: fed.message, index: 0 } });
        } else {
          for (const place of places.slice(1)) {
            const result = engine.setDestination({ placeId: place.id });
            if (isEngineError(result)) {
              problems.push({ code: "kit-error", at: { x: 0, y: 0 }, params: { message: result.message, index: 0 } });
            } else if ("reason" in result) {
              problems.push({
                code: "cut-off-place",
                item: { type: "place", id: place.id },
                at: { x: place.x, y: place.y },
                params: {
                  fromPlaceId: first.id,
                  fromName: first.name,
                  toName: place.name,
                  message: result.message,
                },
              });
            }
          }
        }
      }
    }
  }

  // 5. Loose ends, crossings without a Node, equal names.
  const used = new Set<string>();
  for (const road of doc.roads) {
    used.add(road.fromNodeId);
    used.add(road.toNodeId);
  }
  for (const node of doc.nodes) {
    if (!used.has(node.id)) {
      problems.push({ code: "loose-node", item: { type: "node", id: node.id }, at: { x: node.x, y: node.y }, params: {} });
    }
  }

  const heightOf = new Map(doc.nodes.map((n) => [n.id, n.elevation ?? 0]));
  const ends = doc.roads.map((road) => ({ road, a: nodeAt.get(road.fromNodeId), b: nodeAt.get(road.toNodeId) }));
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      const p = ends[i]!;
      const q = ends[j]!;
      if (!p.a || !p.b || !q.a || !q.b) continue;
      const shares =
        p.road.fromNodeId === q.road.fromNodeId ||
        p.road.fromNodeId === q.road.toNodeId ||
        p.road.toNodeId === q.road.fromNodeId ||
        p.road.toNodeId === q.road.toNodeId;
      if (shares) continue;
      const at = segmentCrossing(p.a, p.b, q.a, q.b);
      if (at === null) continue;
      // A bridge over a road on the ground is no fault: the two do not meet.
      const heights = (road: { fromNodeId: string; toNodeId: string }) => ({
        from: { elevation: heightOf.get(road.fromNodeId) ?? 0 },
        to: { elevation: heightOf.get(road.toNodeId) ?? 0 },
      });
      if (passesOver(heights(p.road), heights(q.road))) continue;
      const [low, high] = p.road.id <= q.road.id ? [p.road.id, q.road.id] : [q.road.id, p.road.id];
      problems.push({ code: "crossing", item: { type: "road", id: low }, at, params: { otherRoadId: high } });
    }
  }

  const byName = new Map<string, number>();
  for (const place of doc.places) {
    const name = place.name.trim();
    byName.set(name, (byName.get(name) ?? 0) + 1);
  }
  for (const place of doc.places) {
    const name = place.name.trim();
    if ((byName.get(name) ?? 0) > 1) {
      problems.push({
        code: "same-name",
        item: { type: "place", id: place.id },
        at: { x: place.x, y: place.y },
        params: { name },
      });
    }
  }

  // Each finding once, in a stable order.
  const seen = new Set<string>();
  const unique = problems.filter((p) => {
    const key = JSON.stringify([p.code, p.item, p.params]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.sort(compareProblems);
}

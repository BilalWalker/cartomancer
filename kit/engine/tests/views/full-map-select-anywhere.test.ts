import { describe, expect, it } from "vitest";

import type { EngineMap } from "../../src/types.js";
import { FullMap, type FullMapSelection } from "../../src/views/full-map.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

function create(options: Parameters<typeof FullMap.create>[1] = {}, map: EngineMap = smallTown()): FullMap {
  const view = FullMap.create(map, { width: 400, height: 300, ...options });
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

const MIDDLE = { x: 200, y: 150 };

describe("selecting anywhere", () => {
  /** The small town with one tree far to the south-east, so the fitted view holds open ground. */
  function wideMap(): EngineMap {
    const map = smallTown();
    map.props.push({ id: "far", kind: "tree", x: 2000, y: 2000, width: 4, height: 4, rotationDegrees: 0 });
    return map;
  }

  /** The screen point of a spot 1,400 units from the town's roads. */
  function farSpot(view: FullMap): { x: number; y: number } {
    const camera = view.getCamera();
    return { x: (1500 - camera.centerX) * camera.zoom + 200, y: (1500 - camera.centerY) * camera.zoom + 150 };
  }

  it("refuses a spot far from every road by default", () => {
    const picked: FullMapSelection[] = [];
    const view = create({ onSelect: (s) => picked.push(s) }, wideMap());
    const result = view.select(farSpot(view));
    expect(isViewError(result)).toBe(true);
    expect(picked).toEqual([]);
  });

  it("with selectAnywhere moves the spot to the nearest road and delivers it", () => {
    const picked: FullMapSelection[] = [];
    const map = wideMap();
    const view = create({ onSelect: (s) => picked.push(s), selectAnywhere: true }, map);
    const result = view.select(farSpot(view));
    expect(isViewError(result)).toBe(false);
    expect(picked).toHaveLength(1);
    const selection = picked[0]!;
    if (selection.kind !== "point") throw new Error("expected a point");
    // The delivered point lies on a road: within half a unit of some road's centre line.
    const nodes = new Map(map.nodes.map((n) => [n.id, n]));
    const nearest = Math.min(
      ...map.roads.map((road) => {
        const a = nodes.get(road.fromNodeId)!;
        const b = nodes.get(road.toNodeId)!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.min(1, Math.max(0, ((selection.point.x - a.x) * dx + (selection.point.y - a.y) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(selection.point.x - (a.x + dx * t), selection.point.y - (a.y + dy * t));
      }),
    );
    expect(nearest).toBeLessThan(0.5);
  });

  it("still delivers a spot near a road as it was clicked", () => {
    const picked: FullMapSelection[] = [];
    const view = create({ onSelect: (s) => picked.push(s), selectAnywhere: true });
    const camera = view.getCamera();
    const map = smallTown();
    const node = map.nodes[0]!;
    // Three pixels beside a road node.
    const screen = { x: (node.x - camera.centerX) * camera.zoom + 200 + 3, y: (node.y - camera.centerY) * camera.zoom + 150 };
    const result = view.select(screen);
    if (isViewError(result)) throw new Error(result.message);
    const selection = picked[picked.length - 1]!;
    if (selection.kind === "point") {
      expect(Math.abs(selection.point.x - (node.x + 3 / camera.zoom))).toBeLessThan(1e-6);
    }
  });
});

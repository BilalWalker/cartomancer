// The shape of the land the town stands on: the edge of the grass, the
// shore where the beach meets the sea, two islands, the pier, and the trees
// along the shore. Pure geometry from the grid plan; no layout data.
import { GRID_COLUMNS, GRID_ROWS, MARGIN_Y, SPACING, WORLD_HEIGHT, WORLD_WIDTH, bend } from "./city-plan.js";

export interface Point2 {
  x: number;
  y: number;
}

export function r1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function crossing(col: number, row: number): Point2 {
  return bend(col * SPACING, MARGIN_Y + row * SPACING);
}

/** The crossings of the ring road, once around, clockwise on screen from the north-west corner. */
function ringCrossings(): Point2[] {
  const ring: Point2[] = [];
  for (let col = 0; col < GRID_COLUMNS; col += 1) ring.push(crossing(col, 0));
  for (let row = 1; row < GRID_ROWS; row += 1) ring.push(crossing(GRID_COLUMNS - 1, row));
  for (let col = GRID_COLUMNS - 2; col >= 0; col -= 1) ring.push(crossing(col, GRID_ROWS - 1));
  for (let row = GRID_ROWS - 2; row >= 1; row -= 1) ring.push(crossing(0, row));
  return ring;
}

const CENTRE: Point2 = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };

/** How far the grass reaches past the ring road, by direction from the town centre. */
function grassReach(angle: number): number {
  return 40 + 9 * Math.sin(3 * angle + 1) + 5 * Math.sin(7 * angle);
}

/** How wide the beach is: narrow in the north and west, wide in the south and east. */
function beachWidth(angle: number): number {
  // Screen y grows down, so the south is where sin(angle) is positive.
  return 9 + 36 * Math.max(0, Math.sin(angle - 0.35)) ** 1.5;
}

function pushedOut(extra: (angle: number) => number): Point2[] {
  return ringCrossings().map((p) => {
    const dx = p.x - CENTRE.x;
    const dy = p.y - CENTRE.y;
    const length = Math.hypot(dx, dy);
    const reach = extra(Math.atan2(dy, dx));
    return { x: r1(p.x + (dx / length) * reach), y: r1(p.y + (dy / length) * reach) };
  });
}

/** The edge of the grass: the ring road pushed outward. */
export function grassEdge(): Point2[] {
  return pushedOut(grassReach);
}

/**
 * The edge of the land where the beach meets the sea. A car may drive up to
 * here and no further (see driving/land.ts).
 */
export function landEdge(): Point2[] {
  return pushedOut((angle) => grassReach(angle) + beachWidth(angle));
}

/** Two small islands in the sea east and south of the town, as centre and radius. */
export const ISLANDS: readonly { x: number; y: number; r: number }[] = [
  { x: WORLD_WIDTH - 62, y: WORLD_HEIGHT * 0.36, r: 30 },
  { x: WORLD_WIDTH * 0.3, y: WORLD_HEIGHT - 52, r: 24 },
];

/** The pier: a straight deck from the south beach into the sea. */
export function pier(): { from: Point2; to: Point2; width: number } {
  const base = crossing(8, GRID_ROWS - 1);
  const dx = base.x - CENTRE.x;
  const dy = base.y - CENTRE.y;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const start = grassReach(angle) + 4;
  const end = grassReach(angle) + beachWidth(angle) + 70;
  return {
    from: { x: r1(base.x + (dx / length) * start), y: r1(base.y + (dy / length) * start) },
    to: { x: r1(base.x + (dx / length) * end), y: r1(base.y + (dy / length) * end) },
    width: 9,
  };
}

/** A tree prop as the map file holds it. */
export interface ShoreTree {
  id: string;
  kind: "tree";
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDegrees: number;
}

function tree(id: string, x: number, y: number, size: number): ShoreTree {
  return { id, kind: "tree", x: r1(x), y: r1(y), width: size, height: size, rotationDegrees: 0 };
}

/**
 * Trees on the beach and on the islands. They stand near the shore all the
 * way round, so the map's extent (which counts props) reaches the shore and
 * a view fitted to the whole map shows the beach and the islands too.
 */
export function shoreTrees(): ShoreTree[] {
  const trees: ShoreTree[] = [];
  const grass = grassEdge();
  const shore = landEdge();
  // Every third point of the shore: a tree on the beach, a little in from the water.
  for (let i = 0; i < shore.length; i += 3) {
    const g = grass[i] as Point2;
    const s = shore[i] as Point2;
    const t = Math.min(0.75, Math.max(0.3, 1 - 9 / Math.max(1, Math.hypot(s.x - g.x, s.y - g.y))));
    trees.push(tree(`shore-tree-${i}`, g.x + (s.x - g.x) * t, g.y + (s.y - g.y) * t, 9));
  }
  ISLANDS.forEach((island, k) => {
    trees.push(tree(`island-tree-${k}-0`, island.x - island.r * 0.2, island.y - island.r * 0.1, 11));
    trees.push(tree(`island-tree-${k}-1`, island.x + island.r * 0.28, island.y + island.r * 0.18, 8));
  });
  return trees;
}

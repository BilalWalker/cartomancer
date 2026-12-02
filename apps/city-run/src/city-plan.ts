// The grid plan of the town and the bend that turns it into curving streets.
// Numbers and one pure function; no layout data, so every other module of
// the town (the layout, the land, the ground picture) can import it.

export const GRID_COLUMNS = 13;
export const GRID_ROWS = 9;
export const SPACING = 100;
export const MARGIN_Y = 50;
/**
 * How far the whole town is moved right and down from the grid plan. It
 * leaves room around the streets for the bend, the beach and the sea.
 */
export const SHIFT_X = 200;
export const SHIFT_Y = 150;
export const WORLD_WIDTH = (GRID_COLUMNS - 1) * SPACING + 2 * SHIFT_X;
export const WORLD_HEIGHT = (GRID_ROWS - 1) * SPACING + 2 * MARGIN_Y + 2 * SHIFT_Y;

/** Each street between two crossings is cut into this many short pieces. */
export const PIECES_PER_STREET = 4;

/**
 * The bend. A point of the straight grid plan (x from 0 to 1200, y from 50
 * to 850) moves sideways by a slow wave along y and a diagonal ripple, and
 * up or down by a slow wave along x. The waves are long compared with one
 * street piece, so two pieces in a row differ by a few degrees at most and
 * guidance still reads a curving street as "straight on".
 */
export function bend(x: number, y: number): { x: number; y: number } {
  const dx = 24 * Math.sin((2 * Math.PI * y) / 760 + 0.6) + 9 * Math.sin((2 * Math.PI * (x + y)) / 540);
  const dy = 22 * Math.sin((2 * Math.PI * x) / 880 + 1.1) + 8 * Math.sin((2 * Math.PI * (x - y)) / 610);
  return { x: round1(SHIFT_X + x + dx), y: round1(SHIFT_Y + y + dy) };
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

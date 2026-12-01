// The Grid steps the user may choose, in world units. Pure code.

export const GRID_STEPS: readonly number[] = [5, 10, 20, 50];

export const DEFAULT_GRID_STEP = 10;

/** The step in `text`, or null when it is not one of the four. */
export function parseGridStep(text: string): number | null {
  const value = Number(text.trim());
  return GRID_STEPS.includes(value) ? value : null;
}

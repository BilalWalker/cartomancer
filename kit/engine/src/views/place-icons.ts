// The icons a place marker can carry. Each icon is a few filled polygons in
// a square from -1 to 1 (x right, y down), drawn in the label background
// colour on a round badge. Pure data and one drawing function; the caller
// gives the centre and the size in the units of its canvas.

import type { CanvasInterface } from "./canvas-interface.js";

type Shape = readonly (readonly [number, number])[];

/** The radius of a marker that carries an icon, in CSS pixels. */
export const ICON_BADGE_RADIUS_PX = 9;
/** The icon fills this share of its badge's radius. */
const ICON_SHARE = 0.62;

/** The icons by name. A place whose `icon` is not one of these gets the plain marker. */
export const PLACE_ICONS: Readonly<Record<string, readonly Shape[]>> = {
  // A cup with a handle.
  food: [
    [[-0.7, -0.55], [0.4, -0.55], [0.28, 0.6], [-0.58, 0.6]],
    [[0.4, -0.35], [0.9, -0.35], [0.9, 0.2], [0.34, 0.2], [0.36, 0], [0.7, 0], [0.7, -0.15], [0.38, -0.15]],
  ],
  // A bag with a handle.
  shop: [
    [[-0.7, -0.15], [0.7, -0.15], [0.58, 0.75], [-0.58, 0.75]],
    [[-0.34, -0.15], [-0.34, -0.72], [0.34, -0.72], [0.34, -0.15], [0.16, -0.15], [0.16, -0.54], [-0.16, -0.54], [-0.16, -0.15]],
  ],
  // A tree.
  park: [
    [[0, -0.85], [0.72, 0.3], [-0.72, 0.3]],
    [[-0.15, 0.3], [0.15, 0.3], [0.15, 0.8], [-0.15, 0.8]],
  ],
  // A hall: roof, three columns, a step.
  civic: [
    [[0, -0.85], [0.85, -0.3], [-0.85, -0.3]],
    [[-0.65, -0.15], [-0.4, -0.15], [-0.4, 0.5], [-0.65, 0.5]],
    [[-0.125, -0.15], [0.125, -0.15], [0.125, 0.5], [-0.125, 0.5]],
    [[0.4, -0.15], [0.65, -0.15], [0.65, 0.5], [0.4, 0.5]],
    [[-0.85, 0.6], [0.85, 0.6], [0.85, 0.82], [-0.85, 0.82]],
  ],
  // A shed with an open door.
  depot: [
    [[-0.75, 0.75], [-0.75, -0.2], [0, -0.8], [0.75, -0.2], [0.75, 0.75], [0.3, 0.75], [0.3, 0.1], [-0.3, 0.1], [-0.3, 0.75]],
  ],
  // A five-pointed star.
  star: [
    [[0, -0.9], [0.22, -0.28], [0.86, -0.28], [0.34, 0.1], [0.53, 0.73], [0, 0.35], [-0.53, 0.73], [-0.34, 0.1], [-0.86, -0.28], [-0.22, -0.28]],
  ],
};

/** True when `icon` names a kit icon. */
export function isPlaceIcon(icon: unknown): icon is string {
  return typeof icon === "string" && Object.prototype.hasOwnProperty.call(PLACE_ICONS, icon);
}

/**
 * Fills the shapes of an icon around a centre. `radius` is the badge radius
 * in the canvas's units; `turnRadians` turns the icon, so a caller under a
 * rotated transform can keep it upright. The caller sets the fill colour.
 */
export function fillPlaceIcon(
  canvas: CanvasInterface,
  icon: string,
  cx: number,
  cy: number,
  radius: number,
  turnRadians = 0,
): void {
  const shapes = PLACE_ICONS[icon];
  if (shapes === undefined) return;
  const size = radius * ICON_SHARE;
  const cos = Math.cos(turnRadians);
  const sin = Math.sin(turnRadians);
  canvas.beginPath();
  for (const shape of shapes) {
    shape.forEach(([x, y], k) => {
      const px = cx + (x * cos - y * sin) * size;
      const py = cy + (x * sin + y * cos) * size;
      if (k === 0) canvas.moveTo(px, py);
      else canvas.lineTo(px, py);
    });
    canvas.closePath();
  }
  canvas.fill();
}

// Small outline helpers for the hand-placed landmarks of a map plan.
import type { XY } from "./plan.js";

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** An oval around a centre, as a closed outline of `points` points. */
export function oval(cx: number, cy: number, rx: number, ry: number, turn = 0, points = 28): XY[] {
  const rad = (turn * Math.PI) / 180;
  const out: XY[] = [];
  for (let k = 0; k < points; k += 1) {
    const a = (k / points) * 2 * Math.PI;
    const x = rx * Math.cos(a);
    const y = ry * Math.sin(a);
    out.push([round1(cx + x * Math.cos(rad) - y * Math.sin(rad)), round1(cy + x * Math.sin(rad) + y * Math.cos(rad))]);
  }
  return out;
}

/** A rectangle around a centre, turned by `turn` degrees. */
export function box(cx: number, cy: number, w: number, d: number, turn = 0): XY[] {
  const rad = (turn * Math.PI) / 180;
  const corners: [number, number][] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
  return corners.map(([x, y]) => [round1(cx + x * Math.cos(rad) - y * Math.sin(rad)), round1(cy + x * Math.sin(rad) + y * Math.cos(rad))]);
}

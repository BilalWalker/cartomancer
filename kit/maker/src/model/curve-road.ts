// A curved road: the points the user clicked become a smooth line, cut into
// short straight pieces, shorter where the line bends more. The clicked
// points stay on the road, each with what it snapped to, so the ends still
// join the roads and nodes they were put on. Pure.

import { smooth, totalTurn } from "@kit/index.js";
import { distance } from "./geometry.js";
import type { Pt, SnapResult } from "./types.js";

/** Spacing of the smooth line the pieces are cut from. */
const DENSE_STEP = 3;
/** The longest and shortest piece, and how far a piece may turn before it is cut. */
const PIECE = 26;
const MIN_PIECE = 4;
const PIECE_TURN_DEGREES = 12;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * The points of the curved road through `snaps`: every clicked point, with
 * free points between them along a smooth line. Two points, or fewer, are a
 * straight road and come back as they are.
 */
export function curvedSnaps(snaps: readonly SnapResult[]): SnapResult[] {
  if (snaps.length < 3) return snaps.slice();
  const out: SnapResult[] = [snaps[0] as SnapResult];
  const controls = snaps.map((s) => s.point);
  const line = smooth(controls, DENSE_STEP);
  // The smooth line passes through every clicked point; find where.
  let next = 1;
  let run = 0;
  let turned = 0;
  for (let k = 1; k < line.length; k += 1) {
    const here = line[k] as Pt;
    const control = controls[next] as Pt;
    run += distance(line[k - 1] as Pt, here);
    if (distance(here, control) < 1e-9) {
      // A clicked point: always a point of the road, with its own snap.
      out.push(snaps[next] as SnapResult);
      next += 1;
      run = 0;
      turned = 0;
      if (next >= snaps.length) break;
      continue;
    }
    if (k + 1 < line.length) turned += totalTurn([line[k - 1] as Pt, here, line[k + 1] as Pt]);
    const toControl = distance(here, control);
    if (run >= MIN_PIECE && toControl >= MIN_PIECE && (run >= PIECE || turned >= PIECE_TURN_DEGREES)) {
      out.push({ kind: "free", point: { x: round1(here.x), y: round1(here.y) } });
      run = 0;
      turned = 0;
    }
  }
  return out;
}

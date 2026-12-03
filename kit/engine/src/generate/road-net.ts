// Turns hand-drawn streets into the nodes and roads of a map file.
//
// A street is a short list of points. It is smoothed into a curve; where two
// streets cross, or one ends on another, they get a shared node, so the
// author never has to name a junction. Each stretch between two junctions is
// then cut into short straight pieces, shorter where it bends more, so that
// guidance reads a curve as "straight on". Pure and deterministic.
import type { NodeData, RoadData, RoadKind } from "../types.js";

import { distance, lengthOf, round1, smooth, totalTurn, type Point2 } from "./curve.js";

export interface StreetPlan {
  id: string;
  kind: RoadKind;
  width: number;
  /** Points the street passes through, as [x, y]. */
  points: readonly (readonly [number, number])[];
  /** The street returns to its first point. */
  closed?: boolean;
  oneWay?: boolean;
  /** False for a street no building may face (a highway, a bridge, a trail). */
  frontage?: boolean;
  /** A CSS colour: the street gets a thin line in it along its middle. */
  centerLine?: string;
  /** The name of the street: every road of it carries the name, and the views write it along the street. */
  name?: string;
  /**
   * Ids of streets this street passes over. Where it crosses one of them the
   * two get no shared node: this street rises on a ramp to a level deck
   * (`OVERPASS_HEIGHT`) and comes down again, and the other runs under it.
   * A street that ends on this one near the crossing joins it at the height
   * it has there, so a ramp really climbs.
   */
  over?: readonly string[];
}

/** How high a street stands where it passes over another, in world units. */
export const OVERPASS_HEIGHT = 9;

/** The deck is level for this far to each side of the crossing. */
export const OVERPASS_LEVEL = 40;

/** Beyond the level part the street comes down to the ground over this distance. */
export const OVERPASS_RAMP = 150;

/** One place where a street passes over another. */
export interface Overpass {
  over: string;
  under: string;
  point: Point2;
}

/** One street after the build: the positions of its nodes, in order, and their ids. */
export interface StreetChain {
  id: string;
  kind: RoadKind;
  width: number;
  frontage: boolean;
  points: Point2[];
  /** The id of the node at each point; present on the chains `buildRoadNet` makes. */
  nodeIds?: string[];
}

export interface RoadNet {
  nodes: NodeData[];
  roads: RoadData[];
  chains: StreetChain[];
  /** Where a street passes over another (see `StreetPlan.over`). */
  overpasses: Overpass[];
}

/** Spacing of the dense curve the junctions are found on. */
const DENSE_STEP = 3;
/** A street end this close to another street is joined to it. */
const SNAP = 14;
/** Junctions closer than this become one node. */
const MERGE = 6;
/** A loose end shorter than this past its last junction is cut off. */
const STUB = 12;
/** The longest and shortest a road piece is cut, and how far it may turn before it is cut. */
const PIECE = 26;
const MIN_PIECE = 4;
const PIECE_TURN_DEGREES = 12;

interface Vertex extends Point2 {
  junction: boolean;
}

interface Cut {
  segment: number;
  t: number;
  point: Point2;
}

function nearestOnSegment(p: Point2, a: Point2, b: Point2): { t: number; point: Point2; d: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const point = { x: a.x + dx * t, y: a.y + dy * t };
  return { t, point, d: distance(p, point) };
}

function crossing(a: Point2, b: Point2, c: Point2, d: Point2): { t: number; u: number; point: Point2 } | undefined {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) < 1e-9) return undefined;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
  if (t < 0 || t > 1 || u < 0 || u > 1) return undefined;
  return { t, u, point: { x: a.x + rx * t, y: a.y + ry * t } };
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function boxOf(points: readonly Point2[], grow: number): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX: minX - grow, minY: minY - grow, maxX: maxX + grow, maxY: maxY + grow };
}

function boxesMeet(a: Box, b: Box): boolean {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

/** Builds the nodes, roads and street chains of a set of streets. */
export function buildRoadNet(streets: readonly StreetPlan[]): RoadNet {
  const dense: Point2[][] = streets.map((s) =>
    smooth(
      s.points.map(([x, y]) => ({ x, y })),
      DENSE_STEP,
      s.closed === true,
    ),
  );
  const cuts: Cut[][] = streets.map(() => []);
  const endJunction: [boolean, boolean][] = streets.map((s) => [s.closed === true, s.closed === true]);

  // 1. Join every loose street end to a street it ends on (or nearly on).
  const joins: { street: number; point: Point2 }[] = [];
  streets.forEach((street, i) => {
    if (street.closed === true) return;
    const line = dense[i] as Point2[];
    for (const which of [0, 1] as const) {
      const end = line[which === 0 ? 0 : line.length - 1] as Point2;
      let best: { street: number; segment: number; t: number; point: Point2; d: number } | undefined;
      let along: typeof best;
      // The nearest point of every other street that comes within reach of the end.
      const reached = new Map<number, { point: Point2; d: number }>();
      dense.forEach((other, j) => {
        if (j === i) return;
        for (let k = 1; k < other.length; k += 1) {
          const hit = nearestOnSegment(end, other[k - 1] as Point2, other[k] as Point2);
          if (hit.d > SNAP) continue;
          // The loose end of another street is a poor thing to join: a point along a street
          // comes first, so two ramps that end together both reach the road they end on.
          const atItsEnd = (k === 1 && hit.t < 0.001) || (k === other.length - 1 && hit.t > 0.999);
          const closed = streets[j]?.closed === true;
          if (!atItsEnd || closed) {
            if (along === undefined || hit.d < along.d) along = { street: j, segment: k - 1, ...hit };
          }
          if (best === undefined || hit.d < best.d) best = { street: j, segment: k - 1, ...hit };
          const known = reached.get(j);
          if (known === undefined || hit.d < known.d) reached.set(j, { point: hit.point, d: hit.d });
        }
      });
      if (along !== undefined) best = along;
      if (best === undefined) continue;
      // Where several streets meet at the end's new place, it joins all of them, not only the
      // nearest: two ramps that end on a highway at one point must both meet the highway.
      for (const [j, hit] of reached) {
        if (j !== best.street && distance(hit.point, best.point) <= MERGE) joins.push({ street: j, point: hit.point });
      }
      end.x = best.point.x;
      end.y = best.point.y;
      // Drop the curve's own points close to the moved end, the more the
      // further it moved, so the street runs into the junction without a kink.
      const clear = Math.min(2 * SNAP, 3 * best.d);
      for (let k = line.length - 2; k >= 1; k -= 1) {
        if (distance(line[k] as Point2, end) < clear && line.length > 2) line.splice(k, 1);
      }
      joins.push({ street: best.street, point: best.point });
      (endJunction[i] as [boolean, boolean])[which] = true;
    }
  });
  // The joins are put into the lines only now: dropping points above moves
  // the positions in a line, so each join is looked up again by its place.
  for (const join of joins) {
    const line = dense[join.street] as Point2[];
    let best: { segment: number; t: number; point: Point2; d: number } | undefined;
    for (let k = 1; k < line.length; k += 1) {
      const hit = nearestOnSegment(join.point, line[k - 1] as Point2, line[k] as Point2);
      if (best === undefined || hit.d < best.d) best = { segment: k - 1, ...hit };
    }
    if (best !== undefined) (cuts[join.street] as Cut[]).push({ segment: best.segment, t: best.t, point: best.point });
  }

  // 2. Find where two streets cross.
  const overpasses: Overpass[] = [];
  const boxes = dense.map((line) => boxOf(line, 1));
  for (let i = 0; i < dense.length; i += 1) {
    for (let j = i + 1; j < dense.length; j += 1) {
      if (!boxesMeet(boxes[i] as Box, boxes[j] as Box)) continue;
      const si = streets[i] as StreetPlan;
      const sj = streets[j] as StreetPlan;
      // One passes over the other: the crossing is noted, and no junction is made.
      const iOver = si.over?.includes(sj.id) === true;
      const jOver = sj.over?.includes(si.id) === true;
      const a = dense[i] as Point2[];
      const b = dense[j] as Point2[];
      for (let k = 1; k < a.length; k += 1) {
        const a0 = a[k - 1] as Point2;
        const a1 = a[k] as Point2;
        const segmentBox = boxOf([a0, a1], 0.01);
        if (!boxesMeet(segmentBox, boxes[j] as Box)) continue;
        for (let m = 1; m < b.length; m += 1) {
          const b0 = b[m - 1] as Point2;
          const b1 = b[m] as Point2;
          if (Math.max(b0.x, b1.x) < segmentBox.minX || Math.min(b0.x, b1.x) > segmentBox.maxX) continue;
          if (Math.max(b0.y, b1.y) < segmentBox.minY || Math.min(b0.y, b1.y) > segmentBox.maxY) continue;
          const hit = crossing(a0, a1, b0, b1);
          if (hit === undefined) continue;
          if (iOver || jOver) {
            const over = iOver ? si.id : sj.id;
            const under = iOver ? sj.id : si.id;
            // Two streets that share a drawn point cross there on two segments each: one overpass.
            if (!overpasses.some((o) => o.over === over && o.under === under && distance(o.point, hit.point) <= MERGE)) {
              overpasses.push({ over, under, point: { x: round1(hit.point.x), y: round1(hit.point.y) } });
            }
            continue;
          }
          (cuts[i] as Cut[]).push({ segment: k - 1, t: hit.t, point: hit.point });
          (cuts[j] as Cut[]).push({ segment: m - 1, t: hit.u, point: hit.point });
        }
      }
    }
  }

  // 3. Put the junction points into each street's line.
  const lines: Vertex[][] = dense.map((line, i) => {
    const ends = endJunction[i] as [boolean, boolean];
    const own = (cuts[i] as Cut[]).slice().sort((p, q) => p.segment - q.segment || p.t - q.t);
    const out: Vertex[] = [];
    let next = 0;
    for (let k = 0; k < line.length; k += 1) {
      const p = line[k] as Point2;
      out.push({ x: p.x, y: p.y, junction: (k === 0 && ends[0]) || (k === line.length - 1 && ends[1]) });
      while (next < own.length && (own[next] as Cut).segment === k) {
        const cut = own[next] as Cut;
        out.push({ x: cut.point.x, y: cut.point.y, junction: true });
        next += 1;
      }
    }
    return out;
  });

  // 4. Junction points that lie close together become one node.
  const junctions: Point2[] = [];
  const junctionOf = new Map<Vertex, number>();
  for (const line of lines) {
    for (const vertex of line) {
      if (!vertex.junction) continue;
      let index = junctions.findIndex((j) => distance(j, vertex) <= MERGE);
      if (index < 0) {
        index = junctions.length;
        junctions.push({ x: round1(vertex.x), y: round1(vertex.y) });
      }
      junctionOf.set(vertex, index);
    }
  }

  // 5. Cut each stretch between two junctions into short pieces.
  const nodes: NodeData[] = [];
  const nodeIds = new Set<string>();
  const addNode = (id: string, p: Point2): void => {
    if (nodeIds.has(id)) return;
    nodeIds.add(id);
    nodes.push({ id, x: round1(p.x), y: round1(p.y) });
  };
  const roads: RoadData[] = [];
  const chains: StreetChain[] = [];

  streets.forEach((street, i) => {
    const line = lines[i] as Vertex[];
    const marks: number[] = [];
    line.forEach((vertex, k) => {
      if (vertex.junction) marks.push(k);
    });
    // Loose ends count as stretch ends too, unless they are short stubs.
    const stretchEnds: number[] = marks.slice();
    const first = marks[0];
    const last = marks[marks.length - 1];
    if (first === undefined || last === undefined) {
      stretchEnds.push(0, line.length - 1);
    } else {
      if (first > 0 && lengthOf(line.slice(0, first + 1)) >= STUB) stretchEnds.unshift(0);
      if (last < line.length - 1 && lengthOf(line.slice(last)) >= STUB) stretchEnds.push(line.length - 1);
    }
    stretchEnds.sort((a, b) => a - b);

    const chain: Point2[] = [];
    const chainIds: string[] = [];
    let innerCount = 0;
    let piece = 0;
    // `moved` is how far merging moved a junction away from this street's own line.
    const idAt = (k: number): { id: string; point: Point2; moved: number } => {
      const vertex = line[k] as Vertex;
      const junction = junctionOf.get(vertex);
      if (junction !== undefined) {
        const point = junctions[junction] as Point2;
        return { id: `x${junction}`, point, moved: distance(point, vertex) };
      }
      innerCount += 1;
      return { id: `${street.id}~${innerCount}`, point: { x: round1(vertex.x), y: round1(vertex.y) }, moved: 0 };
    };
    let from = stretchEnds.length > 0 ? idAt(stretchEnds[0] as number) : undefined;
    for (let s = 1; s < stretchEnds.length && from !== undefined; s += 1) {
      const startIndex = stretchEnds[s - 1] as number;
      const endIndex = stretchEnds[s] as number;
      if (endIndex === startIndex) continue;
      const to = idAt(endIndex);
      // Leave out the line's own points close to a moved junction, so the
      // street runs into it without a kink.
      const start = from;
      const between = line
        .slice(startIndex + 1, endIndex)
        .filter((p) => distance(p, start.point) >= 3 * start.moved && distance(p, to.point) >= 3 * to.moved);
      const path: Point2[] = [from.point, ...between, to.point];
      const length = lengthOf(path);
      // Two junction points merged into one node: nothing lies between them.
      if (from.id === to.id && length < 5 * STUB) continue;
      // Cut where a piece has grown long enough or has turned enough, so a
      // tight corner gets short pieces and a straight stretch long ones.
      const inner: Point2[] = [];
      let run = 0;
      let turned = 0;
      for (let k = 1; k < path.length - 1; k += 1) {
        run += distance(path[k - 1] as Point2, path[k] as Point2);
        turned += totalTurn([path[k - 1] as Point2, path[k] as Point2, path[k + 1] as Point2]);
        if (run >= MIN_PIECE && (run >= PIECE || turned >= PIECE_TURN_DEGREES)) {
          inner.push(path[k] as Point2);
          run = 0;
          turned = 0;
        }
      }
      if (inner.length > 0 && run + distance(path[path.length - 2] as Point2, path[path.length - 1] as Point2) < MIN_PIECE) inner.pop();
      addNode(from.id, from.point);
      if (chain.length === 0) {
        chain.push(from.point);
        chainIds.push(from.id);
      }
      let previous: { id: string; point: Point2 } = from;
      for (let k = 0; k <= inner.length; k += 1) {
        let here: { id: string; point: Point2 };
        if (k === inner.length) {
          here = to;
        } else {
          innerCount += 1;
          const p = inner[k] as Point2;
          here = { id: `${street.id}~${innerCount}`, point: { x: round1(p.x), y: round1(p.y) } };
        }
        addNode(here.id, here.point);
        const road: RoadData = {
          id: `${street.id}-${piece}`,
          fromNodeId: previous.id,
          toNodeId: here.id,
          width: street.width,
          kind: street.kind,
        };
        if (street.oneWay === true) road.oneWay = true;
        if (street.centerLine !== undefined) road.centerLine = street.centerLine;
        if (street.name !== undefined && street.name !== "") road.name = street.name;
        roads.push(road);
        chain.push(here.point);
        chainIds.push(here.id);
        piece += 1;
        previous = here;
      }
      from = to;
    }
    chains.push({
      id: street.id,
      kind: street.kind,
      width: street.width,
      frontage: street.frontage ?? street.kind !== "footpath",
      points: chain,
      nodeIds: chainIds,
    });
  });

  // 6. Raise each street that passes over another: level over the crossing, a smooth ramp to each side.
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  for (const pass of overpasses) {
    const chain = chains.find((c) => c.id === pass.over);
    if (chain === undefined || chain.points.length < 2) continue;
    // How far along the street the crossing lies.
    const sums = [0];
    let at = 0;
    let nearest = Infinity;
    for (let k = 1; k < chain.points.length; k += 1) {
      const a = chain.points[k - 1] as Point2;
      const b = chain.points[k] as Point2;
      const hit = nearestOnSegment(pass.point, a, b);
      if (hit.d < nearest) {
        nearest = hit.d;
        at = (sums[k - 1] as number) + distance(a, hit.point);
      }
      sums.push((sums[k - 1] as number) + distance(a, b));
    }
    (chain.nodeIds ?? []).forEach((id, k) => {
      const away = Math.abs((sums[k] as number) - at);
      const t = Math.min(1, Math.max(0, 1 - (away - OVERPASS_LEVEL) / OVERPASS_RAMP));
      const height = round1(OVERPASS_HEIGHT * t * t * (3 - 2 * t));
      const node = nodeById.get(id);
      if (node !== undefined && height > (node.elevation ?? 0)) node.elevation = height;
    });
  }

  return { nodes, roads, chains, overpasses };
}

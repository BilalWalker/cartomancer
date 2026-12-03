import { describe, expect, it } from "vitest";

import { lengthOf, ribbon, smooth, totalTurn } from "../../src/generate/curve.js";
import { buildRoadNet, OVERPASS_HEIGHT, OVERPASS_LEVEL, OVERPASS_RAMP, type StreetPlan } from "../../src/generate/road-net.js";

const street = (id: string, points: [number, number][], extra: Partial<StreetPlan> = {}): StreetPlan => ({
  id,
  kind: "side",
  width: 7,
  points,
  ...extra,
});

describe("smooth", () => {
  it("passes through every given point and ends on the last one", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 100, y: 40 },
      { x: 200, y: 0 },
    ];
    const line = smooth(points, 5);
    for (const p of points) expect(line.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-9)).toBe(true);
    expect(line[line.length - 1]).toEqual(points[2]);
    for (let i = 1; i < line.length; i += 1) expect(lengthOf([line[i - 1]!, line[i]!])).toBeLessThanOrEqual(8);
  });

  it("returns to its first point when closed", () => {
    const line = smooth([{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 60 }, { x: 0, y: 60 }], 5, true);
    expect(line[line.length - 1]).toEqual(line[0]);
  });

  it("makes a band of the given width around a straight line", () => {
    const band = ribbon([{ x: 0, y: 0 }, { x: 50, y: 0 }], 10);
    expect(band).toEqual([{ x: 0, y: 5 }, { x: 50, y: 5 }, { x: 50, y: -5 }, { x: 0, y: -5 }]);
  });
});

describe("buildRoadNet", () => {
  it("gives two crossing streets one shared node at the crossing", () => {
    const net = buildRoadNet([street("a", [[0, 100], [300, 100]]), street("b", [[150, 0], [150, 220]])]);
    const shared = net.nodes.filter((n) => n.id.startsWith("x"));
    expect(shared).toHaveLength(1);
    expect(shared[0]).toMatchObject({ x: 150, y: 100 });
    for (const id of ["a", "b"]) {
      const touching = net.roads.filter((r) => r.id.startsWith(id + "-") && (r.fromNodeId === "x0" || r.toNodeId === "x0"));
      expect(touching).toHaveLength(2);
    }
  });

  it("joins a street that ends near another street to it, and cuts off a short overshoot", () => {
    const net = buildRoadNet([
      street("long", [[0, 0], [400, 0]]),
      street("near", [[200, 150], [200, 9]]),
      street("over", [[320, 150], [320, -8]]),
    ]);
    const shared = net.nodes.filter((n) => n.id.startsWith("x"));
    expect(shared.map((n) => [n.x, n.y])).toEqual(expect.arrayContaining([[200, 0], [320, 0]]));
    expect(shared).toHaveLength(2);
    // Nothing of "over" is left beyond the long street.
    expect(net.nodes.every((n) => n.y >= 0)).toBe(true);
  });

  it("cuts a curve into short pieces that turn little, with unique ids and known nodes", () => {
    const net = buildRoadNet([
      street("bend", [[0, 0], [120, 10], [200, 90], [210, 220]], { oneWay: true, kind: "main", width: 10 }),
    ]);
    const ids = new Set(net.nodes.map((n) => n.id));
    expect(new Set(net.roads.map((r) => r.id)).size).toBe(net.roads.length);
    for (const road of net.roads) {
      expect(ids.has(road.fromNodeId) && ids.has(road.toNodeId)).toBe(true);
      expect(road).toMatchObject({ kind: "main", width: 10, oneWay: true });
    }
    const chain = net.chains[0]!.points;
    expect(chain).toHaveLength(net.roads.length + 1);
    for (let i = 1; i < chain.length; i += 1) expect(lengthOf([chain[i - 1]!, chain[i]!])).toBeLessThanOrEqual(40);
    for (let i = 2; i < chain.length; i += 1) expect(totalTurn([chain[i - 2]!, chain[i - 1]!, chain[i]!])).toBeLessThan(25);
  });

  it("closes a closed street on its first node and keeps footpaths free of frontage", () => {
    const net = buildRoadNet([
      street("ring", [[0, 0], [100, 0], [100, 100], [0, 100]], { closed: true }),
      street("walk", [[300, 0], [400, 0]], { kind: "footpath", width: 4 }),
    ]);
    const ring = net.roads.filter((r) => r.id.startsWith("ring-"));
    expect(ring[0]!.fromNodeId).toBe(ring[ring.length - 1]!.toNodeId);
    expect(net.chains.map((c) => c.frontage)).toEqual([true, false]);
  });

  it("cuts a tight corner into shorter pieces than a straight stretch", () => {
    const net = buildRoadNet([street("hook", [[0, 0], [200, 0], [230, 30], [200, 60], [0, 60]])]);
    const chain = net.chains[0]!.points;
    const lengths = chain.slice(1).map((p, i) => lengthOf([chain[i]!, p]));
    expect(Math.min(...lengths)).toBeLessThan(15);
    expect(Math.max(...lengths)).toBeGreaterThan(24);
    for (let i = 2; i < chain.length; i += 1) expect(totalTurn([chain[i - 2]!, chain[i - 1]!, chain[i]!])).toBeLessThan(30);
  });

  it("runs a joined street straight into its junction, and never out of a node and back", () => {
    // "side" ends 12 units beside the point it aims at; "second" crosses close to that junction.
    const net = buildRoadNet([
      street("long", [[0, 0], [400, 0]]),
      street("side", [[150, 200], [160, 100], [212, 10]]),
      street("second", [[205, -80], [203, 90]]),
    ]);
    for (const road of net.roads) expect(road.fromNodeId).not.toBe(road.toNodeId);
    for (const chain of net.chains) {
      for (let i = 2; i < chain.points.length; i += 1) {
        expect(totalTurn([chain.points[i - 2]!, chain.points[i - 1]!, chain.points[i]!]), chain.id).toBeLessThan(45);
      }
    }
    const pairs = net.roads.map((r) => [r.fromNodeId, r.toNodeId].sort().join("|"));
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it("joins two streets that end together on a third to that third, not only to each other", () => {
    // Two ramps leave a highway at one point, one to each side; the point is 5 units beside the highway.
    const net = buildRoadNet([
      street("highway", [[0, 0], [400, 0]], { kind: "main", width: 16 }),
      street("ramp-a", [[200, 5], [230, 60], [300, 120]]),
      street("ramp-b", [[200, 5], [170, -60], [100, -120]]),
    ]);
    const meeting = net.nodes.filter((n) => n.id.startsWith("x"));
    expect(meeting).toHaveLength(1);
    expect(meeting[0]).toMatchObject({ y: 0 });
    const touching = (prefix: string): number =>
      net.roads.filter((r) => r.id.startsWith(prefix) && (r.fromNodeId === meeting[0]!.id || r.toNodeId === meeting[0]!.id)).length;
    expect(touching("highway-")).toBe(2);
    expect(touching("ramp-a-")).toBe(1);
    expect(touching("ramp-b-")).toBe(1);
  });

  it("gives the same net for the same streets", () => {
    const streets = [street("a", [[0, 100], [300, 120]]), street("b", [[150, 0], [140, 220]])];
    expect(buildRoadNet(streets)).toEqual(buildRoadNet(streets));
  });
});

describe("a street that passes over another", () => {
  // A long street west to east, and one north to south that crosses it in the middle.
  const across = (extra: Partial<StreetPlan> = {}) => street("across", [[0, 500], [500, 500], [1000, 500]], { kind: "main", width: 14, ...extra });
  const down = street("down", [[500, 0], [500, 500], [500, 1000]], { kind: "main", width: 14 });
  const heightOf = (net: ReturnType<typeof buildRoadNet>, id: string): number => net.nodes.find((n) => n.id === id)?.elevation ?? 0;

  it("crosses at a shared node when neither is over the other", () => {
    const net = buildRoadNet([across(), down]);
    expect(net.overpasses).toEqual([]);
    const ids = (chain: string): string[] => net.chains.find((c) => c.id === chain)!.nodeIds!;
    expect(ids("across").filter((id) => ids("down").includes(id))).toHaveLength(1);
    expect(net.nodes.every((n) => n.elevation === undefined)).toBe(true);
  });

  it("gets no shared node, and the crossing is noted once", () => {
    const net = buildRoadNet([across({ over: ["down"] }), down]);
    expect(net.overpasses).toEqual([{ over: "across", under: "down", point: { x: 500, y: 500 } }]);
    const ids = (chain: string): string[] => net.chains.find((c) => c.id === chain)!.nodeIds!;
    expect(ids("across").filter((id) => ids("down").includes(id))).toEqual([]);
    // No road of one street ends on a node of the other.
    const downIds = new Set(ids("down"));
    for (const road of net.roads.filter((r) => r.id.startsWith("across-"))) {
      expect(downIds.has(road.fromNodeId) || downIds.has(road.toNodeId)).toBe(false);
    }
    // It does not matter which of the two is listed first.
    expect(buildRoadNet([down, across({ over: ["down"] })]).overpasses).toHaveLength(1);
  });

  it("rises to a level deck over the crossing and is on the ground far from it; the street below stays down", () => {
    const net = buildRoadNet([across({ over: ["down"] }), down]);
    const chain = net.chains.find((c) => c.id === "across")!;
    const heights = chain.points.map((p, k) => ({ x: p.x, h: heightOf(net, chain.nodeIds![k]!) }));
    for (const { x, h } of heights) {
      const away = Math.abs(x - 500);
      if (away <= OVERPASS_LEVEL) expect(h, String(x)).toBe(OVERPASS_HEIGHT);
      else if (away >= OVERPASS_LEVEL + OVERPASS_RAMP) expect(h, String(x)).toBe(0);
      else {
        expect(h, String(x)).toBeGreaterThanOrEqual(0);
        expect(h, String(x)).toBeLessThanOrEqual(OVERPASS_HEIGHT);
      }
    }
    expect(Math.max(...heights.map((v) => v.h))).toBe(OVERPASS_HEIGHT);
    expect(heights[0]!.h).toBe(0);
    expect(heights[heights.length - 1]!.h).toBe(0);
    // The climb never jumps: neighbours differ by less than the deck's height.
    for (let k = 1; k < heights.length; k += 1) expect(Math.abs(heights[k]!.h - heights[k - 1]!.h)).toBeLessThan(OVERPASS_HEIGHT);
    const below = net.chains.find((c) => c.id === "down")!;
    expect(below.nodeIds!.map((id) => heightOf(net, id))).toEqual(below.nodeIds!.map(() => 0));
  });

  it("lets a ramp that ends on the deck join it at the deck's height", () => {
    const ramp = street("ramp", [[540, 500], [600, 560], [640, 700]]);
    const net = buildRoadNet([across({ over: ["down"] }), down, ramp]);
    const ids = (chain: string): string[] => net.chains.find((c) => c.id === chain)!.nodeIds!;
    const shared = ids("ramp").filter((id) => ids("across").includes(id));
    expect(shared).toHaveLength(1);
    expect(heightOf(net, shared[0]!)).toBe(OVERPASS_HEIGHT);
    // Its far end is its own node, on the ground.
    const far = ids("ramp").find((id) => !shared.includes(id) && net.nodes.find((n) => n.id === id)!.y > 690)!;
    expect(heightOf(net, far)).toBe(0);
  });
});

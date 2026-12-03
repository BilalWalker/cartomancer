// City-buildings task 6.1 (requirements 15.1 to 15.4): the whole floor is
// inside the canvas at 375 px width on load, after a resize, and when the
// canvas starts with no size. This drives the real kit Full_Map on a fake
// canvas with a frame queue, and reads the world point under screen points
// through the handle's `select`.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { asImageHandle, isViewError } from "@kit/index.js";
import type { FullMapHandle, FullMapSelection, ImageEntry } from "@kit/index.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mountFloorView } from "../src/floor-view.js";
import { Game } from "../src/game.js";

const clinicText = readFileSync(
  fileURLToPath(new URL("../maps/clinic.map.json", import.meta.url)),
  "utf8",
);
const clinic = JSON.parse(clinicText) as {
  nodes: Array<{ x: number; y: number }>;
  places: Array<{ x: number; y: number }>;
  blockedAreas: Array<{ polygon: Array<{ x: number; y: number }> }>;
};
const points = [
  ...clinic.nodes,
  ...clinic.places,
  ...clinic.blockedAreas.flatMap((area) => area.polygon),
];
const floor = {
  minX: Math.min(...points.map((p) => p.x)),
  maxX: Math.max(...points.map((p) => p.x)),
  minY: Math.min(...points.map((p) => p.y)),
  maxY: Math.max(...points.map((p) => p.y)),
};

const pictureEntry: ImageEntry = { image: asImageHandle({ id: "p" }), width: 1200, height: 900 };

interface FakeCanvas {
  clientWidth: number;
  clientHeight: number;
  width: number;
  height: number;
  style: Record<string, string>;
}

function makeCanvas(clientWidth: number, clientHeight: number): FakeCanvas & HTMLCanvasElement {
  const context = new Proxy(
    {},
    {
      get: (target, name) =>
        name in target
          ? (target as Record<string | symbol, unknown>)[name]
          : name === "measureText"
            ? () => ({ width: 10 })
            : () => undefined,
      set: (target, name, value) => {
        (target as Record<string | symbol, unknown>)[name] = value;
        return true;
      },
    },
  );
  const canvas = {
    clientWidth,
    clientHeight,
    width: 0,
    height: 0,
    style: {},
    getContext: () => context,
    setAttribute: () => undefined,
    removeAttribute: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  };
  return canvas as unknown as FakeCanvas & HTMLCanvasElement;
}

let queue: Array<() => void> = [];
const previousFrame = (globalThis as Record<string, unknown>)["requestAnimationFrame"];
const previousCancel = (globalThis as Record<string, unknown>)["cancelAnimationFrame"];
const previousOffscreen = (globalThis as Record<string, unknown>)["OffscreenCanvas"];

beforeEach(() => {
  queue = [];
  // The kit makes its still layers on an offscreen canvas; give it a fake one.
  (globalThis as Record<string, unknown>)["OffscreenCanvas"] = class {
    constructor(
      public width: number,
      public height: number,
    ) {
      return Object.assign(makeCanvas(width, height), { width, height });
    }
  };
  (globalThis as Record<string, unknown>)["requestAnimationFrame"] = (callback: (t: number) => void) => {
    queue.push(() => callback(0));
    return queue.length;
  };
  (globalThis as Record<string, unknown>)["cancelAnimationFrame"] = () => undefined;
});

afterEach(() => {
  (globalThis as Record<string, unknown>)["requestAnimationFrame"] = previousFrame;
  (globalThis as Record<string, unknown>)["cancelAnimationFrame"] = previousCancel;
  (globalThis as Record<string, unknown>)["OffscreenCanvas"] = previousOffscreen;
});

/** Runs the frames that are queued now, then the ones they queue, a few times over. */
function frames(count = 5): void {
  for (let i = 0; i < count; i += 1) {
    const now = queue;
    queue = [];
    for (const run of now) run();
  }
}

async function setup(width: number, height: number) {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  const canvas = makeCanvas(width, height);
  const shown: string[] = [];
  const state = { onResize: (): void => {} };
  const floorView = await mountFloorView({
    engine: game.getEngine()!,
    canvas,
    liveRegion: {
      textContent: "",
      setAttribute: () => undefined,
      removeAttribute: () => undefined,
    } as unknown as HTMLElement,
    loadPicture: () => Promise.resolve(pictureEntry),
    show: (text) => shown.push(text),
    hasSize: () => canvas.clientWidth > 0 && canvas.clientHeight > 0,
    watchResize: (callback) => void (state.onResize = callback),
    nextFrame: (callback) => void requestAnimationFrame(() => callback()),
  } as Parameters<typeof mountFloorView>[0]);
  const resizeTo = (w: number, h: number): void => {
    canvas.clientWidth = w;
    canvas.clientHeight = h;
    state.onResize();
    frames();
  };
  return { canvas, shown, floorView, resizeTo };
}

function worldAt(handle: FullMapHandle, x: number, y: number): { x: number; y: number } {
  const result = handle.select({ x, y });
  if (isViewError(result)) throw new Error(result.message);
  const selection: FullMapSelection = result.selection;
  if (selection.kind !== "point") throw new Error("a place was hit at " + x + "," + y);
  return selection.point;
}

/** The whole floor extent, top included, is inside the canvas. */
function expectFloorInside(handle: FullMapHandle, width: number, height: number): void {
  // A selection too far from every road is refused, so the corners are not
  // selected: two points near the centre give the scale, and the corners follow.
  const cx = width / 2;
  const cy = height / 2;
  // The second point must be bare floor: with the plan drawn larger, a fixed
  // offset can land on a Room, which answers with the Room and not a point.
  const a = worldAt(handle, cx, cy);
  let offset = 0;
  let b = a;
  for (const tried of [40, 30, 20, 12, 6, 3]) {
    const result = handle.select({ x: cx + tried, y: cy + tried });
    if (isViewError(result) || result.selection.kind !== "point") continue;
    offset = tried;
    b = result.selection.point;
    break;
  }
  expect(offset).toBeGreaterThan(0);
  const scale = offset / (b.x - a.x);
  const topLeft = { x: a.x - cx / scale, y: a.y - cy / scale };
  const bottomRight = { x: a.x + (width - cx) / scale, y: a.y + (height - cy) / scale };
  expect(topLeft.y).toBeLessThanOrEqual(floor.minY);
  expect(bottomRight.y).toBeGreaterThanOrEqual(floor.maxY);
  expect(topLeft.x).toBeLessThanOrEqual(floor.minX);
  expect(bottomRight.x).toBeGreaterThanOrEqual(floor.maxX);
}

describe("the floor fits inside the canvas at 375 px", () => {
  it("on load", async () => {
    const s = await setup(375, 400);
    frames();
    expectFloorInside(s.floorView.handle!, 375, 400);
    expect(s.shown).toEqual([]);
  });

  it("after a resize", async () => {
    const s = await setup(800, 600);
    frames();
    s.resizeTo(375, 400);
    expectFloorInside(s.floorView.handle!, 375, 400);
    s.resizeTo(375, 300);
    expectFloorInside(s.floorView.handle!, 375, 300);
    expect(s.shown).toEqual([]);
  });

  it("when the canvas starts with no size", async () => {
    const s = await setup(0, 0);
    frames();
    expect(s.shown).toEqual([]);
    s.resizeTo(800, 600);
    expectFloorInside(s.floorView.handle!, 800, 600);
    // The layout then settles at the phone width: the floor still fits.
    s.resizeTo(375, 400);
    expectFloorInside(s.floorView.handle!, 375, 400);
    expect(s.shown).toEqual([]);
  });
});

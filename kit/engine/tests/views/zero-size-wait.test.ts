// K3: a mount on a canvas with a CSS width or height of 0 waits, without an error and without
// drawing, and starts when the size becomes usable (resize observer, or the next frame reading
// the size). A non-zero size outside 1 to 16384 is still a ViewError.
// **Validates: Requirements 15.1, 15.2, 15.3, 15.4, 15.5**

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  mountFullMap,
  mountMinimap,
  mountTiltedView,
  type MinimapMountOptions,
} from "../../src/views/mount.js";
import { isViewError, type Notice, type ViewError } from "../../src/views/view-errors.js";
import {
  FakeDestinationEngine,
  FakeEngine,
  FakeInputCanvas,
  makeStandIns,
  type StandIns,
} from "./helpers/stand-ins.js";

type Kind = "minimap" | "fullMap" | "tilted";
const KINDS: Kind[] = ["minimap", "fullMap", "tilted"];

interface Mounted {
  canvas: FakeInputCanvas;
  stand: StandIns;
  notices: Notice[];
  handle: { destroy(): void; resize(): ViewError | undefined } & Record<string, unknown>;
  engine: FakeEngine;
}

/** Notices about the canvas size; the sample map also gives unrelated picture notices once drawn. */
function sizeNotices(notices: Notice[]): Notice[] {
  return notices.filter((n) => /size|viewport|CSS|width|height/i.test(n.message));
}

function mountKind(
  kind: Kind,
  width: number,
  height: number,
  extra: { withObserver?: boolean } = {},
): Mounted | ViewError {
  const canvas = new FakeInputCanvas(width, height);
  const stand = makeStandIns();
  const notices: Notice[] = [];
  const engine = new FakeDestinationEngine();
  const services =
    extra.withObserver === false
      ? { ...stand.services, createResizeObserver: () => ({ observe(): void {}, disconnect(): void {} }) }
      : stand.services;
  const options: MinimapMountOptions = { services, onNotice: (n) => notices.push(n) };
  const result =
    kind === "minimap"
      ? mountMinimap(canvas, engine, options)
      : kind === "fullMap"
        ? mountFullMap(canvas, engine, options)
        : mountTiltedView(canvas, engine, options);
  if (isViewError(result)) return result;
  return { canvas, stand, notices, handle: result as unknown as Mounted["handle"], engine };
}

function mounted(kind: Kind, width: number, height: number, extra?: { withObserver?: boolean }): Mounted {
  const result = mountKind(kind, width, height, extra);
  if (isViewError(result)) throw new Error(`mount failed: ${result.message}`);
  return result;
}

describe("a mount on a canvas with a CSS size of 0 waits", () => {
  for (const kind of KINDS) {
    for (const [w, h] of [[0, 100], [100, 0], [0, 0]] as const) {
      it(`${kind} ${w}x${h}: returns a handle, draws nothing, then draws when the observer sees a usable size`, () => {
        const m = mounted(kind, w, h);
        m.stand.scheduler.runFrame(0);
        m.stand.scheduler.runFrame(16);
        expect(m.canvas.context.calls).toBe(0);
        expect(sizeNotices(m.notices)).toEqual([]);
        expect(m.canvas.width).toBe(300); // pixel size untouched
        m.canvas.clientWidth = 200;
        m.canvas.clientHeight = 150;
        m.stand.observers.fire();
        const afterFire = m.canvas.context.calls; // only the pixel-ratio transform, no drawing
        expect(m.notices).toEqual([]);
        m.stand.scheduler.runFrame(32);
        expect(m.canvas.context.calls).toBeGreaterThan(afterFire + 5);
        expect(m.canvas.width).toBe(200);
        expect(sizeNotices(m.notices)).toEqual([]);
      });
    }

    it(`${kind}: starts from the next frame alone, with no resize observer`, () => {
      const m = mounted(kind, 0, 0, { withObserver: false });
      m.stand.scheduler.runFrame(0);
      expect(m.canvas.context.calls).toBe(0);
      m.canvas.clientWidth = 180;
      m.canvas.clientHeight = 120;
      m.stand.scheduler.runFrame(16);
      expect(m.canvas.context.calls).toBeGreaterThan(0);
      expect(m.canvas.width).toBe(180);
      expect(sizeNotices(m.notices)).toEqual([]);
    });

    it(`${kind}: resize() while waiting reads the size again`, () => {
      const m = mounted(kind, 0, 50);
      expect(m.handle.resize()).toBeUndefined();
      m.canvas.clientWidth = 90;
      m.canvas.clientHeight = 60;
      expect(m.handle.resize()).toBeUndefined();
      expect(m.canvas.width).toBe(90);
      m.stand.scheduler.runFrame(0);
      expect(m.canvas.context.calls).toBeGreaterThan(0);
    });

    it(`${kind}: destroy() while waiting leaves nothing behind`, () => {
      const m = mounted(kind, 0, 0);
      m.stand.scheduler.runFrame(0);
      m.handle.destroy();
      expect(m.stand.scheduler.pending).toBe(0);
      expect(m.canvas.openListeners).toBe(0);
      expect(m.canvas.attributes.size).toBe(0);
      expect(m.stand.observers.active).toBe(0);
      expect(m.stand.motion.open).toBe(0);
      expect(m.canvas.context.calls).toBe(0);
    });

    it(`${kind}: a size that becomes 0 later keeps the last state, skips drawing, and resumes`, () => {
      const m = mounted(kind, 200, 200);
      m.stand.scheduler.runFrame(0);
      const drawn = m.canvas.context.calls;
      expect(drawn).toBeGreaterThan(0);
      m.canvas.clientHeight = 0;
      m.stand.scheduler.runFrame(16);
      m.stand.scheduler.runFrame(32);
      expect(m.canvas.context.calls).toBe(drawn);
      expect(sizeNotices(m.notices)).toEqual([]);
      expect(m.canvas.height).toBe(200);
      m.canvas.clientHeight = 100;
      m.canvas.clientWidth = 160;
      m.stand.scheduler.runFrame(48);
      expect(m.canvas.context.calls).toBeGreaterThan(drawn);
      expect(m.canvas.width).toBe(160);
      expect(m.canvas.height).toBe(100);
      expect(sizeNotices(m.notices)).toEqual([]);
    });
  }

  it("controls that need the view say it is not ready while waiting; settings are held", () => {
    const canvas = new FakeInputCanvas(0, 0);
    const stand = makeStandIns();
    const full = mountFullMap(canvas, new FakeDestinationEngine(), { services: stand.services });
    if (isViewError(full)) throw new Error(full.message);
    const error = full.pan(1, 1);
    expect(isViewError(error)).toBe(true);
    expect((error as ViewError).message).toContain("not ready");

    const mini = mountMinimap(new FakeInputCanvas(0, 10), new FakeEngine(), { services: makeStandIns().services });
    if (isViewError(mini)) throw new Error(mini.message);
    expect(mini.setZoom(2)).toBeUndefined();
    expect(isViewError(mini.setZoom(99))).toBe(true);
  });
});

describe("property: what a CSS size does at mount", () => {
  const usable = fc.integer({ min: 1, max: 16384 });
  const outside = fc.oneof(
    fc.integer({ min: 16385, max: 1_000_000 }),
    fc.integer({ min: -1_000_000, max: -1 }),
    fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0.5),
  );
  const side = fc.oneof(usable, outside, fc.constant(0));
  const kind = fc.constantFrom(...KINDS);

  it("0 in either direction waits, 1 to 16384 mounts, anything else is a ViewError naming the side", () => {
    fc.assert(
      fc.property(kind, side, side, (k, w, h) => {
        const result = mountKind(k, w, h);
        const isBad = (v: number): boolean => v !== 0 && !(Number.isFinite(v) && v >= 1 && v <= 16384);
        if (isBad(w) || isBad(h)) {
          expect(isViewError(result)).toBe(true);
          const message = (result as ViewError).message;
          expect(message).toContain(isBad(w) ? "viewport width" : "viewport height");
          expect(message).toContain("1 to 16384");
          return;
        }
        expect(isViewError(result)).toBe(false);
        const m = result as Mounted;
        m.stand.scheduler.runFrame(0);
        if (w === 0 || h === 0) expect(m.canvas.context.calls).toBe(0);
        else expect(m.canvas.context.calls).toBeGreaterThan(0);
        if (w === 0 || h === 0) expect(m.notices).toEqual([]);
        m.handle.destroy();
        expect(m.stand.scheduler.pending).toBe(0);
        expect(m.canvas.openListeners).toBe(0);
        expect(m.stand.observers.active).toBe(0);
      }),
      { numRuns: 200 },
    );
  });

  it("a bad size at mount leaves nothing behind", () => {
    fc.assert(
      fc.property(kind, outside, usable, (k, bad, good) => {
        const canvas = new FakeInputCanvas(bad, good);
        const stand = makeStandIns();
        const engine = new FakeDestinationEngine();
        const options = { services: stand.services };
        const result =
          k === "minimap"
            ? mountMinimap(canvas, engine, options)
            : k === "fullMap"
              ? mountFullMap(canvas, engine, options)
              : mountTiltedView(canvas, engine, options);
        expect(isViewError(result)).toBe(true);
        expect(stand.scheduler.requested).toBe(0);
        expect(stand.observers.created).toBe(0);
        expect(canvas.openListeners).toBe(0);
        expect(canvas.attributes.size).toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});

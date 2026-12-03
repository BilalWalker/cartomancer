import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe };

// The page exposes no camera, so the check compares pixels: the patch of the
// tilted full map under the pointer at the press must be found again under the
// pointer at the release. With the drag start point missing, the tilted pan
// moves the ground by a different amount at the pointer than the pointer itself
// and the patch ends up tens of pixels away.

const PATCH = 10; // half size of the compared patch, in canvas pixels
const SEARCH = 12; // how far around the release point the patch is looked for
const MAX_OFFSET_PX = 3;
const REST_BEFORE_RELEASE_MS = 250; // longer than the stretch of a drag the glide reads its speed from

function state(page: Page): Promise<ProbeState> {
  return page.evaluate(() => (window as ProbeWindow).__cityRun!.getState());
}

interface Canvas {
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
}

function canvasBox(page: Page): Promise<Canvas> {
  return page.evaluate(() => {
    const c = document.getElementById("full-map") as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, scale: c.width / r.width };
  });
}

/** A checksum of the whole canvas, used to wait until the picture is still. */
function checksum(page: Page): Promise<number> {
  return page.evaluate(() => {
    const c = document.getElementById("full-map") as HTMLCanvasElement;
    const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 61) sum = (sum * 31 + data[i]!) % 1_000_003;
    return sum;
  });
}

async function waitStill(page: Page): Promise<void> {
  let previous = -1;
  await expect
    .poll(
      async () => {
        const now = await checksum(page);
        const still = now === previous;
        previous = now;
        return still;
      },
      { timeout: 10_000, intervals: [150] },
    )
    .toBe(true);
}

/** The textured point (CSS px inside the canvas) below the horizon with the most variation. */
function texturedPoint(page: Page): Promise<{ x: number; y: number }> {
  return page.evaluate((half) => {
    const c = document.getElementById("full-map") as HTMLCanvasElement;
    const ctx = c.getContext("2d")!;
    const k = c.width / c.getBoundingClientRect().width;
    let best = { x: c.width / 2, y: c.height * 0.7, v: -1 };
    for (let fy = 0.55; fy <= 0.85; fy += 0.05) {
      for (let fx = 0.3; fx <= 0.7; fx += 0.05) {
        const x = Math.round(c.width * fx);
        const y = Math.round(c.height * fy);
        const d = ctx.getImageData(x - half, y - half, 2 * half + 1, 2 * half + 1).data;
        let mean = 0;
        for (let i = 0; i < d.length; i += 4) mean += d[i]! + d[i + 1]! + d[i + 2]!;
        mean /= d.length / 4;
        let v = 0;
        for (let i = 0; i < d.length; i += 4) v += Math.abs(d[i]! + d[i + 1]! + d[i + 2]! - mean);
        if (v > best.v) best = { x, y, v };
      }
    }
    return { x: best.x / k, y: best.y / k };
  }, PATCH);
}

/** Snapshot of the patch around a canvas point (CSS px), as a plain number array. */
function patchAt(page: Page, p: { x: number; y: number }): Promise<number[]> {
  return page.evaluate(
    ({ p, half }) => {
      const c = document.getElementById("full-map") as HTMLCanvasElement;
      const k = c.width / c.getBoundingClientRect().width;
      const x = Math.round(p.x * k);
      const y = Math.round(p.y * k);
      return Array.from(c.getContext("2d")!.getImageData(x - half, y - half, 2 * half + 1, 2 * half + 1).data);
    },
    { p, half: PATCH },
  );
}

/** The offset (canvas px) around `p` at which the patch matches best. */
function bestOffset(page: Page, patch: number[], p: { x: number; y: number }): Promise<{ dx: number; dy: number; sad: number }> {
  return page.evaluate(
    ({ patch, p, half, search }) => {
      const c = document.getElementById("full-map") as HTMLCanvasElement;
      const k = c.width / c.getBoundingClientRect().width;
      const ctx = c.getContext("2d")!;
      const cx = Math.round(p.x * k);
      const cy = Math.round(p.y * k);
      let best = { dx: 0, dy: 0, sad: Infinity };
      for (let dy = -search; dy <= search; dy++) {
        for (let dx = -search; dx <= search; dx++) {
          const d = ctx.getImageData(cx + dx - half, cy + dy - half, 2 * half + 1, 2 * half + 1).data;
          let sad = 0;
          for (let i = 0; i < d.length; i += 4) {
            sad += Math.abs(d[i]! - patch[i]!) + Math.abs(d[i + 1]! - patch[i + 1]!) + Math.abs(d[i + 2]! - patch[i + 2]!);
          }
          if (sad < best.sad) best = { dx: dx / k, dy: dy / k, sad };
        }
      }
      return best;
    },
    { patch, p, half: PATCH, search: SEARCH },
  );
}

test("a real mouse drag on the tilted full map keeps the grabbed ground under the pointer", async ({ page }) => {
  const problems = collectProblems(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");

  await page.keyboard.press("m");
  await expect.poll(() => state(page).then((s) => s.overlayOpen), { timeout: 5_000 }).toBe(true);
  await waitStill(page);

  const box = await canvasBox(page);
  const press = await texturedPoint(page);
  const before = await patchAt(page, press);
  const release = { x: press.x + 40, y: press.y - 30 };

  await page.mouse.move(box.left + press.x, box.top + press.y);
  await page.mouse.down();
  await page.mouse.move(box.left + press.x + 20, box.top + press.y - 15, { steps: 5 });
  await page.mouse.move(box.left + release.x, box.top + release.y, { steps: 5 });
  // The pointer rests before the release. Let go while still moving, the map
  // glides on and carries the patch away; how fast the moves above arrive
  // depends on the machine.
  await page.waitForTimeout(REST_BEFORE_RELEASE_MS);
  await page.mouse.up();
  await waitStill(page);

  const found = await bestOffset(page, before, release);
  expect(Math.abs(found.dx), `patch found ${found.dx}, ${found.dy} px from the pointer`).toBeLessThanOrEqual(MAX_OFFSET_PX);
  expect(Math.abs(found.dy), `patch found ${found.dx}, ${found.dy} px from the pointer`).toBeLessThanOrEqual(MAX_OFFSET_PX);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

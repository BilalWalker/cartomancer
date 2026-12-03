import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { HeroProbeState, HeroTestProbe } from "../src/dom/test-probe";

// The Opening_Frame (Requirements 1.13, 1.14): the first frame drawn on #hero-canvas while the
// Framed_Gate is open is already at the Follow_Range with the Vehicle on the Vehicle_Row. Nothing
// here is loosened to pass: a failing number is a finding about the product.

type ProbeWindow = Window & {
  __test?: HeroTestProbe;
  __firstFramed?: { state: HeroProbeState; at: number };
  __sawUnframedDraw?: boolean;
  __shownAt?: number;
};

/**
 * Wraps the 2D drawing calls. A call on the Hero canvas while `data-framed` is "true" records the
 * probe state once; a call while it is "false" is noted (the canvas is hidden then, so no visitor
 * sees it).
 */
async function recordFirstFramedDraw(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as ProbeWindow;
    const proto = CanvasRenderingContext2D.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const name of ["fillRect", "clearRect", "drawImage", "fill", "stroke", "fillText"]) {
      const original = proto[name]!;
      proto[name] = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
        const canvas = this.canvas;
        if (canvas.id === "hero-canvas") {
          if (canvas.getAttribute("data-framed") === "true") {
            if (w.__firstFramed === undefined && w.__test !== undefined) {
              w.__firstFramed = { state: w.__test.getState(), at: performance.now() };
            }
          } else {
            w.__sawUnframedDraw = true;
          }
        }
        return original.apply(this, args);
      };
    }
  });
}

async function firstFramedDraw(page: Page): Promise<{ state: HeroProbeState; at: number }> {
  await page.waitForFunction(() => (window as ProbeWindow).__firstFramed !== undefined, undefined, { timeout: 10_000 });
  return page.evaluate(() => (window as ProbeWindow).__firstFramed!);
}

function check(page: Page, state: HeroProbeState): void {
  const wide = page.viewportSize()!.width >= 1280;
  expect(state.framed).toBe(true);
  // 3 blocks across on the wide canvas, 1.4 on the phone (heroBlocksAcross), within an eighth.
  const wanted = wide ? 3 : 1.4;
  expect(state.blocksAcross!).toBeGreaterThanOrEqual(wanted * 0.875);
  expect(state.blocksAcross!).toBeLessThanOrEqual(wanted * 1.125);
  expect(state.vehicleRow!).toBeGreaterThanOrEqual(0.55);
  expect(state.vehicleRow!).toBeLessThanOrEqual(0.65);
}

/** Forces the document hidden or visible and fires `visibilitychange`, as a tab switch does. */
async function setVisibility(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((hide) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hide ? "hidden" : "visible") });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hide });
    if (!hide) (window as ProbeWindow).__shownAt = performance.now();
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("the first framed draw after load is at the Follow_Range with the Vehicle on its row", async ({ page }) => {
  await recordFirstFramedDraw(page);
  await page.goto("/?test");
  const first = await firstFramedDraw(page);
  check(page, first.state);
});

test("a page loaded in a hidden tab draws its first framed frame within 1 second of being shown", async ({ page }) => {
  await recordFirstFramedDraw(page);
  await page.addInitScript(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await page.goto("/?test");
  await page.waitForFunction(() => (window as ProbeWindow).__test !== undefined);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as ProbeWindow).__firstFramed)).toBeUndefined();
  await setVisibility(page, false);
  const first = await firstFramedDraw(page);
  check(page, first.state);
  const shownAt = await page.evaluate(() => (window as ProbeWindow).__shownAt!);
  expect(first.at - shownAt).toBeLessThan(1000);
});

test("after a hide and a show again the first framed draw is at the Follow_Range with the Vehicle on its row", async ({
  page,
}) => {
  await recordFirstFramedDraw(page);
  await page.goto("/?test");
  await firstFramedDraw(page);
  await page.evaluate(() => {
    (window as ProbeWindow).__firstFramed = undefined;
  });
  await setVisibility(page, true);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.getElementById("hero-canvas")!.getAttribute("data-framed"))).toBe("false");
  await setVisibility(page, false);
  const first = await firstFramedDraw(page);
  check(page, first.state);
  const shownAt = await page.evaluate(() => (window as ProbeWindow).__shownAt!);
  expect(first.at - shownAt).toBeLessThan(1000);
});

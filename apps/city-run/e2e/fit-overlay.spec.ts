import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe };

/** The share of the canvas width kept free on each side by the fit (5 percent) and the allowed slack. */
const MARGIN_FRACTION = 0.05;
const SLACK_PX = 8;

interface Content {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function state(page: Page): Promise<ProbeState> {
  return page.evaluate(() => (window as ProbeWindow).__cityRun!.getState());
}

/** The empty space around the drawn city: pixels that differ from the corner pixel count as drawn. */
function measure(page: Page): Promise<Content> {
  return page.evaluate(() => {
    const canvas = document.getElementById("full-map") as HTMLCanvasElement;
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext("2d")!;
    context.drawImage(canvas, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    const reference = [data[0]!, data[1]!, data[2]!];
    const differs = (i: number): boolean =>
      Math.abs(data[i]! - reference[0]!) + Math.abs(data[i + 1]! - reference[1]!) + Math.abs(data[i + 2]! - reference[2]!) > 24;
    let left = copy.width;
    let right = -1;
    let top = copy.height;
    let bottom = -1;
    for (let y = 0; y < copy.height; y++) {
      for (let x = 0; x < copy.width; x++) {
        if (!differs((y * copy.width + x) * 4)) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
    const ratio = copy.width / canvas.getBoundingClientRect().width;
    return {
      width: canvas.getBoundingClientRect().width,
      height: canvas.getBoundingClientRect().height,
      left: left / ratio,
      right: (copy.width - 1 - right) / ratio,
      top: top / ratio,
      bottom: (copy.height - 1 - bottom) / ratio,
    };
  });
}

async function openOverlay(page: Page): Promise<void> {
  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");
  await page.keyboard.press("m");
  await expect.poll(() => page.evaluate(() => document.getElementById("map-overlay")!.hidden), { timeout: 5_000 }).toBe(false);
  // A frame to draw the map.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

/** The city fills the width inside the margin; the bands above and below are what the aspect ratio forces. */
function expectFilled(content: Content): void {
  const margin = MARGIN_FRACTION * content.width;
  // Only the left side is measured: place names run to the right of their dots and
  // may pass the right edge of the map, and road edges and shadows add a few pixels.
  expect(content.left).toBeGreaterThanOrEqual(margin - SLACK_PX);
  expect(content.left).toBeLessThanOrEqual(margin + 0.02 * content.width);
  // Centred between top and bottom, and no band reaching beyond the half of the canvas that the shape cannot fill.
  expect(Math.abs(content.top - content.bottom)).toBeLessThanOrEqual(0.06 * content.height);
  expect(content.top).toBeLessThan(0.45 * content.height);
}

test("the tilted full map fills the overlay on load and after a resize", async ({ page }, info) => {
  const problems = collectProblems(page);
  const size = page.viewportSize()!;
  await openOverlay(page);
  const loaded = await measure(page);
  info.annotations.push({ type: "bands-on-load", description: JSON.stringify(loaded) });
  console.log("fit-overlay on load", JSON.stringify(loaded));
  await page.screenshot({ path: `test-results/fit-load-${size.width}.png` });
  expectFilled(loaded);

  // A new size: the map is fitted again.
  const resized = { width: Math.round(size.width * 0.6), height: Math.round(size.height * 0.9) };
  await page.setViewportSize(resized);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const after = await measure(page);
  info.annotations.push({ type: "bands-after-resize", description: JSON.stringify(after) });
  console.log("fit-overlay after resize", JSON.stringify(after));
  await page.screenshot({ path: `test-results/fit-resize-${resized.width}.png` });
  expectFilled(after);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

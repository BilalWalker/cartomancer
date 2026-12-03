import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe };

/** The share of the canvas kept free on each side by the kit's fit (5 percent) and the allowed slack. */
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

async function frames(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function openOverlay(page: Page): Promise<void> {
  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");
  await page.keyboard.press("m");
  await expect.poll(() => page.evaluate(() => document.getElementById("map-overlay")!.hidden), { timeout: 5_000 }).toBe(false);
  // A frame to draw the map.
  await frames(page);
}

/** After opening on the player the city reaches all four canvas edges: no empty bands. */
function expectReachesEdges(content: Content): void {
  expect(content.left).toBeLessThanOrEqual(SLACK_PX);
  expect(content.right).toBeLessThanOrEqual(SLACK_PX);
  expect(content.top).toBeLessThanOrEqual(SLACK_PX);
  expect(content.bottom).toBeLessThanOrEqual(SLACK_PX);
}

/** The whole city lies inside the margin the kit's fit leaves. */
function expectWholeInsideMargin(content: Content): void {
  const marginX = MARGIN_FRACTION * content.width - SLACK_PX;
  const marginY = MARGIN_FRACTION * content.height - SLACK_PX;
  // The right side is not measured: place names run to the right of their dots and may pass the right edge of the city.
  expect(content.left).toBeGreaterThanOrEqual(marginX);
  expect(content.top).toBeGreaterThanOrEqual(marginY);
  expect(content.bottom).toBeGreaterThanOrEqual(marginY);
}

test("the full map opens on the player with the city reaching all four edges, F shows the whole city, F again returns", async ({ page }, info) => {
  const problems = collectProblems(page);
  const size = page.viewportSize()!;
  await openOverlay(page);
  const whole = page.locator("#map-whole");
  await expect(whole).toHaveText("Show whole city");

  const opened = await measure(page);
  info.annotations.push({ type: "on-open", description: JSON.stringify(opened) });
  console.log("fit-overlay on open", JSON.stringify(opened));
  await page.screenshot({ path: `test-results/fit-open-${size.width}.png` });
  expectReachesEdges(opened);

  await page.keyboard.press("f");
  await frames(page);
  await expect(whole).toHaveText("Follow me");
  const wholeCity = await measure(page);
  info.annotations.push({ type: "whole-city", description: JSON.stringify(wholeCity) });
  console.log("fit-overlay whole city", JSON.stringify(wholeCity));
  await page.screenshot({ path: `test-results/fit-whole-${size.width}.png` });
  expectWholeInsideMargin(wholeCity);

  await page.keyboard.press("f");
  await frames(page);
  await expect(whole).toHaveText("Show whole city");
  const back = await measure(page);
  info.annotations.push({ type: "back-on-player", description: JSON.stringify(back) });
  console.log("fit-overlay back on player", JSON.stringify(back));
  expectReachesEdges(back);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("the Show whole city button does what F does, and Tab reaches it inside the overlay", async ({ page }) => {
  const problems = collectProblems(page);
  await openOverlay(page);
  await page.locator("#map-whole").focus();
  await page.keyboard.press("Enter");
  await frames(page);
  await expect(page.locator("#map-whole")).toHaveText("Follow me");
  expectWholeInsideMargin(await measure(page));
  // Tab from the button goes to Close, then through the camera buttons, then wraps to the map, so focus never leaves the overlay.
  for (const id of ["map-close", "map-turn-left", "map-turn-right", "map-tilt-more", "map-tilt-less", "map-flat", "full-map"]) {
    await page.keyboard.press("Tab");
    await expect(page.locator(`#${id}`)).toBeFocused();
  }
  // Shift+Tab from the map goes back to the last button.
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#map-flat")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#full-map")).toBeFocused();
  // Escape closes the overlay and opening it again starts on the player.
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.getElementById("map-overlay")!.hidden)).toBe(true);
  await page.keyboard.press("m");
  await expect.poll(() => page.evaluate(() => document.getElementById("map-overlay")!.hidden)).toBe(false);
  await frames(page);
  await expect(page.locator("#map-whole")).toHaveText("Show whole city");
  expectReachesEdges(await measure(page));
  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
});

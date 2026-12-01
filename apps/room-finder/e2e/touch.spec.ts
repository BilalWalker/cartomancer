import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { collectProblems } from "./helpers";

// The touch check is about the phone: 375 by 667 with a real touch screen.
test.use({
  viewport: { width: 375, height: 667 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

interface Probe {
  getSnapshot(): {
    destination: { id: string | null; name: string | null };
    routeLength: number | null;
    steps: string[];
  };
  getPlaces(): { id: string; name: string; x: number; y: number }[];
}

function snapshot(page: Page) {
  return page.evaluate(() => (window as unknown as { __roomFinder: Probe }).__roomFinder.getSnapshot());
}

function places(page: Page) {
  return page.evaluate(() => (window as unknown as { __roomFinder: Probe }).__roomFinder.getPlaces());
}

// How the tap point is worked out. The probe has no camera, so the camera
// is rebuilt from what the kit's Full_Map does after `fit()`:
//   - the extent is the bounding box of every road end, place and blocked
//     area of the map; the clinic has x from 6 to 55.5 and y from 6.5 to
//     42.75 (so it is not the 60 by 45 m of the picture), centre (30.75, 24.625);
//   - the margin is 5% of the canvas on every side, so the zoom is
//     min(width * 0.9 / 49.5, height * 0.9 / 36.25) pixels per metre;
//   - the extent centre sits at the middle of the canvas.
// So a world point (wx, wy) is at
//   (width / 2 + (wx - 30.75) * zoom, height / 2 + (wy - 24.625) * zoom)
// in canvas pixels, added to the canvas's top left corner from its bounding
// box. The check then reads the destination from the probe, which proves the
// computed point hit the Room's marker (the kit's hit radius is 20 pixels).
const EXTENT = { minX: 6, maxX: 55.5, minY: 6.5, maxY: 42.75 };
const FIT_MARGIN = 0.05;

function worldToPage(box: { x: number; y: number; width: number; height: number }, wx: number, wy: number) {
  const usable = 1 - 2 * FIT_MARGIN;
  const zoom = Math.min(
    (box.width * usable) / (EXTENT.maxX - EXTENT.minX),
    (box.height * usable) / (EXTENT.maxY - EXTENT.minY),
  );
  const cx = (EXTENT.minX + EXTENT.maxX) / 2;
  const cy = (EXTENT.minY + EXTENT.maxY) / 2;
  return {
    x: box.x + box.width / 2 + (wx - cx) * zoom,
    y: box.y + box.height / 2 + (wy - cy) * zoom,
  };
}

test("a real touch on a Room on the floor plan gives the route and the Steps", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test");
  await expect.poll(async () => (await snapshot(page)).destination.id).toBeNull();
  await expect(page.locator("#map-canvas")).toBeVisible();

  const all = await places(page);
  const lab = all.find((room) => room.id === "laboratory");
  expect(lab).toBeDefined();

  // Bring the whole canvas into the 375 by 667 window, then let the fit settle.
  await page.locator("#map-canvas").scrollIntoViewIfNeeded();
  const box = await page.locator("#map-canvas").boundingBox();
  if (box === null || lab === undefined) throw new Error("The canvas or the Laboratory was not found");
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(667);
  expect(box.x + box.width).toBeLessThanOrEqual(375);

  const point = worldToPage(box, lab.x, lab.y);
  await page.touchscreen.tap(point.x, point.y);

  await expect.poll(async () => (await snapshot(page)).destination.id).toBe("laboratory");
  const after = await snapshot(page);
  expect(after.destination.name).toBe("Laboratory");
  expect(after.routeLength ?? 0).toBeGreaterThan(0);
  expect(after.steps.length).toBeGreaterThan(0);
  expect(after.steps[after.steps.length - 1]).toContain("Laboratory");
  expect(await page.locator("#step-list li").allTextContents()).toEqual(after.steps);
  await expect(page.locator("#chooser-destination-list button[aria-pressed='true']")).toContainText("Laboratory");

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

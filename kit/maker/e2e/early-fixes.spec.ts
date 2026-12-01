import type { Page } from "@playwright/test";

import { countPixels, counts, expect, openFile, openMaker, selection, test, worldToPage } from "./helpers";

const BLOCKED_ROAD_RED = { r: 0xb3, g: 0x26, b: 0x1e };

// Checks for the fixes of the early look (task 3.2), one per finding.

const WALLED = {
  formatVersion: 1,
  nodes: [
    { id: "n1", x: 100, y: 300 },
    { id: "n2", x: 500, y: 300 },
    { id: "n3", x: 100, y: 500 },
    { id: "n4", x: 500, y: 500 },
    { id: "n5", x: 650, y: 120 },
  ],
  roads: [
    { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 12, kind: "main" },
    { id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 12, kind: "side" },
  ],
  places: [],
  blockedAreas: [
    {
      id: "a1",
      kind: "wall",
      polygon: [
        { x: 280, y: 220 },
        { x: 320, y: 220 },
        { x: 320, y: 400 },
        { x: 280, y: 400 },
      ],
    },
  ],
  props: [],
  style: { colors: {}, lineStyles: {} },
};

async function openWalled(page: Page): Promise<void> {
  await openFile(page, {
    name: "walled.map.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(WALLED)),
  });
  await expect(page.locator("#status-line")).toContainText("walled.map.json");
}

test("F3: a selected blocked road keeps its red", async ({ page }) => {
  await openMaker(page);
  await openWalled(page);
  await expect.poll(() => countPixels(page, BLOCKED_ROAD_RED, 8)).toBeGreaterThan(200);
  const before = await countPixels(page, BLOCKED_ROAD_RED, 8);
  await page.click("#tool-select");
  const on = await worldToPage(page, 200, 300);
  await page.mouse.click(on.x, on.y);
  expect(await selection(page)).toMatchObject({ type: "road", id: "r1" });
  await page.mouse.move(0, 0);
  const after = await countPixels(page, BLOCKED_ROAD_RED, 8);
  expect(after).toBeGreaterThan(before * 0.7);
});

test.describe("F6: touch targets", () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test("buttons, selects and text fields are at least 44 px high", async ({ page }) => {
    await openMaker(page);
    const heights = await page.evaluate(() =>
      Array.from(document.querySelectorAll("button, select, input[type=text]"))
        .map((el) => ({ id: el.id, box: el.getBoundingClientRect() }))
        .filter((item) => item.box.width > 0 && item.box.height > 0)
        .map((item) => ({ id: item.id, height: Math.round(item.box.height) })),
    );
    expect(heights.some((h) => h.id === "grid-step")).toBe(true);
    expect(heights.some((h) => h.id === "save-name")).toBe(true);
    expect(heights.filter((h) => h.height < 44)).toEqual([]);
  });
});

test("F8: the page does not scroll at 1280 by 800 or 1100 by 700, also with a long Problems list", async ({ page }) => {
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1100, height: 700 },
  ]) {
    await page.setViewportSize(size);
    await openMaker(page);
    const fits = (): Promise<{ doc: number; view: number }> =>
      page.evaluate(() => ({ doc: document.documentElement.scrollHeight, view: window.innerHeight }));
    const empty = await fits();
    expect(empty.doc, `${size.width}x${size.height}`).toBeLessThanOrEqual(empty.view);
    await openWalled(page);
    await expect.poll(() => counts(page).then((c) => c.blockedAreas)).toBe(1);
    const walled = await fits();
    expect(walled.doc, `${size.width}x${size.height} with problems`).toBeLessThanOrEqual(walled.view);
  }
});

test.describe("F9: Tool bar at 820", () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test("the Grid step select shares a line with the Grid button", async ({ page }) => {
    await openMaker(page);
    const tops = await page.evaluate(() => {
      const top = (id: string): number => document.getElementById(id)!.getBoundingClientRect().top;
      const bar = document.getElementById("toolbar")!.getBoundingClientRect();
      return { grid: top("btn-grid"), step: top("grid-step"), label: top("grid-group"), barHeight: bar.height };
    });
    // The select is centred on the button's line: its top is within one button height of the button's top.
    expect(Math.abs(tops.step - tops.grid)).toBeLessThanOrEqual(6);
  });
});

test("F2: opening a map forgets the selection, also when it has a road with the same id", async ({ page }) => {
  await openMaker(page);
  await page.click("#tool-road");
  const a = await worldToPage(page, 100, 300);
  const b = await worldToPage(page, 500, 300);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.keyboard.press("Enter");
  await page.click("#tool-select");
  const on = await worldToPage(page, 300, 300);
  await page.mouse.click(on.x, on.y);
  expect(await selection(page)).toMatchObject({ type: "road", id: "r1" });

  await openWalled(page);
  expect(await counts(page)).toMatchObject({ roads: 2 });
  expect(await selection(page)).toBeNull();
  await expect(page.locator("#details-body")).toHaveText("Nothing is selected.");
});

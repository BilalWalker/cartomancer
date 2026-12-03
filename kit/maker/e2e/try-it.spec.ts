import type { Page } from "@playwright/test";

import { countPixels, counts, expect, openFile, openMaker, test, tryData, worldToPage } from "./helpers";

// Colours the kit draws Try_It with by default (kit/engine/src/views/style.ts).
const ROUTE_LINE = { r: 0x0b, g: 0x4f, b: 0xb3 };
const BLOCK_SIDE = { r: 0xa3, g: 0x9b, b: 0x86 };
const BLOCK_TOP = { r: 0xc9, g: 0xc2, b: 0xae };

const GUIDANCE = /Turn (left|right|back) in \d+|Go straight on for \d+|You have arrived/;

type Pt = [number, number];

async function mouseClick(page: Page, [x, y]: Pt): Promise<void> {
  const at = await worldToPage(page, x, y);
  await page.mouse.click(at.x, at.y);
}

async function mouseRoad(page: Page, ...points: Pt[]): Promise<void> {
  for (const p of points) await mouseClick(page, p);
  await page.keyboard.press("Enter");
}

async function addPlace(page: Page, at: Pt, name: string): Promise<void> {
  await page.click("#tool-place");
  await mouseClick(page, at);
  await expect(page.locator("#place-dialog")).toBeVisible();
  await page.fill("#place-add-name", name);
  await page.fill("#place-add-category", "other");
  await page.click("#place-add-confirm");
  await expect(page.locator("#place-dialog")).toBeHidden();
}

const routePixels = (page: Page): Promise<number> => countPixels(page, ROUTE_LINE, 3, "try-canvas");

// A test map file: a road along the top and one down the right, two places,
// and three props of kind building with their own block height.
const blockMap = {
  formatVersion: 1,
  nodes: [
    { id: "n1", x: 100, y: 300 },
    { id: "n2", x: 700, y: 300 },
    { id: "n3", x: 700, y: 500 },
  ],
  roads: [
    { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 12, kind: "main" },
    { id: "r2", fromNodeId: "n2", toNodeId: "n3", width: 12, kind: "side" },
  ],
  places: [
    { id: "p1", name: "Gate", category: "other", x: 120, y: 300 },
    { id: "p2", name: "Depot", category: "other", x: 700, y: 480 },
  ],
  blockedAreas: [],
  props: [
    { id: "b1", kind: "building", x: 300, y: 180, width: 120, height: 80, rotationDegrees: 0, blockHeight: 40 },
    { id: "b2", kind: "building", x: 300, y: 450, width: 120, height: 80, rotationDegrees: 0, blockHeight: 30 },
    { id: "b3", kind: "building", x: 520, y: 180, width: 100, height: 80, rotationDegrees: 0, blockHeight: 50 },
  ],
  style: { colors: {}, lineStyles: {} },
};

async function importBlockMap(page: Page): Promise<void> {
  await openFile(page, {
    name: "blocks.map.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(blockMap)),
  });
  await expect(page.locator("#status-line")).toContainText("blocks.map.json");
  expect(await counts(page)).toMatchObject({ roads: 2, places: 2, props: 3 });
}

async function pickGateToDepot(page: Page): Promise<void> {
  await page.selectOption("#try-start", { label: "Gate" });
  await page.selectOption("#try-destination", { label: "Depot" });
}

test.describe("Try it at 1280", () => {
  test("two drawn roads and two places give a route line and guidance", async ({ page }) => {
    await openMaker(page);
    await expect(page.locator("#try-guidance")).toHaveText("Draw a road first.");

    await page.click("#tool-road");
    await mouseRoad(page, [100, 300], [500, 300]);
    // Drawn from the far end: a click on the spot of the last click would count as a double click.
    await mouseRoad(page, [500, 500], [500, 300]);
    expect(await counts(page)).toMatchObject({ roads: 2 });
    await addPlace(page, [150, 300], "Alpha");
    await addPlace(page, [500, 480], "Beta");
    expect(await counts(page)).toMatchObject({ places: 2 });

    // Both places reach the lists once the 250 ms debounce has run.
    await expect(page.locator("#try-destination option")).toHaveCount(3);
    await expect.poll(async () => (await tryData(page)).viewShown).toBe(true);
    expect(await routePixels(page)).toBe(0);

    await page.selectOption("#try-start", { label: "Alpha" });
    await page.selectOption("#try-destination", { label: "Beta" });
    await expect.poll(() => routePixels(page)).toBeGreaterThan(100);
    await expect(page.locator("#try-guidance")).toHaveText(GUIDANCE);
    const before = (await tryData(page)).routeLength;
    expect(before).not.toBeNull();

    // Delete the second road: within a second the route changes or there is no way.
    await page.click("#tool-select");
    await mouseClick(page, [500, 400]);
    await page.keyboard.press("Delete");
    expect(await counts(page)).toMatchObject({ roads: 1 });
    await expect
      .poll(
        async () => {
          const data = await tryData(page);
          return data.noWay !== null || data.routeLength !== before;
        },
        { timeout: 1000 },
      )
      .toBe(true);
    await expect(page.locator("#try-guidance")).not.toHaveText("Choose a destination to see the way.");
    await expect(page.locator("#try-message")).toBeHidden();
  });

  test("tilted view shows raised blocks for props with a block height", async ({ page }) => {
    await openMaker(page);
    await importBlockMap(page);
    await expect.poll(async () => (await tryData(page)).viewShown).toBe(true);
    await pickGateToDepot(page);
    await expect.poll(() => routePixels(page)).toBeGreaterThan(100);

    // Flat: props are flat shapes, so no block side or roof is drawn.
    expect(await countPixels(page, BLOCK_SIDE, 3, "try-canvas")).toBe(0);
    expect(await countPixels(page, BLOCK_TOP, 3, "try-canvas")).toBe(0);

    await page.click("#try-tilted");
    await expect(page.locator("#try-tilted")).toHaveAttribute("aria-pressed", "true");
    // Walls are lit by the sun (shading), so they are shades of the side colour, up to about a
    // fifth lighter or darker; within 30 of it, still well short of the roof colour.
    await expect.poll(() => countPixels(page, BLOCK_SIDE, 30, "try-canvas")).toBeGreaterThan(200);
    expect(await countPixels(page, BLOCK_TOP, 3, "try-canvas")).toBeGreaterThan(200);
    expect((await tryData(page)).view).toBe("tilted");
    await expect.poll(() => routePixels(page)).toBeGreaterThan(50);
    await expect(page.locator("#try-message")).toBeHidden();

    // And back to flat on the same canvas.
    await page.click("#try-flat");
    await expect.poll(() => countPixels(page, BLOCK_SIDE, 3, "try-canvas")).toBe(0);
    await expect.poll(() => routePixels(page)).toBeGreaterThan(100);
  });

  test("next click on the map sets the start", async ({ page }) => {
    await openMaker(page);
    await importBlockMap(page);
    await expect.poll(async () => (await tryData(page)).viewShown).toBe(true);
    await pickGateToDepot(page);
    await expect.poll(() => routePixels(page)).toBeGreaterThan(100);
    expect((await tryData(page)).start).toEqual({ placeId: "p1" });

    await page.click("#try-mode");
    await expect(page.locator("#try-mode")).toContainText("Start");
    const box = (await page.locator("#try-canvas").boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

    await expect.poll(async () => (await tryData(page)).start).not.toEqual({ placeId: "p1" });
    const after = await tryData(page);
    expect(after.start).not.toBeNull();
    expect(after.destination).toEqual({ placeId: "p2" });
    await expect(page.locator("#try-mode")).toContainText("Destination");
    await expect(page.locator("#try-message")).toBeHidden();
    await expect.poll(() => routePixels(page)).toBeGreaterThan(50);
  });

  test("hiding and showing the region draws it again with no error note", async ({ page }) => {
    await openMaker(page);
    await importBlockMap(page);
    await expect.poll(async () => (await tryData(page)).viewShown).toBe(true);
    await pickGateToDepot(page);
    await expect.poll(() => routePixels(page)).toBeGreaterThan(100);

    for (let round = 0; round < 2; round += 1) {
      await page.evaluate(() => {
        document.getElementById("try-it")!.style.display = "none";
      });
      await expect.poll(() => page.evaluate(() => document.getElementById("try-canvas")!.clientWidth)).toBe(0);
      await expect(page.locator("#try-message")).toBeHidden();

      await page.evaluate(() => {
        document.getElementById("try-it")!.style.display = "";
      });
      await expect.poll(() => page.evaluate(() => document.getElementById("try-canvas")!.clientWidth)).toBeGreaterThan(100);
      await expect.poll(() => routePixels(page)).toBeGreaterThan(100);
      await expect(page.locator("#try-message")).toBeHidden();
      expect((await tryData(page)).viewShown).toBe(true);
    }
  });

  test("a map opened over another map is framed in the Try it view", async ({ page }) => {
    await openMaker(page);
    await importBlockMap(page);
    await expect.poll(async () => (await tryData(page)).viewShown).toBe(true);
    await pickGateToDepot(page);
    await expect.poll(() => routePixels(page)).toBeGreaterThan(100);

    // A second map lying far from the first one's view.
    const far = {
      formatVersion: 1,
      nodes: [
        { id: "n1", x: 3000, y: 2500 },
        { id: "n2", x: 3600, y: 2500 },
        { id: "n3", x: 3600, y: 2900 },
      ],
      roads: [
        { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 12, kind: "main" },
        { id: "r2", fromNodeId: "n2", toNodeId: "n3", width: 12, kind: "side" },
      ],
      places: [
        { id: "p1", name: "North", category: "other", x: 3020, y: 2500 },
        { id: "p2", name: "South", category: "other", x: 3600, y: 2880 },
      ],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
    };
    await openFile(page, {
      name: "far.map.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(far)),
    });
    await expect(page.locator("#status-line")).toContainText("far.map.json");
    await expect(page.locator("#try-destination option")).toHaveCount(3);
    await page.selectOption("#try-start", { label: "North" });
    await page.selectOption("#try-destination", { label: "South" });
    await expect.poll(() => routePixels(page)).toBeGreaterThan(100);
  });

  test("the hidden attribute hides the region and removing it shows it", async ({ page }) => {
    await openMaker(page);
    await page.evaluate(() => {
      document.getElementById("try-it")!.hidden = true;
    });
    await expect(page.locator("#try-it")).toBeHidden();
    expect(await page.evaluate(() => getComputedStyle(document.getElementById("try-it")!).display)).toBe("none");
    await page.evaluate(() => {
      document.getElementById("try-it")!.hidden = false;
    });
    await expect(page.locator("#try-it")).toBeVisible();
  });
});

test.describe("Try it at 375 by 667", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  const noSideways = (page: Page): Promise<boolean> =>
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  test("the tab shows Try it, it draws, hiding and showing draws it again, no sideways scroll", async ({ page }) => {
    await openMaker(page);
    await importBlockMap(page);
    expect(await noSideways(page)).toBe(true);

    // The panel starts hidden by the Draw tab; it has no size and no error.
    await expect(page.locator("#try-it")).toBeHidden();
    await expect(page.locator("#try-message")).toBeHidden();

    await page.click("#tab-try");
    await expect(page.locator("#try-it")).toBeVisible();
    await expect.poll(async () => (await tryData(page)).viewShown).toBe(true);
    await pickGateToDepot(page);
    await expect.poll(() => routePixels(page)).toBeGreaterThan(50);
    await expect(page.locator("#try-guidance")).toHaveText(GUIDANCE);
    await expect(page.locator("#try-message")).toBeHidden();
    expect(await noSideways(page)).toBe(true);
    const box = (await page.locator("#try-canvas").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);

    await page.click("#tab-draw");
    await expect(page.locator("#try-it")).toBeHidden();
    await expect(page.locator("#try-message")).toBeHidden();
    expect(await noSideways(page)).toBe(true);

    await page.click("#tab-try");
    await expect(page.locator("#try-it")).toBeVisible();
    await expect.poll(() => routePixels(page)).toBeGreaterThan(50);
    await expect(page.locator("#try-message")).toBeHidden();
    expect(await noSideways(page)).toBe(true);
  });
});

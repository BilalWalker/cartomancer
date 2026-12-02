import {
  countPixels,
  counts,
  engineAccepts,
  expect,
  openFile,
  openMaker,
  problemCodes,
  saveText,
  selection,
  test,
  worldToPage,
} from "./helpers";
import { Engine } from "../../engine/src/index.js";
import type { Page } from "@playwright/test";

// The fill of a side road, the kind the Road Tool draws first (kit/engine/src/views/style.ts).
const ROAD_FILL_SIDE = { r: 0xec, g: 0xe6, b: 0xd6 };

type Pt = [number, number];

async function mouseClick(page: Page, [x, y]: Pt): Promise<void> {
  const at = await worldToPage(page, x, y);
  await page.mouse.click(at.x, at.y);
}

async function mouseRoad(page: Page, ...points: Pt[]): Promise<void> {
  await page.click("#tool-road");
  for (const p of points) await mouseClick(page, p);
  await page.keyboard.press("Enter");
}

async function addPlace(page: Page, at: Pt, name: string): Promise<void> {
  await page.click("#tool-place");
  await mouseClick(page, at);
  await expect(page.locator("#place-dialog")).toBeVisible();
  await page.fill("#place-add-name", name);
  await page.fill("#place-add-category", "service");
  await page.click("#place-add-confirm");
  await expect(page.locator("#place-dialog")).toBeHidden();
}

const sideRoadMap = JSON.stringify({
  formatVersion: 1,
  nodes: [
    { id: "n1", x: 100, y: 300 },
    { id: "n2", x: 700, y: 300 },
  ],
  roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 14, kind: "side" }],
  places: [],
  blockedAreas: [],
  props: [],
  style: { colors: {}, lineStyles: {} },
});

test("a place added by mouse is named and kept", async ({ page }) => {
  await openMaker(page);
  await mouseRoad(page, [100, 300], [700, 300]);
  await addPlace(page, [300, 300], "Clinic");
  expect(await counts(page)).toMatchObject({ places: 1 });
  expect(await selection(page)).toMatchObject({ type: "place" });
  await expect(page.locator("#place-name")).toHaveValue("Clinic");
});

test("a blocked area is drawn with the keyboard alone", async ({ page }) => {
  await openMaker(page);
  await page.focus("#editor-canvas");
  await page.keyboard.press("a");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __mapMaker: { getTool(): string } }).__mapMaker.getTool())).toBe("area");
  await page.keyboard.press("Space");
  for (let i = 0; i < 3; i += 1) await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Space");
  for (let i = 0; i < 3; i += 1) await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  expect(await counts(page)).toMatchObject({ blockedAreas: 1 });
  expect(await selection(page)).toMatchObject({ type: "area" });
  const saved = JSON.parse(await saveText(page)) as { blockedAreas: Array<{ polygon: Array<{ x: number; y: number }> }> };
  expect(saved.blockedAreas[0]!.polygon).toHaveLength(3);
});

test.describe("a block prop dropped by touch at 820 by 1180", () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test("tap the Block button, tap the canvas, one Block_Prop appears", async ({ page }) => {
    await openMaker(page);
    await page.tap("#tool-block");
    const at = await worldToPage(page, 400, 300);
    await page.touchscreen.tap(at.x, at.y);
    await expect.poll(() => counts(page).then((c) => c.props)).toBe(1);
    expect(await selection(page)).toMatchObject({ type: "prop" });
    await expect(page.locator("#block-form")).toBeVisible();
    const saved = JSON.parse(await saveText(page)) as { props: Array<{ x: number; y: number; blockHeight?: number }> };
    expect(saved.props).toHaveLength(1);
    expect(saved.props[0]!.x).toBeCloseTo(400, -1);
    expect(saved.props[0]!.blockHeight).toBeGreaterThan(0);
  });
});

test("the editor canvas hidden at 1280 is drawn again when shown, with no error note", async ({ page }) => {
  await openMaker(page);
  await mouseRoad(page, [100, 300], [700, 300]);
  await expect.poll(() => countPixels(page, ROAD_FILL_SIDE, 2)).toBeGreaterThan(500);

  for (let round = 0; round < 2; round += 1) {
    await page.evaluate(() => {
      document.getElementById("editor")!.style.display = "none";
    });
    await expect.poll(() => page.evaluate(() => document.getElementById("editor-canvas")!.clientWidth)).toBe(0);
    await page.evaluate(() => {
      document.getElementById("editor")!.style.display = "";
    });
    await expect.poll(() => page.evaluate(() => document.getElementById("editor-canvas")!.clientWidth)).toBeGreaterThan(100);
    await expect.poll(() => countPixels(page, ROAD_FILL_SIDE, 2)).toBeGreaterThan(500);
    await expect(page.locator("#status-line")).not.toContainText("could not be drawn");
  }
});

test.describe("the editor canvas after a tab switch at 375 by 667", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("Try it, then Draw again: pixels are back and there is no error note", async ({ page }) => {
    await openMaker(page);
    await openFile(page, { name: "side.json", mimeType: "application/json", buffer: Buffer.from(sideRoadMap) });
    await expect.poll(() => countPixels(page, ROAD_FILL_SIDE, 2)).toBeGreaterThan(200);

    await page.click("#tab-try");
    await expect(page.locator("#try-it")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getElementById("editor-canvas")!.clientWidth)).toBe(0);

    await page.click("#tab-draw");
    await expect(page.locator("#try-it")).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.getElementById("editor-canvas")!.clientWidth)).toBeGreaterThan(100);
    await expect.poll(() => countPixels(page, ROAD_FILL_SIDE, 2)).toBeGreaterThan(200);
    await expect(page.locator("#status-line")).not.toContainText("could not be drawn");
  });
});

test("the saved whole map loads in the engine and routes from one place to another", async ({ page }) => {
  await openMaker(page);
  await mouseRoad(page, [100, 300], [700, 300]);
  await addPlace(page, [150, 300], "Gate");
  await addPlace(page, [650, 300], "Depot");

  // A blocked area by keyboard, below the road.
  await page.focus("#editor-canvas");
  await page.keyboard.press("a");
  for (let i = 0; i < 2; i += 1) await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Space");
  for (let i = 0; i < 2; i += 1) await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Space");
  await page.keyboard.press("Shift+ArrowLeft");
  for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");

  // A block prop by mouse.
  await page.click("#tool-block");
  await mouseClick(page, [150, 480]);

  expect(await counts(page)).toMatchObject({ roads: 1, places: 2, blockedAreas: 1, props: 1 });
  expect(await problemCodes(page)).not.toContain("blocked-road");

  const text = await saveText(page);
  expect(engineAccepts(text)).toEqual({ ok: true, errors: [] });
  const saved = JSON.parse(text) as { places: Array<{ id: string; name: string; x: number; y: number }> };
  const gate = saved.places.find((p) => p.name === "Gate")!;
  const depot = saved.places.find((p) => p.name === "Depot")!;

  const engine = new Engine();
  const loaded = engine.loadMap(text);
  expect("errors" in loaded).toBe(false);
  expect(engine.feedPosition({ x: depot.x, y: depot.y, headingDegrees: 0 }, 0)).toBeUndefined();
  const route = engine.setDestination({ placeId: gate.id });
  expect("parts" in route).toBe(true);
  if ("lengthWorldUnits" in route) expect(route.lengthWorldUnits).toBeGreaterThan(400);
});

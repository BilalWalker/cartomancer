import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";

import {
  countPixels,
  counts,
  engineAccepts,
  expect,
  history,
  openFile,
  openMaker,
  problemCodes,
  saveText,
  selection,
  test,
  worldToPage,
} from "./helpers";

// The checks run from kit/maker (`npm run test:e2e`).
const CITY = resolve(process.cwd(), "../../apps/city-run/maps/city.map.json");
const CLINIC = resolve(process.cwd(), "../../apps/room-finder/maps/clinic.map.json");

// Colours the kit draws with by default (kit/engine/src/views/style.ts): the
// fill of a side road, which is the kind the Road Tool draws first.
const ROAD_FILL_SIDE = { r: 0xec, g: 0xe6, b: 0xd6 };
const BLOCKED_ROAD_RED = { r: 0xb3, g: 0x26, b: 0x1e };

type Pt = [number, number];

async function mouseClick(page: Page, [x, y]: Pt): Promise<void> {
  const at = await worldToPage(page, x, y);
  await page.mouse.click(at.x, at.y);
}

async function mouseRoad(page: Page, ...points: Pt[]): Promise<void> {
  for (const p of points) await mouseClick(page, p);
  await page.keyboard.press("Enter");
}

async function savedMap(page: Page): Promise<{
  nodes: Array<{ id: string; x: number; y: number }>;
  roads: unknown[];
}> {
  return JSON.parse(await saveText(page));
}

test.describe("mouse", () => {
  test("draws three roads with a junction, selects, moves, deletes, undoes and redoes", async ({ page }) => {
    await openMaker(page);
    const roadPixelsBefore = await countPixels(page, ROAD_FILL_SIDE, 2);

    await page.click("#tool-road");
    // Road A, then B ending on A (a T junction), then C starting at A's end.
    await mouseRoad(page, [100, 300], [500, 300]);
    await mouseRoad(page, [300, 100], [300, 300]);
    await mouseRoad(page, [500, 300], [500, 500]);

    // A is cut in two at the junction: 4 roads, 5 nodes.
    expect(await counts(page)).toMatchObject({ nodes: 5, roads: 4 });
    expect((await history(page)).undo).toBe(3);
    expect(await problemCodes(page)).toEqual([]);

    // K4: the editor canvas shows road pixels.
    await expect.poll(() => countPixels(page, ROAD_FILL_SIDE, 2)).toBeGreaterThan(roadPixelsBefore + 500);

    // Select a road.
    await page.click("#tool-select");
    await mouseClick(page, [500, 400]);
    expect(await selection(page)).toMatchObject({ type: "road" });

    // Move a node by dragging it.
    const from = await worldToPage(page, 500, 500);
    const to = await worldToPage(page, 600, 500);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, from.y, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
    expect(await selection(page)).toMatchObject({ type: "node" });
    expect((await history(page)).undo).toBe(4);
    expect(await counts(page)).toMatchObject({ nodes: 5, roads: 4 });
    const moved = await savedMap(page);
    expect(moved.nodes.some((n) => Math.abs(n.x - 600) < 4 && Math.abs(n.y - 500) < 4)).toBe(true);
    expect(moved.nodes.some((n) => Math.abs(n.x - 500) < 4 && Math.abs(n.y - 500) < 4)).toBe(false);

    // Delete road B (its upper half is the whole of B).
    await mouseClick(page, [300, 200]);
    expect(await selection(page)).toMatchObject({ type: "road" });
    await page.keyboard.press("Delete");
    expect(await counts(page)).toMatchObject({ roads: 3, nodes: 5 });
    expect((await history(page)).undo).toBe(5);

    // Undo and redo with the buttons, then with the keyboard.
    await page.click("#btn-undo");
    expect(await counts(page)).toMatchObject({ roads: 4 });
    expect(await history(page)).toEqual({ undo: 4, redo: 1 });
    await page.click("#btn-redo");
    expect(await counts(page)).toMatchObject({ roads: 3 });
    await page.focus("#editor-canvas");
    await page.keyboard.press("Control+z");
    expect(await counts(page)).toMatchObject({ roads: 4 });
    await page.keyboard.press("Control+y");
    expect(await counts(page)).toMatchObject({ roads: 3 });
    expect(await history(page)).toEqual({ undo: 5, redo: 0 });
  });
});

test.describe("keyboard", () => {
  test("draws a road with the keyboard alone", async ({ page }) => {
    await openMaker(page);
    // Reach the canvas with Tab only.
    for (let i = 0; i < 40; i += 1) {
      if (await page.evaluate(() => document.activeElement?.id === "editor-canvas")) break;
      await page.keyboard.press("Tab");
    }
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("editor-canvas");

    await page.keyboard.press("r");
    await page.keyboard.press("Space");
    for (let i = 0; i < 3; i += 1) await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("Space");
    await page.keyboard.press("Enter");

    expect(await counts(page)).toMatchObject({ nodes: 2, roads: 1 });
    const map = await savedMap(page);
    const [a, b] = map.nodes;
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThan(1);
    // Undo from the keyboard too (Save took the focus).
    await page.focus("#editor-canvas");
    await page.keyboard.press("Control+z");
    expect(await counts(page)).toMatchObject({ nodes: 0, roads: 0 });
  });
});

test.describe("touch at 820 by 1180", () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test("taps draw a road and a double tap finishes it", async ({ page }) => {
    await openMaker(page);
    await page.tap("#tool-road");
    const a = await worldToPage(page, 150, 200);
    const b = await worldToPage(page, 600, 400);
    await page.touchscreen.tap(a.x, a.y);
    await page.touchscreen.tap(b.x, b.y);
    await page.touchscreen.tap(b.x, b.y);
    await expect.poll(() => counts(page).then((c) => c.roads)).toBe(1);
    expect(await counts(page)).toMatchObject({ nodes: 2, roads: 1 });
    await expect.poll(() => countPixels(page, ROAD_FILL_SIDE, 2)).toBeGreaterThan(500);
  });
});

test.describe("files", () => {
  test("save downloads a file that Engine.loadMap accepts", async ({ page }) => {
    await openMaker(page);
    await page.click("#tool-road");
    await mouseRoad(page, [100, 100], [400, 100], [400, 400]);
    const text = await saveText(page);
    expect(engineAccepts(text)).toEqual({ ok: true, errors: [] });
    const parsed = JSON.parse(text) as { formatVersion: number; roads: unknown[] };
    expect(parsed.formatVersion).toBe(1);
    expect(parsed.roads).toHaveLength(2);
  });

  for (const [name, path] of [
    ["city.map.json", CITY],
    ["clinic.map.json", CLINIC],
  ] as const) {
    test(`opening ${name} and saving again gives the same content`, async ({ page }) => {
      await openMaker(page);
      await openFile(page, path);
      await expect(page.locator("#status-line")).toContainText(name);
      const original = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      expect((await counts(page)).roads).toBeGreaterThan(0);

      const text = await saveText(page);
      expect(engineAccepts(text).ok).toBe(true);
      const saved = JSON.parse(text) as Record<string, unknown>;
      expect(Object.keys(saved).sort()).toEqual(Object.keys(original).sort());
      for (const key of Object.keys(original)) {
        expect(saved[key], `field ${key}`).toEqual(original[key]);
      }
    });
  }

  test("a road through a blocked area is marked red in the canvas", async ({ page }) => {
    const wall = {
      id: "a1",
      kind: "wall",
      polygon: [
        { x: 280, y: 200 },
        { x: 320, y: 200 },
        { x: 320, y: 400 },
        { x: 280, y: 400 },
      ],
    };
    const map = {
      formatVersion: 1,
      nodes: [
        { id: "n1", x: 100, y: 300 },
        { id: "n2", x: 500, y: 300 },
        { id: "n3", x: 100, y: 500 },
        { id: "n4", x: 500, y: 500 },
      ],
      roads: [
        { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 12, kind: "main" },
        { id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 12, kind: "main" },
      ],
      places: [],
      blockedAreas: [wall],
      props: [],
      style: { colors: {}, lineStyles: {} },
    };
    await openMaker(page);
    expect(await countPixels(page, BLOCKED_ROAD_RED, 8)).toBe(0);
    await openFile(page, {
      name: "walled.map.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(map)),
    });
    await expect(page.locator("#status-line")).toContainText("walled.map.json");
    expect(await counts(page)).toMatchObject({ roads: 2, blockedAreas: 1 });
    await expect.poll(() => problemCodes(page)).toContain("blocked-road");
    // K4: a red mark on the road that crosses the wall.
    await expect.poll(() => countPixels(page, BLOCKED_ROAD_RED, 8)).toBeGreaterThan(20);
  });
});

import type { Page } from "@playwright/test";

import { counts, engineAccepts, expect, openFile, openMaker, saveText, selection, test, worldToPage } from "./helpers";

// Checks for comfort (task 10.6): keeping the work between visits, Start over,
// the whole page on a phone, and a session with the keyboard alone. The
// side-by-side layout is checked in side-by-side.spec.ts.

async function drawRoad(page: Page): Promise<void> {
  await page.click("#tool-road");
  for (const x of [100, 500]) {
    const at = await worldToPage(page, x, 300);
    await page.mouse.click(at.x, at.y);
  }
  await page.keyboard.press("Enter");
  await expect.poll(() => counts(page).then((c) => c.roads)).toBe(1);
}

test("a road survives a reload and the plain note says the map was found", async ({ page }) => {
  await openMaker(page);
  await expect(page.locator("#autosave-open-note")).toBeHidden();
  await drawRoad(page);
  // The Autosave writes 1000 ms after the last change; the "Last saved" line shows it did.
  await expect(page.locator("#autosave-saved")).toContainText("Last saved in this browser at", { timeout: 5000 });

  await page.reload();
  await page.waitForFunction(() => (window as unknown as { __mapMaker?: unknown }).__mapMaker !== undefined);
  await expect(page.locator("#autosave-open-note")).toHaveText("We found your last map and opened it.");
  await expect(page.locator("#autosave-ignore")).toBeVisible();
  expect(await counts(page)).toMatchObject({ roads: 1, nodes: 2 });

  // The first change takes the button away, but the line keeps its height:
  // the editor below does not move up under the pointer.
  const toolsTop = () => page.locator("#tool-select").evaluate((el) => el.getBoundingClientRect().top);
  const before = await toolsTop();
  await page.click("#tool-road");
  for (const x of [100, 500]) {
    const at = await worldToPage(page, x, 450);
    await page.mouse.click(at.x, at.y);
  }
  await page.keyboard.press("Enter");
  await expect.poll(() => counts(page).then((c) => c.roads)).toBe(2);
  await expect(page.locator("#autosave-ignore")).toBeHidden();
  await expect(page.locator("#autosave-open-note")).toBeVisible();
  expect(await toolsTop()).toBe(before);
});

test("Start over asks first, empties the map, and undo brings the road back", async ({ page }) => {
  await openMaker(page);
  await drawRoad(page);

  await page.click("#btn-start-over");
  await expect(page.locator("#start-over-dialog")).toBeVisible();
  await expect(page.locator("#start-over-question")).toContainText("1 road");
  await expect(page.locator("#start-over-question")).toContainText("You can still undo this.");

  // No is safe: nothing changes.
  await page.click("#start-over-cancel");
  await expect(page.locator("#start-over-dialog")).toBeHidden();
  expect((await counts(page)).roads).toBe(1);

  await page.click("#btn-start-over");
  await page.click("#start-over-yes");
  await expect(page.locator("#start-over-dialog")).toBeHidden();
  expect(await counts(page)).toMatchObject({ roads: 0, nodes: 0 });
  await expect(page.locator("#status-line")).toHaveText("The map is empty again. Undo brings your work back.");

  await page.click("#btn-undo");
  expect(await counts(page)).toMatchObject({ roads: 1, nodes: 2 });
});

const simpleMap = JSON.stringify({
  formatVersion: 1,
  nodes: [
    { id: "n1", x: 100, y: 300 },
    { id: "n2", x: 700, y: 300 },
  ],
  roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 14, kind: "side" }],
  places: [
    { id: "p1", name: "Gate", category: "other", x: 150, y: 300 },
    { id: "p2", name: "Depot", category: "other", x: 650, y: 300 },
  ],
  blockedAreas: [],
  props: [],
  style: { colors: {}, lineStyles: {} },
});

test.describe("the whole page at 375 by 667", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  async function noSideScroll(page: Page, where: string): Promise<void> {
    const sizes = await page.evaluate(() => ({
      doc: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      view: window.innerWidth,
    }));
    expect(sizes.doc, `${where}: page width`).toBeLessThanOrEqual(sizes.view);
    expect(sizes.body, `${where}: body width`).toBeLessThanOrEqual(sizes.view);
  }

  async function smallTargets(page: Page): Promise<string[]> {
    return page.evaluate(() =>
      Array.from(document.querySelectorAll("button, select, input[type=text], input[type=number]"))
        .map((el) => ({ id: el.id || el.tagName, tag: el.tagName, box: el.getBoundingClientRect() }))
        .filter((item) => item.box.width > 0 && item.box.height > 0)
        .filter((item) => item.box.height < 43.5 || (item.tag === "BUTTON" && item.box.width < 43.5))
        .map((item) => `${item.id} ${Math.round(item.box.width)}x${Math.round(item.box.height)}`),
    );
  }

  test("no sideways scroll, tabs work, targets are 44 px, Open and Save are reachable", async ({ page }) => {
    await openMaker(page);
    await expect(page.locator("#view-tabs")).toBeVisible();
    await expect(page.locator("#tab-draw")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#editor-canvas")).toBeVisible();
    await noSideScroll(page, "Draw view");
    expect(await smallTargets(page), "Draw view targets under 44 px").toEqual([]);

    await openFile(page, { name: "simple.json", mimeType: "application/json", buffer: Buffer.from(simpleMap) });
    await expect(page.locator("#status-line")).toContainText("simple.json");
    await noSideScroll(page, "Draw view with a map");
    expect(await smallTargets(page), "Draw view with a map: targets under 44 px").toEqual([]);

    await page.click("#tab-try");
    await expect(page.locator("#try-it")).toBeVisible();
    await expect(page.locator("#try-canvas")).toBeVisible();
    await noSideScroll(page, "Try it");
    expect(await smallTargets(page), "Try it targets under 44 px").toEqual([]);
    for (const id of ["btn-open", "btn-save"]) await expect(page.locator(`#${id}`)).toBeVisible();

    await page.click("#tab-draw");
    await expect(page.locator("#editor")).toBeVisible();
    await expect(page.locator("#try-it")).toBeHidden();

    // Save works from the small screen and the Engine takes the file.
    const text = await saveText(page);
    expect(engineAccepts(text)).toEqual({ ok: true, errors: [] });
  });
});

test("a full session with the keyboard alone: new map, road, place, area, block, save", async ({ page }) => {
  await openMaker(page);

  // New map dialog, by keys.
  await page.focus("#btn-new");
  await page.keyboard.press("Enter");
  await expect(page.locator("#new-dialog")).toBeVisible();
  await expect(page.locator("#new-width")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("600");
  await page.keyboard.press("Tab");
  await expect(page.locator("#new-height")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("400");
  await page.keyboard.press("Tab");
  await expect(page.locator("#new-create")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#new-dialog")).toBeHidden();
  await expect(page.locator("#status-line")).toContainText("600");

  // The keyboard cursor starts in the middle (300, 200); the arrow step is 10, with Shift 100.
  await expect(page.locator("#editor-canvas")).toBeFocused();
  await page.keyboard.press("r");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Space");
  for (let i = 0; i < 4; i += 1) await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  expect(await counts(page)).toMatchObject({ roads: 1, nodes: 2 });

  // A place, named in the dialog with keys.
  await page.keyboard.press("p");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Space");
  await expect(page.locator("#place-dialog")).toBeVisible();
  await expect(page.locator("#place-add-name")).toBeFocused();
  await page.keyboard.type("Clinic");
  await page.keyboard.press("Tab");
  await page.keyboard.type("service");
  await page.keyboard.press("Tab");
  await expect(page.locator("#place-add-confirm")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#place-dialog")).toBeHidden();
  await expect(page.locator("#editor-canvas")).toBeFocused();
  expect(await counts(page)).toMatchObject({ places: 1 });
  expect(await selection(page)).toMatchObject({ type: "place" });

  // A blocked area below the road.
  await page.keyboard.press("a");
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Space");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Space");
  for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  expect(await counts(page)).toMatchObject({ blockedAreas: 1 });

  // A block above the road.
  await page.keyboard.press("b");
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Space");
  expect(await counts(page)).toMatchObject({ props: 1 });

  // Save, by keys.
  await page.focus("#btn-save");
  const download = page.waitForEvent("download");
  await page.keyboard.press("Enter");
  const file = await download;
  const { readFileSync } = await import("node:fs");
  const text = readFileSync((await file.path())!, "utf8");
  expect(engineAccepts(text)).toEqual({ ok: true, errors: [] });
  const saved = JSON.parse(text) as {
    roads: unknown[];
    places: Array<{ name: string; category: string }>;
    blockedAreas: unknown[];
    props: unknown[];
  };
  expect(saved.roads).toHaveLength(1);
  expect(saved.places[0]).toMatchObject({ name: "Clinic", category: "service" });
  expect(saved.blockedAreas).toHaveLength(1);
  expect(saved.props).toHaveLength(1);
});

import type { Page } from "@playwright/test";

import { countPixels, counts, expect, openMaker, test, tryData, worldToPage } from "./helpers";

const ROUTE_LINE = { r: 0x0b, g: 0x4f, b: 0xb3 };

interface Boxes {
  editor: { x: number; y: number; width: number; height: number };
  tryIt: { x: number; y: number; width: number; height: number };
  scrollHeight: number;
  scrollWidth: number;
  innerHeight: number;
  innerWidth: number;
}

function boxes(page: Page): Promise<Boxes> {
  return page.evaluate(() => {
    const box = (id: string): { x: number; y: number; width: number; height: number } => {
      const r = document.getElementById(id)!.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return {
      editor: box("editor-canvas"),
      tryIt: box("try-canvas"),
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
    };
  });
}

/** Pixels of the Try it canvas that differ from its corner (the ground). */
function inkPixels(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.getElementById("try-canvas") as HTMLCanvasElement;
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 4; i < data.length; i += 4) {
      if (data[i] !== data[0] || data[i + 1] !== data[1] || data[i + 2] !== data[2]) n += 1;
    }
    return n;
  });
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 1100, height: 700 },
]) {
  test.describe(`Try it beside the editor at ${size.width} by ${size.height}`, () => {
    test.use({ viewport: size });

    test("both canvases are in view, the page does not scroll, a new road shows in Try it", async ({ page }) => {
      await openMaker(page);
      await expect(page.locator("#try-it")).toBeVisible();
      const b = await boxes(page);
      for (const [name, c] of [
        ["editor", b.editor],
        ["try it", b.tryIt],
      ] as const) {
        expect(c.x, name).toBeGreaterThanOrEqual(0);
        expect(c.y, name).toBeGreaterThanOrEqual(0);
        expect(c.x + c.width, name).toBeLessThanOrEqual(b.innerWidth);
        expect(c.y + c.height, name).toBeLessThanOrEqual(b.innerHeight);
      }
      expect(b.tryIt.x).toBeGreaterThanOrEqual(b.editor.x + b.editor.width);
      expect(b.editor.height).toBeGreaterThanOrEqual(288);
      expect(b.scrollHeight).toBeLessThanOrEqual(b.innerHeight);
      expect(b.scrollWidth).toBeLessThanOrEqual(b.innerWidth);

      // The side column scrolls by itself and reaches Save.
      await page.locator("#save-name").scrollIntoViewIfNeeded();
      await expect(page.locator("#save-name")).toBeInViewport();
      expect((await boxes(page)).scrollHeight).toBeLessThanOrEqual(b.innerHeight);

      // A road drawn in the editor, then a place at each end, shows in Try it.
      expect(await countPixels(page, ROUTE_LINE, 3, "try-canvas")).toBe(0);
      await page.click("#tool-road");
      for (const p of [
        [100, 300],
        [500, 300],
      ] as const) {
        const at = await worldToPage(page, p[0], p[1]);
        await page.mouse.click(at.x, at.y);
      }
      await page.keyboard.press("Enter");
      expect(await counts(page)).toMatchObject({ roads: 1 });
      await expect
        .poll(async () => (await tryData(page)).viewShown, { timeout: 1000 })
        .toBe(true);
      await expect(page.locator("#try-guidance")).not.toHaveText("Draw a road first.", { timeout: 1000 });
      await expect.poll(() => inkPixels(page), { timeout: 1000 }).toBeGreaterThan(200);
    });
  });
}

for (const width of [1099, 820]) {
  test.describe(`Try it under the editor at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("Try it sits below the editor", async ({ page }) => {
      await openMaker(page);
      await expect(page.locator("#try-it")).toBeVisible();
      const b = await boxes(page);
      expect(b.tryIt.y).toBeGreaterThanOrEqual(b.editor.y + b.editor.height);
      expect(b.scrollWidth).toBeLessThanOrEqual(b.innerWidth);
    });
  });
}

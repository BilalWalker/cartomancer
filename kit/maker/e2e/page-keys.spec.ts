// Undo and redo keys with the focus outside the drawing area.

import { counts, expect, openMaker, test, worldToPage } from "./helpers";

test("Ctrl+Z and Ctrl+Y work with the focus on a field of the Details panel", async ({ page }) => {
  await openMaker(page);
  await page.click("#tool-block");
  const at = await worldToPage(page, 400, 300);
  await page.mouse.click(at.x, at.y);
  expect((await counts(page)).props).toBe(1);

  await page.focus("#block-kind");
  await expect(page.locator("#block-kind")).toBeFocused();
  await page.keyboard.press("Control+z");
  expect((await counts(page)).props).toBe(0);
  await page.keyboard.press("Control+y");
  expect((await counts(page)).props).toBe(1);

  // In the drawing area one press is still one step.
  await page.focus("#editor-canvas");
  await page.keyboard.press("Control+z");
  expect((await counts(page)).props).toBe(0);
  await page.keyboard.press("Control+z");
  expect((await counts(page)).props).toBe(0);
});

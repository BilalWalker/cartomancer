import { expect, openMaker, test } from "./helpers";

test("the hint for the active tool sits just under the canvas", async ({ page }) => {
  await openMaker(page);
  const hint = page.locator("#tool-hint");
  await expect(hint).toBeVisible();
  const select = await hint.textContent();
  expect(select).not.toBe("");

  await page.click("#tool-road");
  await expect(hint).toHaveText("Click to add points. Click the last point again, double click, press Enter or pick another tool to finish. Escape cancels.");

  const canvasBox = (await page.locator("#editor-canvas").boundingBox())!;
  const hintBox = (await hint.boundingBox())!;
  expect(hintBox.y).toBeGreaterThanOrEqual(canvasBox.y + canvasBox.height - 1);
  expect(hintBox.y - (canvasBox.y + canvasBox.height)).toBeLessThan(40);

  await page.keyboard.press("v");
  await expect(hint).toHaveText(select!);
});

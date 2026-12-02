import { expect, openMaker, test } from "./helpers";

test("the Help button opens the panel, Escape closes it and focus returns", async ({ page }) => {
  await openMaker(page);
  await page.focus("#btn-help");
  await page.click("#btn-help");
  await expect(page.locator("#help-panel")).toBeVisible();
  await expect(page.locator("#help-close")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#help-panel")).toBeHidden();
  await expect(page.locator("#btn-help")).toBeFocused();
});

test("? on the canvas opens the panel and Close returns focus to the canvas", async ({ page }) => {
  await openMaker(page);
  await page.focus("#editor-canvas");
  await page.keyboard.press("?");
  await expect(page.locator("#help-panel")).toBeVisible();
  await page.click("#help-close");
  await expect(page.locator("#help-panel")).toBeHidden();
  await expect(page.locator("#editor-canvas")).toBeFocused();
});

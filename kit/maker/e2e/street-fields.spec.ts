// The name and the speed of a street, set in the Road part of the Details panel.

import { expect, history, openMaker, saveText, selection, test, worldToPage } from "./helpers";

interface Saved {
  roads: Array<{ id: string; name?: string; speed?: number }>;
}

test("a drawn road gets a name and a speed, both kept in the saved map and undone step by step", async ({ page }) => {
  await openMaker(page);
  await page.click("#tool-road");
  const from = await worldToPage(page, 300, 300);
  const to = await worldToPage(page, 500, 300);
  await page.mouse.click(from.x, from.y);
  await page.mouse.click(to.x, to.y);
  await page.keyboard.press("Enter");
  await page.click("#tool-select");
  const middle = await worldToPage(page, 400, 300);
  await page.mouse.click(middle.x, middle.y);
  expect((await selection(page))?.type).toBe("road");

  const steps = (await history(page)).undo;
  await page.fill("#road-name", "Mill Road");
  await page.dispatchEvent("#road-name", "change");
  await expect(page.locator("#status-line")).toContainText("has this name now");
  await page.selectOption("#road-speed", "highway");
  expect((await history(page)).undo).toBe(steps + 2);

  const saved = JSON.parse(await saveText(page)) as Saved;
  expect(saved.roads.every((r) => r.name === "Mill Road" && r.speed === 2)).toBe(true);
  await expect(page.locator("#details-body")).toContainText("of Mill Road");

  await page.click("#btn-undo");
  await page.click("#btn-undo");
  const back = JSON.parse(await saveText(page)) as Saved;
  expect(back.roads.every((r) => r.name === undefined && r.speed === undefined)).toBe(true);
});

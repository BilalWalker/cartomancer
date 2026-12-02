import { counts, engineAccepts, expect, openMaker, problemCodes, saveText, selection, test, worldToPage } from "./helpers";

test("draw a blocked area, change its kind, and a road through it is a problem", async ({ page }) => {
  await openMaker(page);

  // A road first, then an area across it.
  await page.click("#tool-road");
  for (const [x, y] of [[100, 300], [700, 300]] as const) {
    const at = await worldToPage(page, x, y);
    await page.mouse.click(at.x, at.y);
  }
  await page.keyboard.press("Enter");
  expect((await counts(page)).roads).toBe(1);

  await page.click("#tool-area");
  await expect(page.locator("#tool-hint")).toHaveText(/double click/);
  const corners = [[350, 200], [450, 200]] as const;
  for (const [x, y] of corners) {
    const at = await worldToPage(page, x, y);
    await page.mouse.click(at.x, at.y);
  }
  // Two corners are not enough: it says so and keeps drawing.
  await page.keyboard.press("Enter");
  await expect(page.locator("#status-line")).toContainText("3 points");
  expect((await counts(page)).blockedAreas).toBe(0);

  const third = await worldToPage(page, 450, 400);
  await page.mouse.click(third.x, third.y);
  const fourth = await worldToPage(page, 350, 400);
  await page.mouse.dblclick(fourth.x, fourth.y);
  expect((await counts(page)).blockedAreas).toBe(1);
  expect(await selection(page)).toMatchObject({ type: "area" });
  await expect(page.locator("#area-form")).toBeVisible();

  await page.selectOption("#area-kind", "water");
  await expect.poll(() => problemCodes(page)).toContain("blocked-road");

  const text = await saveText(page);
  expect(engineAccepts(text)).toEqual({ ok: true, errors: [] });
  const saved = JSON.parse(text) as { blockedAreas: Array<{ kind: string; polygon: unknown[] }> };
  expect(saved.blockedAreas).toHaveLength(1);
  expect(saved.blockedAreas[0]).toMatchObject({ kind: "water" });

  await page.click("#area-delete");
  expect((await counts(page)).blockedAreas).toBe(0);
  await expect.poll(() => problemCodes(page)).not.toContain("blocked-road");
});

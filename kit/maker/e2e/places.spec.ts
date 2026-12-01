import { counts, engineAccepts, expect, openMaker, saveText, selection, test, worldToPage } from "./helpers";

test("add a place by mouse, name it, and the saved file holds it", async ({ page }) => {
  await openMaker(page);
  await page.click("#tool-place");
  await expect(page.locator("#tool-hint")).toHaveText(/name it/);

  const at = await worldToPage(page, 400, 300);
  await page.mouse.click(at.x, at.y);
  await expect(page.locator("#place-dialog")).toBeVisible();
  await expect(page.locator("#place-add-name")).toBeFocused();
  expect((await counts(page)).places).toBe(0);

  // An empty name is refused in words and the dialog stays.
  await page.click("#place-add-confirm");
  await expect(page.locator("#place-add-error")).toBeVisible();
  expect((await counts(page)).places).toBe(0);

  await page.fill("#place-add-name", "Harbour Bank");
  await page.fill("#place-add-category", "service");
  await page.click("#place-add-confirm");
  await expect(page.locator("#place-dialog")).toBeHidden();
  expect((await counts(page)).places).toBe(1);
  expect(await selection(page)).toMatchObject({ type: "place" });
  await expect(page.locator("#place-name")).toHaveValue("Harbour Bank");

  const text = await saveText(page);
  expect(engineAccepts(text)).toEqual({ ok: true, errors: [] });
  const saved = JSON.parse(text) as { places: Array<{ name: string; category: string; x: number; y: number }> };
  expect(saved.places).toHaveLength(1);
  expect(saved.places[0]).toMatchObject({ name: "Harbour Bank", category: "service" });
  expect(saved.places[0]!.x).toBeCloseTo(400, 0);
  expect(saved.places[0]!.y).toBeCloseTo(300, 0);
});

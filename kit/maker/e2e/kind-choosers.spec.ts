import { counts, expect, openMaker, saveText, test, worldToPage } from "./helpers";

test("the area kind list shows only for the Blocked area tool, and the new area gets the kind", async ({ page }) => {
  await openMaker(page);
  await expect(page.locator("#area-chooser-kind")).toBeHidden();
  await page.click("#tool-area");
  await expect(page.getByLabel("Kind for new areas")).toBeVisible();
  await expect(page.locator("#block-chooser-kind")).toBeHidden();

  await page.selectOption("#area-chooser-kind", "water");
  await page.focus("#area-chooser-kind");
  await expect(page.locator("#area-chooser-kind")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#editor-canvas")).toBeFocused();
  await expect(page.locator("#tool-area")).toHaveAttribute("aria-pressed", "true");

  const corners = [[300, 200], [500, 200], [500, 400]] as const;
  for (const [x, y] of corners) {
    const at = await worldToPage(page, x, y);
    await page.mouse.click(at.x, at.y);
  }
  const last = await worldToPage(page, 300, 400);
  await page.mouse.dblclick(last.x, last.y);
  expect((await counts(page)).blockedAreas).toBe(1);
  await expect(page.locator("#area-chooser-kind")).toHaveValue("water");

  const saved = JSON.parse(await saveText(page)) as { blockedAreas: Array<{ kind: string }> };
  expect(saved.blockedAreas[0]).toMatchObject({ kind: "water" });

  await page.click("#tool-select");
  await expect(page.locator("#area-chooser-kind")).toBeHidden();
});

test("the block kind list shows only for the Block tool, and the new block gets the kind", async ({ page }) => {
  await openMaker(page);
  await page.click("#tool-block");
  await expect(page.getByLabel("Kind for new blocks")).toBeVisible();
  await expect(page.locator("#area-chooser-kind")).toBeHidden();

  await page.selectOption("#block-chooser-kind", "tower");
  await page.focus("#block-chooser-kind");
  await expect(page.locator("#block-chooser-kind")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#editor-canvas")).toBeFocused();
  await expect(page.locator("#tool-block")).toHaveAttribute("aria-pressed", "true");

  const at = await worldToPage(page, 400, 300);
  await page.mouse.click(at.x, at.y);
  expect((await counts(page)).props).toBe(1);

  const saved = JSON.parse(await saveText(page)) as { props: Array<{ kind: string }> };
  expect(saved.props[0]).toMatchObject({ kind: "tower" });
});

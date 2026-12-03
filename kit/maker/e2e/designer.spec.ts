import { counts, engineAccepts, expect, openMaker, saveText, test, worldToPage } from "./helpers";

test("the building designer shapes a tower, saves it to My buildings, and the Building tool puts it down", async ({ page }) => {
  await openMaker(page);
  await expect(page.locator("#building-row")).toBeHidden();
  await page.click("#tool-building");
  await expect(page.locator("#building-row")).toBeVisible();
  await expect(page.locator("#designer")).toBeHidden();
  await page.click("#btn-designer");
  await expect(page.locator("#designer")).toBeVisible();

  // Start from the tower with a spire, add a tier, name it.
  await page.selectOption("#designer-start", "preset:spireTower");
  await expect(page.locator("#designer-roof")).toHaveValue("spire");
  await expect(page.locator("#designer-tiers .designer-tier")).toHaveCount(1);
  await page.click("#designer-add-tier");
  await expect(page.locator("#designer-tiers .designer-tier")).toHaveCount(2);
  await page.fill("#designer-name", "Glass spire");

  // A size out of range is said, and saving does nothing then.
  await page.fill("#designer-width", "0");
  await expect(page.locator("#designer-message")).toContainText("from 2 to 200");
  await page.fill("#designer-width", "18");
  await expect(page.locator("#designer-message")).toHaveText("");

  await page.click("#designer-save");
  await expect(page.locator("#designer-message")).toContainText("Glass spire");
  await expect(page.locator("#building-design")).toHaveValue("mine:0");
  const kept = await page.evaluate(() => localStorage.getItem("cartomancer-maker.buildings.v1"));
  expect(JSON.parse(kept ?? "[]")[0].name).toBe("Glass spire");

  // The Building tool puts the design down where the map is clicked.
  const before = (await counts(page)).props;
  const at = await worldToPage(page, 400, 300);
  await page.mouse.click(at.x, at.y);
  expect((await counts(page)).props).toBe(before + 1);

  // The saved map holds the shape, and the kit loads it.
  const text = await saveText(page);
  expect(engineAccepts(text).ok).toBe(true);
  const props = (JSON.parse(text) as { props: { kind: string; shape?: { tiers?: unknown[]; roof?: string } }[] }).props;
  const tower = props.find((p) => p.shape?.roof === "spire");
  expect(tower?.kind).toBe("tower");
  expect(tower?.shape?.tiers).toHaveLength(2);

  // A ready-made design from the tool's list, and back to the style of the Buildings list.
  await page.selectOption("#building-design", "preset:podium");
  const there = await worldToPage(page, 250, 200);
  await page.mouse.click(there.x, there.y);
  await page.selectOption("#building-design", "");
  const plain = await worldToPage(page, 550, 200);
  await page.mouse.click(plain.x, plain.y);
  expect((await counts(page)).props).toBe(before + 3);

  await page.click("#designer-close");
  await expect(page.locator("#designer")).toBeHidden();
});

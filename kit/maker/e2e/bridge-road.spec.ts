// A bridge drawn with the Road tool: it passes over the street it crosses.

import { counts, expect, history, openMaker, problemCodes, saveText, test, worldToPage } from "./helpers";

interface Saved {
  nodes: Array<{ id: string; x: number; y: number; elevation?: number }>;
  roads: Array<{ id: string; fromNodeId: string; toNodeId: string }>;
}

test("a road drawn as a bridge passes over the street: no shared point, raised points, no problem", async ({ page }) => {
  await openMaker(page);
  await page.click("#tool-road");
  const road = async (from: [number, number], to: [number, number]): Promise<void> => {
    const a = await worldToPage(page, from[0], from[1]);
    const b = await worldToPage(page, to[0], to[1]);
    await page.mouse.click(a.x, a.y);
    await page.mouse.click(b.x, b.y);
    await page.keyboard.press("Enter");
  };
  await road([250, 300], [550, 300]);
  expect(await counts(page)).toMatchObject({ nodes: 2, roads: 1 });

  // Both choices of the Road tool stand in one row.
  const curved = await page.locator("#road-curved").boundingBox();
  const over = await page.locator("#road-over").boundingBox();
  expect(Math.abs((curved?.y ?? 0) - (over?.y ?? 99))).toBeLessThan(4);

  await page.check("#road-over");
  const steps = (await history(page)).undo;
  await road([400, 180], [400, 420]);
  expect((await history(page)).undo).toBe(steps + 1);
  expect(await problemCodes(page)).toEqual([]);

  const saved = JSON.parse(await saveText(page)) as Saved;
  // The street is still one road, and no road joins it to the bridge.
  expect(saved.roads.length).toBeGreaterThan(3);
  const street = saved.roads[0]!;
  const streetNodes = new Set([street.fromNodeId, street.toNodeId]);
  for (const r of saved.roads.slice(1)) expect(streetNodes.has(r.fromNodeId) || streetNodes.has(r.toNodeId)).toBe(false);
  const heights = saved.nodes.map((n) => n.elevation ?? 0);
  expect(Math.max(...heights)).toBe(9);
  expect(heights.filter((h) => h > 0).length).toBeGreaterThanOrEqual(2);

  await page.click("#btn-undo");
  expect(await counts(page)).toMatchObject({ nodes: 2, roads: 1 });
});

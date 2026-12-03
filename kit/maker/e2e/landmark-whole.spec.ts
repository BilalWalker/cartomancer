// A landmark dropped with the Block tool, then moved and deleted as a whole
// through the ground shape all its parts lie on.

import { counts, expect, history, openMaker, saveText, selection, test, worldToPage } from "./helpers";

interface Saved {
  props: Array<{ id: string; x: number; y: number }>;
  groundAreas?: Array<{ id: string; polygon: Array<{ x: number; y: number }> }>;
}

test("a car park is dropped in one step, moved with its parts, and deleted with them", async ({ page }) => {
  await openMaker(page);
  await page.click("#tool-block");
  await page.selectOption("#block-chooser-kind", "landmark:car-park");
  const middle = await worldToPage(page, 400, 300);
  const steps = (await history(page)).undo;
  await page.mouse.click(middle.x, middle.y);
  expect((await history(page)).undo).toBe(steps + 1);
  expect((await counts(page)).props).toBe(1);
  const dropped = JSON.parse(await saveText(page)) as Saved;
  expect(dropped.groundAreas).toHaveLength(11);

  // The tarmac beside the bays, away from every corner: the first shape of the landmark.
  await page.click("#tool-select");
  const paving = await worldToPage(page, 446, 300);
  await page.mouse.click(paving.x, paving.y);
  expect(await selection(page)).toEqual({ type: "ground", id: dropped.groundAreas?.[0]?.id });
  await page.check("#ground-carry");

  await page.mouse.move(paving.x, paving.y);
  await page.mouse.down();
  await page.mouse.move(paving.x + 30, paving.y + 20, { steps: 4 });
  await page.mouse.move(paving.x + 60, paving.y + 40, { steps: 4 });
  await page.mouse.up();
  const moved = JSON.parse(await saveText(page)) as Saved;
  const by = { x: moved.props[0]!.x - dropped.props[0]!.x, y: moved.props[0]!.y - dropped.props[0]!.y };
  expect(by.x).toBeGreaterThan(5);
  expect(by.y).toBeGreaterThan(5);
  // Every ground shape of the landmark went the same way.
  for (const [i, shape] of (moved.groundAreas ?? []).entries()) {
    expect(shape.polygon[0]!.x - dropped.groundAreas![i]!.polygon[0]!.x).toBeCloseTo(by.x, 6);
    expect(shape.polygon[0]!.y - dropped.groundAreas![i]!.polygon[0]!.y).toBeCloseTo(by.y, 6);
  }

  await page.click("#ground-delete-all");
  expect((await counts(page)).props).toBe(0);
  expect((JSON.parse(await saveText(page)) as Saved).groundAreas ?? []).toHaveLength(0);
  await page.click("#btn-undo");
  expect((await counts(page)).props).toBe(1);
});

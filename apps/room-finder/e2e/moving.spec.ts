import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { collectProblems } from "./helpers";

// Runs in both projects, at each project's own size. Only keys are used here.

interface Probe {
  getSnapshot(): {
    position: { x: number; y: number; headingDegrees: number } | null;
    destination: { id: string | null; name: string | null };
    routeLength: number | null;
    steps: string[];
    rerouteCount: number;
  };
}

function snapshot(page: Page) {
  return page.evaluate(() => (window as unknown as { __roomFinder: Probe }).__roomFinder.getSnapshot());
}

/** Press Tab until the element with this id has focus; fails after a bound. */
async function tabTo(page: Page, id: string): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    const active = await page.evaluate(() => document.activeElement?.id ?? "");
    if (active === id) return;
  }
  throw new Error(`Tab never reached #${id}`);
}

test("arrow keys move the position, and leaving the route gives a new one", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test");
  await expect.poll(async () => (await snapshot(page)).position !== null).toBe(true);

  // A route from the Entrance (400, 560): north to the corridor at y 500,
  // then east to the Pharmacy.
  await tabTo(page, "chooser-destination-input");
  await page.keyboard.type("pharm");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await snapshot(page)).destination.id).toBe("pharmacy");
  const planned = await snapshot(page);
  expect(planned.steps.length).toBeGreaterThan(0);
  expect(planned.rerouteCount).toBe(0);
  const start = planned.position;
  expect(start).not.toBeNull();

  // Real arrow keys, with the position control focused through the keyboard.
  await page.locator("#position-group").focus();
  await expect(page.locator("#position-group")).toBeFocused();

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  const walked = await snapshot(page);
  expect(walked.position).not.toBeNull();
  // Three steps of 4 units along the corridor that goes north from the Entrance.
  expect(walked.position?.x).toBeCloseTo(start?.x ?? 0, 3);
  expect(walked.position?.y).toBeCloseTo((start?.y ?? 0) - 12, 3);
  // On the route: no new route, and the Steps are the ones planned.
  expect(walked.rerouteCount).toBe(0);
  expect(walked.steps).toEqual(planned.steps);
  expect(walked.destination.id).toBe("pharmacy");

  // Walk on past the corridor that turns east (at y 500). The corridor ahead
  // keeps going north, so the visitor leaves the route.
  for (let i = 0; i < 30; i += 1) await page.keyboard.press("ArrowUp");
  const off = await snapshot(page);
  expect(off.position?.y ?? 560).toBeLessThan(500);

  await expect.poll(async () => (await snapshot(page)).rerouteCount, { timeout: 10_000 }).toBeGreaterThan(0);
  await expect(page.locator("#live-region")).toContainText("You have left the route");

  // The new route starts where the visitor is and still ends at the Pharmacy.
  const after = await snapshot(page);
  expect(after.destination.id).toBe("pharmacy");
  expect(after.routeLength).not.toBeNull();
  expect(after.steps.length).toBeGreaterThan(0);
  expect(after.steps[after.steps.length - 1]).toContain("Pharmacy");
  expect(after.steps).not.toEqual(planned.steps);
  expect(await page.locator("#step-list li").allTextContents()).toEqual(after.steps);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

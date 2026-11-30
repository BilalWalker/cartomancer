import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { collectProblems } from "./helpers";

// Desktop size, in both projects: these checks are about the 1280 by 800 page.
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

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

test("first load: title, floor plan canvas, start position, no route yet", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test");

  await expect(page).toHaveTitle("Room Finder: clinic floor guide");
  await expect(page.locator("#chooser-start-input")).toBeVisible();
  await expect(page.locator("#chooser-destination-input")).toBeVisible();
  await expect(page.locator("#map-canvas")).toBeVisible();

  const size = await page.locator("#map-canvas").evaluate((el) => ({ w: el.clientWidth, h: el.clientHeight }));
  expect(size.w).toBeGreaterThan(0);
  expect(size.h).toBeGreaterThan(0);

  await expect.poll(async () => (await snapshot(page)).position !== null).toBe(true);
  const first = await snapshot(page);
  expect(first.destination).toEqual({ id: null, name: null });
  expect(first.routeLength).toBeNull();
  expect(first.steps).toEqual([]);
  await expect(page.locator("#step-list li")).toHaveCount(0);
  await expect(page.locator("#chooser-start-list button[aria-pressed='true']")).toContainText("Entrance");

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("first route with the keyboard alone: type, Tab to the Room, Enter", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test");
  await expect.poll(async () => (await snapshot(page)).position !== null).toBe(true);

  await tabTo(page, "chooser-destination-input");
  await page.keyboard.type("pharm");
  await expect(page.locator("#chooser-destination-list button")).toHaveCount(1);
  await expect(page.locator("#live-region")).toHaveText("1 room matches.");

  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.getAttribute("data-room-id") ?? "");
  expect(focused).toBe("pharmacy");
  await page.keyboard.press("Enter");

  await expect.poll(async () => (await snapshot(page)).destination.id).toBe("pharmacy");
  const after = await snapshot(page);
  expect(after.destination.name).toBe("Pharmacy");
  expect(after.routeLength).not.toBeNull();
  expect(after.routeLength ?? 0).toBeGreaterThan(0);
  expect(after.steps.length).toBeGreaterThan(0);
  expect(after.steps[after.steps.length - 1]).toContain("Pharmacy");
  expect(after.rerouteCount).toBe(0);

  const listed = await page.locator("#step-list li").allTextContents();
  expect(listed).toEqual(after.steps);
  await expect(page.locator("#chooser-destination-list button[aria-pressed='true']")).toContainText("Pharmacy");

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

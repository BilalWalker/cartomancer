import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { collectProblems } from "./helpers";

// Runs in both projects, at each project's own size.

interface Probe {
  getSnapshot(): {
    position: { x: number; y: number; headingDegrees: number } | null;
    destination: { id: string | null; name: string | null };
    routeLength: number | null;
    steps: string[];
  };
}

function snapshot(page: Page) {
  return page.evaluate(() => (window as unknown as { __roomFinder: Probe }).__roomFinder.getSnapshot());
}

test("opening a Route_Link gives the route and the Steps", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test#from=laboratory&to=pharmacy");

  await expect.poll(async () => (await snapshot(page)).destination.id).toBe("pharmacy");
  const after = await snapshot(page);
  expect(after.destination.name).toBe("Pharmacy");
  // The visitor starts at the Laboratory (200, 270) named in the link.
  expect(after.position?.x).toBeCloseTo(200, 3);
  expect(after.position?.y).toBeCloseTo(270, 3);
  expect(after.routeLength ?? 0).toBeGreaterThan(0);
  expect(after.steps.length).toBeGreaterThan(0);
  expect(after.steps[after.steps.length - 1]).toContain("Pharmacy");

  expect(await page.locator("#step-list li").allTextContents()).toEqual(after.steps);
  await expect(page.locator("#chooser-start-list button[aria-pressed='true']")).toContainText("Laboratory");
  await expect(page.locator("#chooser-destination-list button[aria-pressed='true']")).toContainText("Pharmacy");

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("a Route_Link with the entrance start also gives a route", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test#from=entrance&to=pharmacy");

  await expect.poll(async () => (await snapshot(page)).destination.id).toBe("pharmacy");
  const after = await snapshot(page);
  expect(after.routeLength ?? 0).toBeGreaterThan(0);
  expect(after.steps.length).toBeGreaterThan(0);
  expect(after.steps[after.steps.length - 1]).toContain("Pharmacy");
  expect(await page.locator("#step-list li").allTextContents()).toEqual(after.steps);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

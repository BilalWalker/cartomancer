import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe };

function state(page: Page): Promise<ProbeState> {
  return page.evaluate(() => (window as ProbeWindow).__cityRun!.getState());
}

/** A plain description of the focused element: tag and id. */
function focused(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement;
    return el ? `${el.tagName.toLowerCase()}#${el.id}` : "none";
  });
}

function focusIsInsideOverlay(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const overlay = document.getElementById("map-overlay");
    return overlay !== null && overlay.contains(document.activeElement);
  });
}

function overlayHidden(page: Page): Promise<boolean> {
  return page.evaluate(() => document.getElementById("map-overlay")!.hidden);
}

/** Waits for the car to be driving, then returns the first state. */
async function start(page: Page): Promise<ProbeState> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");
  return state(page);
}

async function openWithM(page: Page): Promise<void> {
  await page.keyboard.press("m");
  await expect.poll(() => overlayHidden(page), { timeout: 5_000 }).toBe(false);
  await expect.poll(() => focused(page), { timeout: 5_000 }).toBe("canvas#full-map");
}

test("M opens the full map, pauses the run and ignores driving keys", async ({ page }) => {
  const problems = collectProblems(page);
  const s0 = await start(page);
  expect(s0.destinationId).toBeDefined();

  await openWithM(page);
  const open = await state(page);
  expect(open.overlayOpen).toBe(true);
  expect(open.phase).toBe("paused");

  const size = await page.evaluate(() => {
    const c = document.getElementById("full-map") as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    return { w: r.width, h: r.height };
  });
  expect(size.w).toBeGreaterThan(0);
  expect(size.h).toBeGreaterThan(0);

  // A real-time wait on purpose: the timer must not grow over about half a
  // second of page time, and no state change signals "still stopped".
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  expect((await state(page)).elapsedMs).toBe(open.elapsedMs);

  // Hold a driving key for a moment: the car must not move.
  await page.keyboard.down("ArrowUp");
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 400)));
  await page.keyboard.up("ArrowUp");
  const after = await state(page);
  expect(after.car.x).toBe(open.car.x);
  expect(after.car.y).toBe(open.car.y);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("choosing a place with the keyboard starts a new run to it", async ({ page }) => {
  const problems = collectProblems(page);
  const s0 = await start(page);
  const openerBefore = await focused(page);

  await openWithM(page);

  // ] moves the place focus; stop at a place that is not the destination.
  let chosen = "";
  for (let i = 0; i < 10 && chosen === ""; i++) {
    await page.keyboard.press("]");
    await expect
      .poll(() => page.locator("#map-live").innerText(), { timeout: 5_000 })
      .not.toBe("");
    const text = await page.locator("#map-live").innerText();
    const match = /Focused place: (.+)\. Press Enter/.exec(text);
    if (match && match[1] !== s0.destinationName) chosen = match[1];
  }
  expect(chosen).not.toBe("");

  await page.keyboard.press("Enter");
  await expect.poll(() => overlayHidden(page), { timeout: 5_000 }).toBe(true);
  expect(await focused(page)).toBe(openerBefore);

  await expect.poll(async () => (await state(page)).phase, { timeout: 5_000 }).toBe("driving");
  const next = await state(page);
  expect(next.overlayOpen).toBe(false);
  expect(next.elapsedMs).toBeLessThan(3_000);
  expect(next.destinationName).toBe(chosen);
  expect(next.destinationId).not.toBe(s0.destinationId);
  expect(next.resultVisible).toBe(false);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("Escape on a fresh open returns focus and resumes the run", async ({ page }) => {
  const problems = collectProblems(page);
  const s0 = await start(page);
  const openerBefore = await focused(page);

  await openWithM(page);
  await page.keyboard.press("Escape");
  await expect.poll(() => overlayHidden(page), { timeout: 5_000 }).toBe(true);
  expect(await focused(page)).toBe(openerBefore);

  await expect.poll(async () => (await state(page)).phase, { timeout: 5_000 }).toBe("driving");
  const resumed = await state(page);
  expect(resumed.destinationId).toBe(s0.destinationId);
  expect(resumed.overlayOpen).toBe(false);
  await expect
    .poll(async () => (await state(page)).elapsedMs, { timeout: 5_000 })
    .toBeGreaterThan(resumed.elapsedMs + 200);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("Tab stays inside the open map and the Close button closes it", async ({ page }) => {
  const problems = collectProblems(page);
  await start(page);
  const openerBefore = await focused(page);

  await openWithM(page);
  // More presses than there are focusable elements in the overlay.
  const reached = new Set<string>();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await focusIsInsideOverlay(page), `Tab ${i + 1}`).toBe(true);
    reached.add(await focused(page));
  }
  // Every control of the open map takes the focus.
  const controls = await page.evaluate(() =>
    Array.from(document.querySelectorAll("#map-overlay canvas, #map-overlay button"), (el) => `${el.tagName.toLowerCase()}#${el.id}`),
  );
  expect(controls.length).toBe(8);
  expect([...reached].sort()).toEqual([...controls].sort());
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await focusIsInsideOverlay(page), `Shift+Tab ${i + 1}`).toBe(true);
  }

  // Tab to the Close button (bounded), then press Enter.
  for (let i = 0; i < 9 && (await focused(page)) !== "button#map-close"; i++) {
    await page.keyboard.press("Tab");
  }
  expect(await focused(page)).toBe("button#map-close");
  await page.keyboard.press("Enter");
  await expect.poll(() => overlayHidden(page), { timeout: 5_000 }).toBe(true);
  expect(await focused(page)).toBe(openerBefore);
  await expect.poll(async () => (await state(page)).phase, { timeout: 5_000 }).toBe("driving");

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("the Map button opens the map from the keyboard and Escape gives focus back", async ({ page }) => {
  const problems = collectProblems(page);
  await start(page);

  // Tab from the start of the page until the Map button has focus (bounded).
  for (let i = 0; i < 30 && (await focused(page)) !== "button#map-button"; i++) {
    await page.keyboard.press("Tab");
  }
  expect(await focused(page)).toBe("button#map-button");

  await page.keyboard.press("Enter");
  await expect.poll(() => overlayHidden(page), { timeout: 5_000 }).toBe(false);
  expect((await state(page)).overlayOpen).toBe(true);
  expect(await focused(page)).toBe("canvas#full-map");

  await page.keyboard.press("Escape");
  await expect.poll(() => overlayHidden(page), { timeout: 5_000 }).toBe(true);
  expect(await focused(page)).toBe("button#map-button");

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

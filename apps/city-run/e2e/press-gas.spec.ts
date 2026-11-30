import { expect, test } from "@playwright/test";
import type { CDPSession, Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe };

interface Point {
  x: number;
  y: number;
}

function state(page: Page): Promise<ProbeState> {
  return page.evaluate(() => (window as ProbeWindow).__cityRun!.getState());
}

/** Shortest signed angle from a to b in degrees, in (-180, 180]. */
function angleDelta(a: number, b: number): number {
  let d = (b - a) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

async function box(page: Page, id: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await page.locator(`[data-button="${id}"]`).boundingBox();
  if (b === null) throw new Error(`button ${id} has no box`);
  return b;
}

async function centre(page: Page, id: string): Promise<Point> {
  const b = await box(page, id);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

function touchPoints(points: Point[]): { x: number; y: number; id: number }[] {
  return points.map((p, i) => ({ x: p.x, y: p.y, id: i + 1 }));
}

async function waitCoasting(page: Page): Promise<void> {
  const atRelease = (await state(page)).car.speed;
  await expect
    .poll(async () => (await state(page)).car.speed, { timeout: 15_000 })
    .toBeLessThan(atRelease - 3);
}

test("a real touch on the on-screen buttons drives, steers and releases", async ({ page }) => {
  // The car moves in real time, so holding touches until it has moved and
  // turned takes a few seconds. Polls have their own timeouts; no sleeps.
  test.setTimeout(90_000);
  const problems = collectProblems(page);

  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");

  // Layout guard (the full check is task 12.8).
  const viewport = page.viewportSize()!;
  for (const id of ["left", "right", "gas", "brake"]) {
    const b = await box(page, id);
    expect(b.width, `${id} width`).toBeGreaterThanOrEqual(56);
    expect(b.height, `${id} height`).toBeGreaterThanOrEqual(56);
    expect(b.x, `${id} inside viewport`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `${id} inside viewport`).toBeLessThanOrEqual(viewport.width);
    expect(b.y + b.height, `${id} inside viewport`).toBeLessThanOrEqual(viewport.height);
  }
  const half = viewport.width / 2;
  for (const id of ["left", "right"]) {
    expect((await centre(page, id)).x, `${id} in left half`).toBeLessThan(half);
  }
  for (const id of ["gas", "brake"]) {
    expect((await centre(page, id)).x, `${id} in right half`).toBeGreaterThan(half);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  const cdp: CDPSession = await page.context().newCDPSession(page);
  const gas = await centre(page, "gas");
  const left = await centre(page, "left");

  // 1. Hold Gas.
  const s0 = (await state(page)).car;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: touchPoints([gas]) });
  await expect.poll(async () => (await state(page)).car.speed, { timeout: 10_000 }).toBeGreaterThan(5);
  await expect
    .poll(
      async () => {
        const c = (await state(page)).car;
        return Math.hypot(c.x - s0.x, c.y - s0.y);
      },
      { timeout: 10_000 },
    )
    .toBeGreaterThan(5);
  const s1 = (await state(page)).car;
  const moved = Math.hypot(s1.x - s0.x, s1.y - s0.y);
  expect(s1.speed).toBeGreaterThan(s0.speed);

  // 2. Release: the car coasts.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await waitCoasting(page);
  const s2 = (await state(page)).car;

  // 3. Gas and Left together.
  const pre = (await state(page)).car;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: touchPoints([gas, left]),
  });
  await expect
    .poll(async () => (await state(page)).car.speed, { timeout: 10_000 })
    .toBeGreaterThan(pre.speed + 1);
  await expect
    .poll(
      async () => Math.abs(angleDelta(pre.headingDegrees, (await state(page)).car.headingDegrees)),
      { timeout: 10_000 },
    )
    .toBeGreaterThanOrEqual(10);
  const s3 = (await state(page)).car;
  const leftDelta = angleDelta(pre.headingDegrees, s3.headingDegrees);
  expect(leftDelta).toBeLessThan(0);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await waitCoasting(page);

  // 4. Cancel: the controls let go.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: touchPoints([gas]) });
  await expect.poll(async () => (await state(page)).car.speed, { timeout: 10_000 }).toBeGreaterThan(5);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await waitCoasting(page);

  console.log(
    `S0 (${s0.x.toFixed(1)}, ${s0.y.toFixed(1)}) h=${s0.headingDegrees.toFixed(1)} v=${s0.speed.toFixed(1)}; ` +
      `after gas (${s1.x.toFixed(1)}, ${s1.y.toFixed(1)}) v=${s1.speed.toFixed(1)} moved=${moved.toFixed(1)}; ` +
      `after release v=${s2.speed.toFixed(1)}; ` +
      `pre-steer h=${pre.headingDegrees.toFixed(1)} v=${pre.speed.toFixed(1)}; ` +
      `gas+left h=${s3.headingDegrees.toFixed(1)} v=${s3.speed.toFixed(1)} leftDelta=${leftDelta.toFixed(1)}`,
  );
  expect(moved).toBeGreaterThan(5);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

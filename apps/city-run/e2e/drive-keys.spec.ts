import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & {
  __cityRun?: TestProbe;
  __keydownLog?: { code: string; prevented: boolean }[];
};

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

test("real arrow keys drive and steer the car, and do not scroll the page", async ({ page }) => {
  // The car moves in real time, so holding keys until it has turned takes
  // a few seconds. Polls have their own timeouts below; no fixed sleeps.
  test.setTimeout(60_000);
  const problems = collectProblems(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");

  // Registered on window after the app's own listener, so it runs later
  // and sees the final defaultPrevented value.
  await page.evaluate(() => {
    const w = window as ProbeWindow;
    w.__keydownLog = [];
    window.addEventListener("keydown", (e) => {
      w.__keydownLog!.push({ code: e.code, prevented: e.defaultPrevented });
    });
  });

  const s0 = (await state(page)).car;

  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await state(page)).car.speed, { timeout: 10_000 }).toBeGreaterThan(5);

  const preSteer = (await state(page)).car;
  await page.keyboard.down("ArrowLeft");
  await expect
    .poll(
      async () => Math.abs(angleDelta(preSteer.headingDegrees, (await state(page)).car.headingDegrees)),
      { timeout: 10_000 },
    )
    .toBeGreaterThanOrEqual(10);
  // The turn can reach 10 degrees after only ~2 units of travel (the car
  // is still accelerating), so wait on the page's own car position until
  // it has covered the asked distance, with both keys still held.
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
  const leftDelta = angleDelta(preSteer.headingDegrees, s1.headingDegrees);
  console.log(
    `S0 (${s0.x.toFixed(1)}, ${s0.y.toFixed(1)}) h=${s0.headingDegrees.toFixed(1)} v=${s0.speed.toFixed(1)}; ` +
      `S1 (${s1.x.toFixed(1)}, ${s1.y.toFixed(1)}) h=${s1.headingDegrees.toFixed(1)} v=${s1.speed.toFixed(1)}; ` +
      `moved=${moved.toFixed(1)} leftDelta=${leftDelta.toFixed(1)}`,
  );
  expect(moved).toBeGreaterThan(5);
  expect(s1.speed).toBeGreaterThan(s0.speed);
  expect(leftDelta).toBeLessThan(0);

  await page.keyboard.up("ArrowLeft");
  await page.keyboard.up("ArrowUp");
  const atRelease = (await state(page)).car.speed;
  await expect
    .poll(async () => (await state(page)).car.speed, { timeout: 10_000 })
    .toBeLessThan(atRelease - 3);

  // A right turn raises the heading.
  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await state(page)).car.speed, { timeout: 10_000 }).toBeGreaterThan(5);
  const preRight = (await state(page)).car;
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => Math.abs(angleDelta(preRight.headingDegrees, (await state(page)).car.headingDegrees)),
      { timeout: 10_000 },
    )
    .toBeGreaterThanOrEqual(10);
  const rightDelta = angleDelta(preRight.headingDegrees, (await state(page)).car.headingDegrees);
  expect(rightDelta).toBeGreaterThan(0);
  await page.keyboard.up("ArrowRight");
  await page.keyboard.up("ArrowUp");

  // Brake and the other scroll keys.
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");

  const scroll = await page.evaluate(() => ({
    y: window.scrollY,
    top: document.documentElement.scrollTop,
  }));
  expect(scroll.y).toBe(0);
  expect(scroll.top).toBe(0);

  const log = await page.evaluate(() => (window as ProbeWindow).__keydownLog!);
  for (const code of ["ArrowUp", "ArrowLeft", "Space", "ArrowDown"]) {
    const entries = log.filter((e) => e.code === code);
    expect(entries.length, `${code} keydown seen`).toBeGreaterThan(0);
    expect(entries.every((e) => e.prevented), `${code} default prevented`).toBe(true);
  }

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

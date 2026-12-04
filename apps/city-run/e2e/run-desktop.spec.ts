import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { hudDestination, rerouteNotice, resultKicker, resultLine, resultTitle } from "../src/voice";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe };

function state(page: Page): Promise<ProbeState> {
  return page.evaluate(() => (window as ProbeWindow).__cityRun!.getState());
}

test("a full run on desktop: reroute, arrive, result, next run", async ({ page }) => {
  // The run is real time at 60 frames per second, so a whole drive takes
  // many seconds. A longer per-test timeout is legitimate here.
  test.setTimeout(90_000);
  const problems = collectProblems(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);

  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");
  const first = await state(page);
  expect(first.destinationName).toBeTruthy();
  const name = first.destinationName as string;
  await expect(page.locator("#hud-destination")).toHaveText(hudDestination(name));

  await page.evaluate(() => (window as ProbeWindow).__cityRun!.setAutopilot(true));

  // Wait until the car has really travelled a bit.
  await expect
    .poll(async () => (await state(page)).distanceUnits, { timeout: 30_000 })
    .toBeGreaterThan(50);
  expect((await state(page)).phase).toBe("driving");

  const before = await state(page);
  const nudged = await page.evaluate(() => (window as ProbeWindow).__cityRun!.nudgeOffRoute());
  expect(nudged).toBe(true);

  // The reroute message is shown for 4 s of game time: watch for it.
  await expect(page.locator("#hud-message")).toHaveText(rerouteNotice(), { timeout: 5_000 });
  await expect
    .poll(async () => (await state(page)).rerouteCount, { timeout: 5_000 })
    .toBeGreaterThanOrEqual(1);

  const after = await state(page);
  expect(after.destinationId).toBe(first.destinationId);
  expect(after.elapsedMs).toBeGreaterThan(before.elapsedMs);
  await expect
    .poll(async () => (await state(page)).elapsedMs, { timeout: 5_000 })
    .toBeGreaterThan(after.elapsedMs);

  // The autopilot stays on until the car arrives.
  await expect.poll(async () => (await state(page)).phase, { timeout: 60_000 }).toBe("arrived");

  await expect(page.locator("#result")).toBeVisible();
  await expect(page.locator("#result-time")).toHaveText(/^Time: \d+:\d\d\.\d$/);
  await expect(page.locator("#result-distance")).toHaveText(/^Distance: \d+ m$/);
  await expect(page.locator("#result-score")).toHaveText(/^Score: -?\d+$/);
  // The card shows the title in parts: the place name is the headline.
  await expect(page.locator("#result-kicker")).toHaveText(resultKicker());
  await expect(page.locator("#result-title")).toHaveText(name);
  await expect(page.locator("#result-line")).toHaveText(resultLine());
  expect(resultTitle(name)).toBe(`${resultKicker()} ${name}. ${resultLine()}`);
  await expect(page.locator("#result-scale")).toHaveText("of 1000");
  const bar = await page.locator("#result-bar").boundingBox();
  const fill = await page.locator("#result-bar-fill").boundingBox();
  const shown = Number(((await page.locator("#result-score").textContent()) ?? "").replace(/\D+/g, ""));
  expect(Math.abs(fill!.width / bar!.width - shown / 1000)).toBeLessThanOrEqual(0.02);
  await expect(page.locator("#result-map")).toBeVisible();
  await expect(page.locator("#next-run")).toBeFocused();

  await page.keyboard.press("Enter");

  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");
  const next = await state(page);
  expect(next.elapsedMs).toBeLessThan(5_000);
  expect(next.destinationName).toBeTruthy();
  expect(next.destinationName).not.toBe(name);
  await expect(page.locator("#result")).toBeHidden();

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

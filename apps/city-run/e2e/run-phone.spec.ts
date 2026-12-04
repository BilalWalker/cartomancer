import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { hudDestination, rerouteNotice, resultKicker, resultLine, resultTitle } from "../src/voice";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe };

const WIDTH = 375;

function state(page: Page): Promise<ProbeState> {
  return page.evaluate(() => (window as ProbeWindow).__cityRun!.getState());
}

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fits).toBe(true);
}

test("a full run on a phone: reroute, arrive, result, touch next run", async ({ page }) => {
  // The run is real time at 60 frames per second, so a whole drive takes
  // many seconds. A longer per-test timeout is legitimate here.
  test.setTimeout(90_000);
  const problems = collectProblems(page);

  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  expect(page.viewportSize()).toEqual({ width: WIDTH, height: 667 });

  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");
  const first = await state(page);
  expect(first.destinationName).toBeTruthy();
  const name = first.destinationName as string;
  await expect(page.locator("#hud-destination")).toHaveText(hudDestination(name));
  await expectNoHorizontalScroll(page);

  await page.evaluate(() => (window as ProbeWindow).__cityRun!.setAutopilot(true));

  await expect
    .poll(async () => (await state(page)).distanceUnits, { timeout: 30_000 })
    .toBeGreaterThan(50);
  expect((await state(page)).phase).toBe("driving");
  await expectNoHorizontalScroll(page);

  const before = await state(page);
  const nudged = await page.evaluate(() => (window as ProbeWindow).__cityRun!.nudgeOffRoute());
  expect(nudged).toBe(true);

  await expect(page.locator("#hud-message")).toHaveText(rerouteNotice(), { timeout: 5_000 });
  await expect
    .poll(async () => (await state(page)).rerouteCount, { timeout: 5_000 })
    .toBeGreaterThanOrEqual(1);
  await expectNoHorizontalScroll(page);

  const after = await state(page);
  expect(after.destinationId).toBe(first.destinationId);
  expect(after.elapsedMs).toBeGreaterThan(before.elapsedMs);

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
  // The driving buttons are not shown under the card.
  await expect(page.locator("#touch-controls-slot")).toBeHidden();
  await expect(page.locator("#next-run")).toBeFocused();
  await expectNoHorizontalScroll(page);

  const nextRun = page.locator("#next-run");
  await nextRun.scrollIntoViewIfNeeded();
  for (const selector of ["#result", "#next-run"]) {
    const box = await page.locator(selector).boundingBox();
    expect(box, `${selector} has a box`).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(WIDTH);
  }
  const buttonBox = await nextRun.boundingBox();
  expect(buttonBox!.width).toBeGreaterThanOrEqual(44);
  expect(buttonBox!.height).toBeGreaterThanOrEqual(44);
  await expectNoHorizontalScroll(page);

  // A real touch tap, not a click or a key press.
  await nextRun.tap();

  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");
  const next = await state(page);
  expect(next.elapsedMs).toBeLessThan(5_000);
  expect(next.destinationName).toBeTruthy();
  expect(next.destinationName).not.toBe(name);
  await expect(page.locator("#result")).toBeHidden();
  await expectNoHorizontalScroll(page);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

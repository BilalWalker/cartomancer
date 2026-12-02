import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { expect, test } from "@playwright/test";

// Hero frame time (Requirements 15.1 to 15.3): after at least 60 warm-up frames, at least 300
// consecutive requestAnimationFrame gaps are measured at the project's width (1280 px desktop,
// 375 px phone). The median must be at most 17 ms. Headless Chromium draws in software, so the
// numbers depend on the machine; they are reported as measured and the limit is never raised.

const RESULT_FILE = "test-results/hero-frame-time.json";
const WARM_UP_FRAMES = 60;
const MEASURED_GAPS = 300;
const MEDIAN_LIMIT_MS = 17;

function summarise(gaps: number[]) {
  const sorted = [...gaps].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  const median =
    sorted.length % 2 === 1
      ? sorted[(sorted.length - 1) / 2]!
      : (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2;
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  return { count: sorted.length, medianMs: median, p95Ms: at(0.95), maxMs: sorted[sorted.length - 1]!, meanMs: mean };
}

test("hero frame time: median of 300 consecutive frames is at most 17 ms", async ({ page, browser }, testInfo) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/?test");
  await page.waitForFunction(() => document.getElementById("hero-canvas")?.getAttribute("data-framed") === "true", undefined, {
    timeout: 10_000,
  });
  expect(await page.evaluate(() => document.visibilityState)).toBe("visible");

  const timestamps = await page.evaluate(
    ({ warmUp, gaps }) =>
      new Promise<number[]>((resolve) => {
        const stamps: number[] = [];
        let frames = 0;
        const tick = (now: number) => {
          frames += 1;
          if (frames > warmUp) stamps.push(now);
          if (stamps.length < gaps + 1) requestAnimationFrame(tick);
          else resolve(stamps);
        };
        requestAnimationFrame(tick);
      }),
    { warmUp: WARM_UP_FRAMES, gaps: MEASURED_GAPS },
  );

  const gaps: number[] = [];
  for (let i = 1; i < timestamps.length; i += 1) gaps.push(timestamps[i]! - timestamps[i - 1]!);
  expect(gaps.length).toBeGreaterThanOrEqual(MEASURED_GAPS);

  const summary = summarise(gaps);
  for (const value of Object.values(summary)) expect(Number.isFinite(value)).toBe(true);

  const entry = {
    ...summary,
    warmUpFrames: WARM_UP_FRAMES,
    viewport: page.viewportSize(),
    deviceScaleFactor: testInfo.project.use.deviceScaleFactor ?? 1,
    browser: `${browser.browserType().name()} ${browser.version()}`,
    userAgent: await page.evaluate(() => navigator.userAgent),
  };

  let all: Record<string, unknown> = {};
  try {
    all = JSON.parse(readFileSync(RESULT_FILE, "utf8")) as Record<string, unknown>;
  } catch {
    all = {};
  }
  all[testInfo.project.name] = entry;
  mkdirSync(dirname(RESULT_FILE), { recursive: true });
  writeFileSync(RESULT_FILE, `${JSON.stringify(all, null, 2)}\n`);

  console.log(
    `hero-frame-time ${testInfo.project.name} (${page.viewportSize()!.width} px): frames=${summary.count} ` +
      `median=${summary.medianMs.toFixed(2)} ms p95=${summary.p95Ms.toFixed(2)} ms ` +
      `max=${summary.maxMs.toFixed(2)} ms mean=${summary.meanMs.toFixed(2)} ms`,
  );

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(summary.medianMs).toBeLessThanOrEqual(MEDIAN_LIMIT_MS);
});

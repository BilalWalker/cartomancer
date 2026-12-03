import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { expect, test } from "@playwright/test";

import { MAP_CHOICES, TOWN } from "../src/map-choice";
import type { TestProbe } from "../src/test-probe";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe };

const RESULT_FILE = "test-results/frame-time.json";
const MEASURE_MS = 10_000;

/** Pure summary of a list of gaps in ms (first gap already discarded). */
function summarise(gaps: number[]) {
  const sorted = [...gaps].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const median =
    sorted.length % 2 === 1
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  return {
    count: sorted.length,
    medianMs: median,
    p95Ms: at(0.95),
    maxMs: sorted[sorted.length - 1],
    meanMs: mean,
  };
}

// This is a measurement, not a gate: there is no speed threshold. Headless
// Chromium uses software rendering, so the numbers depend on the machine.
// One measurement for every map the chooser offers.
for (const map of MAP_CHOICES) {
const title = map.id === TOWN.id ? "frame time over ten seconds of autopilot driving" : `frame time over ten seconds of autopilot driving, ${map.name}`;
test(title, async ({ page, browser }, testInfo) => {
  test.setTimeout(60_000);
  const problems = collectProblems(page);

  await page.goto(`/?test&seed=1&map=${map.id}`);
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  await expect
    .poll(async () => page.evaluate(() => (window as ProbeWindow).__cityRun!.getState().phase), {
      timeout: 10_000,
    })
    .toBe("driving");
  await page.evaluate(() => (window as ProbeWindow).__cityRun!.setAutopilot(true));

  const visibility = await page.evaluate(() => document.visibilityState);
  expect(visibility).toBe("visible");

  const timestamps = await page.evaluate(
    (durationMs) =>
      new Promise<number[]>((resolve) => {
        const stamps: number[] = [];
        const start = performance.now();
        const tick = (now: number) => {
          stamps.push(now);
          if (performance.now() - start < durationMs) requestAnimationFrame(tick);
          else resolve(stamps);
        };
        requestAnimationFrame(tick);
      }),
    MEASURE_MS,
  );

  const gaps: number[] = [];
  for (let i = 1; i < timestamps.length; i += 1) gaps.push(timestamps[i] - timestamps[i - 1]);
  gaps.shift(); // discard the first gap

  expect(gaps.length).toBeGreaterThan(100);
  const summary = summarise(gaps);
  for (const value of Object.values(summary)) expect(Number.isFinite(value)).toBe(true);

  const viewport = page.viewportSize();
  const entry = {
    ...summary,
    viewport,
    deviceScaleFactor: testInfo.project.use.deviceScaleFactor ?? 1,
    browser: `${browser.browserType().name()} ${browser.version()}`,
    userAgent: await page.evaluate(() => navigator.userAgent),
    route: "none",
  };

  let all: Record<string, unknown> = {};
  try {
    all = JSON.parse(readFileSync(RESULT_FILE, "utf8")) as Record<string, unknown>;
  } catch {
    all = {};
  }
  const key = map.id === TOWN.id ? testInfo.project.name : `${testInfo.project.name} ${map.id}`;
  all[key] = entry;
  mkdirSync(dirname(RESULT_FILE), { recursive: true });
  writeFileSync(RESULT_FILE, `${JSON.stringify(all, null, 2)}\n`);

  console.log(
    `frame-time ${key}: count=${summary.count} median=${summary.medianMs.toFixed(2)} ms ` +
      `p95=${summary.p95Ms.toFixed(2)} ms max=${summary.maxMs.toFixed(2)} ms mean=${summary.meanMs.toFixed(2)} ms`,
  );

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
});
}

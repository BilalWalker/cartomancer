import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { expect, test } from "@playwright/test";

import { collectProblems } from "./helpers";

interface Probe {
  getSnapshot(): {
    destination: { id: string | null };
    routeLength: number | null;
    rerouteCount: number;
  };
  setPosition(x: number, y: number): void;
}

type ProbeWindow = Window & { __roomFinder?: Probe };

const RESULT_FILE = "test-results/frame-time.json";
const MEASURE_MS = 8_000;

function summarise(gaps: number[]) {
  const sorted = [...gaps].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  const median =
    sorted.length % 2 === 1
      ? sorted[(sorted.length - 1) / 2]!
      : (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2;
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  return {
    count: sorted.length,
    medianMs: median,
    p95Ms: at(0.95),
    maxMs: sorted[sorted.length - 1]!,
    meanMs: mean,
  };
}

// A measurement, not a gate: there is no speed threshold. Headless Chromium
// uses software rendering, so the numbers depend on the machine.
test("frame time with a route shown and the position moving", async ({ page, browser }, testInfo) => {
  test.setTimeout(60_000);
  const problems = collectProblems(page);

  // The entrance (400, 560) to the Pharmacy: north along a corridor, then east.
  await page.goto("/?test#from=entrance&to=pharmacy");
  await page.waitForFunction(() => (window as ProbeWindow).__roomFinder !== undefined);
  await expect
    .poll(async () => page.evaluate(() => (window as ProbeWindow).__roomFinder!.getSnapshot().destination.id))
    .toBe("pharmacy");
  expect(await page.evaluate(() => document.visibilityState)).toBe("visible");

  const run = await page.evaluate(
    (durationMs) =>
      new Promise<{ stamps: number[]; routeLength: number | null; rerouteCount: number }>((resolve) => {
        const probe = (window as ProbeWindow).__roomFinder!;
        const stamps: number[] = [];
        const start = performance.now();
        // The position walks the first stretch of the route (400, 560 to 500)
        // and back, at 40 world units a second, so the page redraws as it moves.
        const tick = (now: number) => {
          stamps.push(now);
          const seconds = (performance.now() - start) / 1000;
          const phase = (seconds * 40) % 120;
          const along = phase < 60 ? phase : 120 - phase;
          probe.setPosition(400, 560 - along);
          if (performance.now() - start < durationMs) requestAnimationFrame(tick);
          else {
            const snap = probe.getSnapshot();
            resolve({ stamps, routeLength: snap.routeLength, rerouteCount: snap.rerouteCount });
          }
        };
        requestAnimationFrame(tick);
      }),
    MEASURE_MS,
  );

  const gaps: number[] = [];
  for (let i = 1; i < run.stamps.length; i += 1) gaps.push(run.stamps[i]! - run.stamps[i - 1]!);
  gaps.shift(); // discard the first gap

  expect(gaps.length).toBeGreaterThan(100);
  expect(run.routeLength).not.toBeNull();
  const summary = summarise(gaps);
  for (const value of Object.values(summary)) expect(Number.isFinite(value)).toBe(true);

  const entry = {
    ...summary,
    viewport: page.viewportSize(),
    deviceScaleFactor: testInfo.project.use.deviceScaleFactor ?? 1,
    browser: `${browser.browserType().name()} ${browser.version()}`,
    userAgent: await page.evaluate(() => navigator.userAgent),
    route: "entrance to pharmacy, position moving",
    rerouteCountAtEnd: run.rerouteCount,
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
    `frame-time ${testInfo.project.name}: count=${summary.count} median=${summary.medianMs.toFixed(2)} ms ` +
      `p95=${summary.p95Ms.toFixed(2)} ms max=${summary.maxMs.toFixed(2)} ms mean=${summary.meanMs.toFixed(2)} ms ` +
      `reroutes=${run.rerouteCount}`,
  );

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
});

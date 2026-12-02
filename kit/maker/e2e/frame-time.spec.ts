import { cpus, platform, release, totalmem } from "node:os";
import type { Page } from "@playwright/test";

import { generateDocument } from "../src/model/generate";
import { documentToText } from "../src/model/serialize";
import { counts, expect, openFile, openMaker, test, tryData } from "./helpers";

// Report only: the numbers are printed and attached, and nothing here has a
// limit. The test still fails on a console error, a page error or a failed
// request (the `guard` fixture in helpers.ts), and when the map does not load.

const ROADS = 5000;
const SPAN_MS = 2000;

interface FrameStats {
  frames: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
}

/**
 * For about two seconds, on every animation frame: sends one wheel event to
 * the canvas (the zoom goes in and out around its centre) and notes the time
 * since the last frame.
 */
function measureFrames(page: Page, canvasId: string): Promise<FrameStats> {
  return page.evaluate(
    ({ id, span }) =>
      new Promise<FrameStats>((done) => {
        const canvas = document.getElementById(id)!;
        const box = canvas.getBoundingClientRect();
        const clientX = box.left + box.width / 2;
        const clientY = box.top + box.height / 2;
        const deltas: number[] = [];
        let last = 0;
        let started = 0;
        let n = 0;
        const frame = (now: number): void => {
          if (started === 0) started = now;
          if (last !== 0) deltas.push(now - last);
          last = now;
          // Eight frames in, eight frames out, so the view stays near its start.
          const out = Math.floor(n / 8) % 2 === 0;
          n += 1;
          canvas.dispatchEvent(
            new WheelEvent("wheel", { deltaY: out ? 30 : -30, clientX, clientY, bubbles: true, cancelable: true }),
          );
          if (now - started < span) {
            requestAnimationFrame(frame);
            return;
          }
          const sorted = [...deltas].sort((a, b) => a - b);
          const at = (q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
          done({ frames: sorted.length, medianMs: at(0.5), p95Ms: at(0.95), maxMs: sorted[sorted.length - 1]! });
        };
        requestAnimationFrame(frame);
      }),
    { id: canvasId, span: SPAN_MS },
  );
}

function line(label: string, s: FrameStats): string {
  return `${label}: ${s.frames} frames in about 2 s, median ${s.medianMs.toFixed(1)} ms, p95 ${s.p95Ms.toFixed(1)} ms, max ${s.maxMs.toFixed(1)} ms`;
}

test("frame time of the editor and of Try it on a map of 5,000 roads (report only)", async ({ page }) => {
  test.setTimeout(120_000);
  const doc = generateDocument(ROADS, 1);
  expect(doc.roads).toHaveLength(ROADS);

  await openMaker(page);
  await openFile(page, {
    name: "five-thousand.map.json",
    mimeType: "application/json",
    buffer: Buffer.from(documentToText(doc)),
  });
  await expect(page.locator("#status-line")).toContainText("five-thousand.map.json", { timeout: 30_000 });
  expect(await counts(page)).toMatchObject({ roads: ROADS });

  // Try it shows the same map with a route between two places.
  await expect.poll(async () => (await tryData(page)).viewShown, { timeout: 30_000 }).toBe(true);
  await expect(page.locator("#try-destination option")).toHaveCount(doc.places.length + 1, { timeout: 30_000 });
  await page.selectOption("#try-start", { label: doc.places[0]!.name });
  await page.selectOption("#try-destination", { label: doc.places[doc.places.length - 1]!.name });
  await expect.poll(async () => (await tryData(page)).routeLength, { timeout: 30_000 }).not.toBeNull();
  await expect(page.locator("#try-it")).toBeVisible();

  const editor = await measureFrames(page, "editor-canvas");
  const tryFlat = await measureFrames(page, "try-canvas");
  await page.click("#try-tilted");
  await expect(page.locator("#try-tilted")).toHaveAttribute("aria-pressed", "true");
  const tryTilted = await measureFrames(page, "try-canvas");

  const machine = `${cpus()[0]?.model ?? "unknown CPU"} x${cpus().length}, ${Math.round(totalmem() / 2 ** 30)} GiB, ${platform()} ${release()}`;
  const report = [
    `Map: ${doc.roads.length} roads, ${doc.nodes.length} nodes, ${doc.places.length} places; viewport 1280 by 800, headless Chromium`,
    `Machine: ${machine}`,
    line("Editor view (zoom in and out each frame)", editor),
    line("Try it, flat (zoom in and out each frame)", tryFlat),
    line("Try it, tilted (zoom in and out each frame)", tryTilted),
  ].join("\n");
  console.log(`\n${report}\n`);
  await test.info().attach("frame-times", { body: report, contentType: "text/plain" });

  // Only that the measuring ran; no speed is judged.
  expect(editor.frames).toBeGreaterThan(0);
  expect(tryFlat.frames).toBeGreaterThan(0);
  expect(tryTilted.frames).toBeGreaterThan(0);
});

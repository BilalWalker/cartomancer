import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { CDPSession, Page } from "@playwright/test";

import { contrastRatio } from "../../kit/engine/src/views/style";
import { palette } from "../src/core/palette";
import type { HeroProbeState, HeroTestProbe } from "../src/dom/test-probe";

// Hero framing in a real Chromium, at the two project sizes (1280 x 800, 375 x 667).
// The page is opened with `?test`, which installs `window.__test` (src/dom/test-probe.ts).
// Nothing here is loosened to pass: a failing number is a finding about the product.

type ProbeWindow = Window & { __test?: HeroTestProbe };

const SHOT_DIR = join(process.cwd(), "docs", "framing");
/** The kit's playerMarker colour in City Run's map file (#d1360f), used to find the drawn vehicle. */
const VEHICLE_RGB = [0xd1, 0x36, 0x0f] as const;
const VEHICLE_RGB_TOLERANCE = 14;

const state = (page: Page): Promise<HeroProbeState> => page.evaluate(() => (window as ProbeWindow).__test!.getState());

async function openHero(page: Page): Promise<void> {
  await page.goto("/?test");
  await page.waitForFunction(() => {
    const s = (window as ProbeWindow).__test?.getState();
    return s !== undefined && s.vehicleRow !== undefined && s.blocksAcross !== undefined;
  });
  // The first frames zoom and frame; wait until the zoom stops changing.
  let previous = -1;
  await expect
    .poll(
      async () => {
        const s = await state(page);
        const same = s.zoom === previous;
        previous = s.zoom ?? -1;
        return same;
      },
      { timeout: 10_000, intervals: [250] },
    )
    .toBe(true);
}

function sizeName(page: Page): string {
  const v = page.viewportSize()!;
  return `${v.width}x${v.height}`;
}

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(SHOT_DIR, `${name}-${sizeName(page)}.png`) });
}

/** A real drag: touch events on the phone project, mouse on the desktop project. */
class Dragger {
  private cdp: CDPSession | undefined;
  constructor(private readonly page: Page, private readonly touch: boolean) {}

  async drag(from: { x: number; y: number }, to: { x: number; y: number }, steps = 8): Promise<void> {
    const { page } = this;
    if (!this.touch) {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps });
      await page.mouse.up();
      return;
    }
    this.cdp ??= await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", p?: { x: number; y: number }): Promise<unknown> =>
      this.cdp!.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
    await send("touchStart", from);
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      await send("touchMove", { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
    }
    await send("touchEnd");
  }
}

test("canvas covers the first screen and nothing of the Hero is below the fold", async ({ page }) => {
  await openHero(page);
  const m = await page.evaluate(() => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    const hero: Record<string, ReturnType<typeof rect>> = {
      canvas: rect(document.getElementById("hero-canvas")!),
      headline: rect(document.querySelector("h1")!),
      sentence: rect(document.querySelector(".lead")!),
      guidance: rect(document.getElementById("guidance-line")!),
    };
    document.querySelectorAll(".hero .button").forEach((b, i) => (hero[`button${i}`] = rect(b)));
    return {
      hero,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });
  const c = m.hero.canvas!;
  expect(c.top).toBeLessThanOrEqual(0);
  expect(c.left).toBeLessThanOrEqual(0);
  expect(c.right).toBeGreaterThanOrEqual(m.innerWidth);
  expect(c.bottom).toBeGreaterThanOrEqual(m.innerHeight);
  expect(Object.keys(m.hero).filter((k) => k.startsWith("button")).length).toBe(3);
  for (const [name, r] of Object.entries(m.hero)) {
    if (name === "canvas") continue;
    expect(r.top, `${name} top`).toBeGreaterThanOrEqual(0);
    expect(r.bottom, `${name} bottom is on the first screen`).toBeLessThanOrEqual(m.innerHeight);
  }
  // No sideways scroll, also after trying to scroll sideways.
  expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
  await page.evaluate(() => window.scrollBy(200, 0));
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
  await shot(page, "first-screen");
});

test("vehicle row, blocks across, and the drawn vehicle where the probe says", async ({ page }, info) => {
  await openHero(page);
  const rows: number[] = [];
  const blocks: number[] = [];
  for (let i = 0; i < 12; i += 1) {
    const s = await state(page);
    rows.push(s.vehicleRow!);
    blocks.push(s.blocksAcross!);
    await page.waitForTimeout(250);
  }
  const rowMin = Math.min(...rows);
  const rowMax = Math.max(...rows);
  const blocksMin = Math.min(...blocks);
  const blocksMax = Math.max(...blocks);
  const wide = page.viewportSize()!.width >= 1000;

  // Cross-check: the drawn vehicle (marker colour) found in the canvas pixels near the probe's position.
  const found = await page.evaluate(
    ({ rgb, tol }) => {
      const s = (window as ProbeWindow).__test!.getState();
      const canvas = document.getElementById("hero-canvas") as HTMLCanvasElement;
      const k = canvas.width / canvas.clientWidth;
      const ctx = canvas.getContext("2d")!;
      const cx = s.vehicleColumn! * canvas.width;
      const cy = s.vehicleRow! * canvas.height;
      const half = Math.round(0.1 * canvas.height);
      const x0 = Math.max(0, Math.round(cx - half));
      const y0 = Math.max(0, Math.round(cy - half));
      const w = Math.min(canvas.width - x0, 2 * half);
      const h = Math.min(canvas.height - y0, 2 * half);
      const d = ctx.getImageData(x0, y0, w, h).data;
      let n = 0;
      let sx = 0;
      let sy = 0;
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const i = (y * w + x) * 4;
          if (
            Math.abs(d[i]! - rgb[0]) <= tol &&
            Math.abs(d[i + 1]! - rgb[1]) <= tol &&
            Math.abs(d[i + 2]! - rgb[2]) <= tol
          ) {
            n += 1;
            sx += x0 + x;
            sy += y0 + y;
          }
        }
      }
      return {
        pixels: n,
        drawnRow: n > 0 ? sy / n / canvas.height : undefined,
        drawnColumn: n > 0 ? sx / n / canvas.width : undefined,
        probeRow: s.vehicleRow!,
        probeColumn: s.vehicleColumn!,
        scale: k,
      };
    },
    { rgb: VEHICLE_RGB, tol: VEHICLE_RGB_TOLERANCE },
  );

  mkdirSync(SHOT_DIR, { recursive: true });
  writeFileSync(
    join(SHOT_DIR, `measured-${sizeName(page)}.json`),
    JSON.stringify({ project: info.project.name, rowMin, rowMax, blocksMin, blocksMax, found }, null, 2),
  );
  await shot(page, "vehicle-row");

  expect(rowMin, `vehicle row ${rowMin}..${rowMax}`).toBeGreaterThanOrEqual(0.55);
  expect(rowMax, `vehicle row ${rowMin}..${rowMax}`).toBeLessThanOrEqual(0.65);
  if (wide) {
    expect(blocksMin, `blocks across ${blocksMin}..${blocksMax}`).toBeGreaterThanOrEqual(3.5);
    expect(blocksMax, `blocks across ${blocksMin}..${blocksMax}`).toBeLessThanOrEqual(4.5);
  } else {
    expect(blocksMin, `blocks across ${blocksMin}..${blocksMax}`).toBeGreaterThanOrEqual(2);
  }
  expect(found.pixels, "vehicle-coloured pixels near the probe position").toBeGreaterThan(20);
  // The raised body is drawn a little above its ground point: allow 4 percent of the canvas.
  expect(Math.abs(found.drawnRow! - found.probeRow), JSON.stringify(found)).toBeLessThanOrEqual(0.04);
  expect(Math.abs(found.drawnColumn! - found.probeColumn), JSON.stringify(found)).toBeLessThanOrEqual(0.04);
});

test("a real drag to each of the four edges never shows ground outside the map", async ({ page }, info) => {
  await openHero(page);
  const touch = info.project.name === "phone";
  const dragger = new Dragger(page, touch);
  const v = page.viewportSize()!;
  // Drag inside the part of the canvas that is above the band.
  const cx = v.width / 2;
  const cy = Math.round(v.height * 0.22);
  const reach = Math.round(Math.min(v.width, v.height) * 0.3);
  const directions = [
    { name: "left", dx: reach, dy: 0, edge: (s: HeroProbeState) => Math.min(...s.quad!.map((p) => p.x)) - s.bounds!.minX },
    { name: "right", dx: -reach, dy: 0, edge: (s: HeroProbeState) => s.bounds!.maxX - Math.max(...s.quad!.map((p) => p.x)) },
    { name: "top", dx: 0, dy: Math.round(reach * 0.5), edge: (s: HeroProbeState) => Math.min(...s.quad!.map((p) => p.y)) - s.bounds!.minY },
    { name: "bottom", dx: 0, dy: -Math.round(reach * 0.5), edge: (s: HeroProbeState) => s.bounds!.maxY - Math.max(...s.quad!.map((p) => p.y)) },
  ] as const;
  const report: Record<string, { drags: number; gap: number }> = {};
  for (const dir of directions) {
    let gap = Infinity;
    let drags = 0;
    for (; drags < 60; drags += 1) {
      await dragger.drag({ x: cx - dir.dx / 2, y: cy - dir.dy / 2 }, { x: cx + dir.dx / 2, y: cy + dir.dy / 2 });
      const s = await state(page);
      expect(s.quadInsideBounds, `after drag ${drags + 1} towards the ${dir.name} edge: ${JSON.stringify(s.quad)} in ${JSON.stringify(s.bounds)}`).toBe(true);
      gap = dir.edge(s);
      if (gap < 1) break;
    }
    report[dir.name] = { drags: drags + 1, gap };
    // The edge was really reached, so the check is not empty.
    expect(gap, `${dir.name} edge reached (gap in world units)`).toBeLessThan(1);
    await shot(page, `edge-${dir.name}`);
  }
  mkdirSync(SHOT_DIR, { recursive: true });
  writeFileSync(join(SHOT_DIR, `edges-${sizeName(page)}.json`), JSON.stringify(report, null, 2));
});

test("the vehicle stays on the canvas, and the ground inside the map, while it drives", async ({ page }) => {
  test.setTimeout(120_000);
  await openHero(page);
  let offCanvas = 0;
  let outside = 0;
  let samples = 0;
  let rowMin = 1;
  let rowMax = 0;
  let colMin = 1;
  let colMax = 0;
  let jumpMax = 0;
  let previous: HeroProbeState | undefined;
  let nearEdge = Infinity;
  for (let i = 0; i < 100; i += 1) {
    const s = await state(page);
    samples += 1;
    if (s.vehicleOnCanvas !== true) offCanvas += 1;
    if (s.quadInsideBounds !== true) outside += 1;
    rowMin = Math.min(rowMin, s.vehicleRow ?? 1);
    rowMax = Math.max(rowMax, s.vehicleRow ?? 0);
    colMin = Math.min(colMin, s.vehicleColumn ?? 1);
    colMax = Math.max(colMax, s.vehicleColumn ?? 0);
    if (previous?.vehicleRow !== undefined && s.vehicleRow !== undefined) {
      jumpMax = Math.max(jumpMax, Math.abs(s.vehicleRow - previous.vehicleRow));
    }
    if (s.vehicle && s.bounds) {
      nearEdge = Math.min(
        nearEdge,
        s.vehicle.x - s.bounds.minX,
        s.bounds.maxX - s.vehicle.x,
        s.vehicle.y - s.bounds.minY,
        s.bounds.maxY - s.vehicle.y,
      );
    }
    previous = s;
    await page.waitForTimeout(250);
  }
  mkdirSync(SHOT_DIR, { recursive: true });
  writeFileSync(
    join(SHOT_DIR, `drive-${sizeName(page)}.json`),
    JSON.stringify({ samples, offCanvas, outside, rowMin, rowMax, colMin, colMax, jumpMax, nearestToMapEdge: nearEdge }, null, 2),
  );
  expect(offCanvas, "samples with the vehicle off the canvas").toBe(0);
  expect(outside, "samples with ground outside the map").toBe(0);
  expect(rowMin, `vehicle row ${rowMin}..${rowMax} while driving`).toBeGreaterThanOrEqual(0.55);
  expect(rowMax, `vehicle row ${rowMin}..${rowMax} while driving`).toBeLessThanOrEqual(0.65);
});

test("headline, sentence and guidance line keep 4.5 to 1 over the band, from rendered pixels", async ({ page }) => {
  await openHero(page);
  await page.waitForTimeout(500);
  const textHex = palette.band.text;
  const targets = ["h1", ".lead", "#guidance-line"];
  for (const selector of targets) {
    // Hide the text of the element, so the screenshot shows only what lies behind it.
    const box = await page.evaluate((sel) => {
      const el = document.querySelector(sel) as HTMLElement;
      el.dataset.keep = el.style.color;
      el.style.color = "transparent";
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    }, selector);
    const png = (await page.screenshot()).toString("base64");
    await page.evaluate((sel) => {
      const el = document.querySelector(sel) as HTMLElement;
      el.style.color = el.dataset.keep ?? "";
    }, selector);
    const colours = await page.evaluate(
      async ({ png, box }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const k = img.width / window.innerWidth;
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        const x0 = Math.max(0, Math.floor(box.x * k));
        const y0 = Math.max(0, Math.floor(box.y * k));
        const w = Math.max(1, Math.min(img.width - x0, Math.ceil(box.w * k)));
        const h = Math.max(1, Math.min(img.height - y0, Math.ceil(box.h * k)));
        const d = ctx.getImageData(x0, y0, w, h).data;
        const seen = new Set<string>();
        for (let i = 0; i < d.length; i += 4) {
          seen.add(
            "#" + [d[i]!, d[i + 1]!, d[i + 2]!].map((v) => v.toString(16).padStart(2, "0")).join(""),
          );
        }
        return Array.from(seen);
      },
      { png, box },
    );
    expect(colours.length).toBeGreaterThan(0);
    let worst = Infinity;
    for (const colour of colours) worst = Math.min(worst, contrastRatio(textHex, colour));
    test.info().annotations.push({ type: "contrast", description: `${selector}: worst ${worst.toFixed(2)} over ${colours.length} colours` });
    expect(worst, `${selector} worst contrast over rendered pixels`).toBeGreaterThanOrEqual(4.5);
  }
});

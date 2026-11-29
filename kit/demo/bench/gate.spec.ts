// Gate (Requirement 20, 16.6). Run with `npm run gate`; it is not part of
// `npm test`. On the Large_Generated_Map, driven by real mouse (or touch) and
// keyboard input, it checks three steps and reports, without any threshold, how
// many frames of each View had an interval above 50 ms:
//   1. click a place on the Full_Map: the route line is drawn on the three Views;
//   2. move the player along the route: the travelled part is gone, no new route;
//   3. leave the route (beyond the margin, longer than the delay): a new route is
//      drawn from the player to the same destination.
// The same steps run again at a viewport 375 CSS pixels wide with touch input;
// there the Gate also checks that nothing scrolls sideways and that each canvas
// is 300 to 375 CSS pixels wide.
//
// The demo page has no touch control that moves the player, so at 375 px the
// player is still moved with the keyboard; the touch input is the tap on the map.
// The route state is read through the "?bench" probe of the demo page.

import { test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { ProbeState } from "../src/bench-probe.js";
import { installGateCollector } from "./gate-collector.js";
import type { GateApi, GateMatrix, GateViewSample } from "./gate-collector.js";
import {
  StepFailure,
  arrowKeysToward,
  chooseDestination,
  countSlowIntervals,
  distanceToPolyline,
  perpendicularKey,
  pointAlong,
  worldToCss,
} from "./gate-stats.js";
import type { ArrowKey } from "./gate-stats.js";

const MAP_LOAD_LIMIT_MS = 30_000;
const EXPECTED_ROAD_TEXT = "The map has 5000 roads.";
const SPEED = 100;
const TRAVEL_UNITS = 150;
const TRAVEL_SHARE = 0.8;
const LOOKAHEAD = 12;
const REROUTE_MARGIN = 15;
const REROUTE_DELAY_MS = 1000;
const LEAVE_DISTANCE = 45;
const MIN_ROUTE_PIXELS = 50;
/** The default route line colour (style.ts), exact pixels of it count as route line. */
const ROUTE_RGB = [0x0b, 0x4f, 0xb3] as const;

const VIEWS = [
  { name: "Minimap", id: "minimap-canvas" },
  { name: "Full_Map", id: "fullmap-canvas" },
  { name: "Tilted_View", id: "tilted-canvas" },
] as const;
const FULL = "fullmap-canvas";

interface Run {
  lines: string[];
}

/** Calls a method of the page-side collector (`window.__gate`). */
async function gate<T>(page: Page, name: keyof GateApi, ...args: unknown[]): Promise<T> {
  return (await page.evaluate(
    ([method, params]) => {
      const api = (window as unknown as { __gate: Record<string, (...a: unknown[]) => unknown> }).__gate;
      return api[method as string]!(...(params as unknown[]));
    },
    [name, args] as const,
  )) as T;
}

async function readProbe(page: Page): Promise<ProbeState> {
  return page.evaluate(() =>
    (window as unknown as { __benchHandles: { probe: { read(): unknown } } }).__benchHandles.probe.read(),
  ) as Promise<ProbeState>;
}

async function readPlaces(page: Page): Promise<Array<{ id: string; name: string; x: number; y: number }>> {
  return page.evaluate(() =>
    (window as unknown as { __benchHandles: { probe: { places(): unknown } } }).__benchHandles.probe.places(),
  ) as Promise<Array<{ id: string; name: string; x: number; y: number }>>;
}

async function waitForProbe(
  page: Page,
  accept: (state: ProbeState) => boolean,
  timeoutMs: number,
): Promise<ProbeState | undefined> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const state = await readProbe(page);
    if (accept(state)) return state;
    if (Date.now() >= end) return undefined;
    await page.waitForTimeout(20);
  }
}

async function routePixels(page: Page): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const view of VIEWS) counts[view.id] = await gate<number>(page, "routePixels", view.id, ...ROUTE_RGB);
  return counts;
}

function pixelText(counts: Record<string, number>): string {
  return VIEWS.map((v) => `${v.name} ${counts[v.id]}`).join(", ");
}

function requireRouteOnAllViews(step: string, counts: Record<string, number>): void {
  const missing = VIEWS.filter((v) => (counts[v.id] ?? 0) < MIN_ROUTE_PIXELS).map((v) => v.name);
  if (missing.length > 0) {
    throw new StepFailure(
      step,
      `the route line is not drawn on ${missing.join(", ")} (route line pixels: ${pixelText(counts)}; at least ${MIN_ROUTE_PIXELS} needed).`,
    );
  }
}

/** Puts the arrow keys held down in line with `want`, using the real keyboard. */
async function holdKeys(page: Page, held: Set<ArrowKey>, want: readonly ArrowKey[]): Promise<void> {
  for (const key of [...held]) {
    if (!want.includes(key)) {
      await page.keyboard.up(key);
      held.delete(key);
    }
  }
  for (const key of want) {
    if (!held.has(key)) {
      await page.keyboard.down(key);
      held.add(key);
    }
  }
}

async function checkLayout(page: Page, run: Run, when: string): Promise<void> {
  const step = `Layout at 375 px (${when})`;
  const layout = await gate<{ innerWidth: number; documentWidth: number; bodyWidth: number; canvasWidths: Record<string, number> }>(
    page,
    "layout",
    VIEWS.map((v) => v.id),
  );
  if (layout.innerWidth !== 375) throw new StepFailure(step, `the viewport is ${layout.innerWidth} px wide, not 375.`);
  if (layout.documentWidth > layout.innerWidth || layout.bodyWidth > layout.innerWidth) {
    throw new StepFailure(
      step,
      `the page scrolls sideways: the page is ${layout.documentWidth} px wide (body ${layout.bodyWidth} px) in a viewport of ${layout.innerWidth} px.`,
    );
  }
  const bad = VIEWS.filter((v) => {
    const width = layout.canvasWidths[v.id] ?? 0;
    return width < 300 || width > 375;
  }).map((v) => `${v.name} is ${layout.canvasWidths[v.id]} px wide`);
  if (bad.length > 0) throw new StepFailure(step, `a canvas is outside 300 to 375 px: ${bad.join(", ")}.`);
  run.lines.push(
    `PASS ${step}: no sideways scrolling (page ${layout.documentWidth} px in ${layout.innerWidth} px); canvas widths ${VIEWS.map((v) => `${v.name} ${layout.canvasWidths[v.id]}`).join(", ")} px.`,
  );
}

async function runSteps(page: Page, run: Run, touch: boolean): Promise<void> {
  const input = touch ? "touch" : "mouse";
  await page.addInitScript(installGateCollector);

  // Load the Large_Generated_Map.
  await page.goto("/?bench");
  await page.waitForFunction(
    () =>
      (window as unknown as { __benchHandles?: unknown; __gate?: unknown }).__benchHandles !== undefined &&
      (window as unknown as { __gate?: unknown }).__gate !== undefined,
  );
  const loadStart = Date.now();
  await page.selectOption("#map-choice", "large");
  try {
    await page.waitForFunction(
      (text) => document.getElementById("status-roads")?.textContent === text,
      EXPECTED_ROAD_TEXT,
      { timeout: MAP_LOAD_LIMIT_MS },
    );
  } catch {
    const waited = ((Date.now() - loadStart) / 1000).toFixed(1);
    const shown = (await page.locator("#status-roads").textContent()) ?? "";
    const errors = (await page.locator("#status-errors").textContent()) ?? "";
    throw new StepFailure(
      "Load the Large_Generated_Map",
      `the map did not load within ${MAP_LOAD_LIMIT_MS / 1000} seconds (waited ${waited} s). The road status says "${shown}"${errors === "" ? "" : ` and the error line says "${errors}"`}.`,
    );
  }
  const errors = (await page.locator("#status-errors").textContent()) ?? "";
  if (errors !== "") throw new StepFailure("Load the Large_Generated_Map", `the page shows an error: ${errors}`);
  run.lines.push(`PASS Load the Large_Generated_Map: "${EXPECTED_ROAD_TEXT}" shown after ${((Date.now() - loadStart) / 1000).toFixed(1)} s.`);

  if (touch) await checkLayout(page, run, "after load");

  // Speed 100 world units per second, typed into the speed field.
  await page.locator("#speed-input").fill(String(SPEED));
  await page.keyboard.press("Tab");
  await page.locator("#demo-notice").click();
  await gate<void>(page, "waitFrames", 30);
  const speedMessage = (await page.locator("#status-message").textContent()) ?? "";
  if (speedMessage !== "") throw new StepFailure("Set the speed", `the page says: ${speedMessage}`);

  const fullMap = page.locator(`#${FULL}`);
  await gate<void>(page, "start");

  // ---- Step 1: click a place on the Full_Map ----
  const step1 = `Step 1 (${input}: click a place on the Full_Map)`;
  const before = await readProbe(page);
  if (before.position === null) throw new StepFailure(step1, "the player has no position yet.");
  const pixelsBefore = await routePixels(page);
  const matrix = await gate<GateMatrix | null>(page, "matrix", FULL);
  if (matrix === null) throw new StepFailure(step1, "the Full_Map has drawn nothing, so the place markers cannot be found.");
  const ratio = await gate<number>(page, "pixelRatio", FULL);
  await fullMap.scrollIntoViewIfNeeded();
  const box = await fullMap.boundingBox();
  if (box === null) throw new StepFailure(step1, "the Full_Map canvas has no size on the page.");
  const places = await readPlaces(page);
  const chosen = chooseDestination(
    places.map((p) => ({ ...p, screen: worldToCss(matrix, ratio, p) })),
    before.position,
    { width: box.width, height: box.height, edgePx: 20, minGapPx: 45, minWorldDistance: 800 },
  );
  if (chosen === undefined) {
    throw new StepFailure(step1, "no place marker on the Full_Map is inside the canvas, away from the others, and at least 800 world units from the player.");
  }
  const place = places.find((p) => p.id === chosen.id)!;
  const clickX = box.x + chosen.screen.x;
  const clickY = box.y + chosen.screen.y;
  if (touch) await page.touchscreen.tap(clickX, clickY);
  else await page.mouse.click(clickX, clickY);
  const afterClick = await waitForProbe(page, (s) => s.routeChanges > before.routeChanges, 5000);
  if (afterClick === undefined) {
    throw new StepFailure(step1, `the click at ${Math.round(chosen.screen.x)}, ${Math.round(chosen.screen.y)} on the marker of "${place.name}" set no destination within 5 seconds.`);
  }
  if (afterClick.noWayMessage !== null) {
    throw new StepFailure(step1, `the click returned a No_Way_Result: "${afterClick.noWayMessage}"`);
  }
  const destination = afterClick.destination;
  if (destination === null || !("placeId" in destination) || destination.placeId !== chosen.id) {
    throw new StepFailure(step1, `the click set the destination ${JSON.stringify(destination)}, not the place "${chosen.id}" (${place.name}).`);
  }
  await gate<void>(page, "waitFrames", 10);
  const pixelsAfter = await routePixels(page);
  requireRouteOnAllViews(step1, pixelsAfter);
  run.lines.push(
    `PASS ${step1}: clicked "${place.name}" (${Math.round(chosen.screen.x)}, ${Math.round(chosen.screen.y)} px on the canvas); route length ${afterClick.routeLength?.toFixed(0)} world units; route line pixels before the click: ${pixelText(pixelsBefore)}; after: ${pixelText(pixelsAfter)}.`,
  );

  // Take focus off the map canvas so the arrow keys move the player.
  if (touch) await page.locator("#demo-notice").tap();
  else await page.locator("#demo-notice").click();

  // ---- Step 2: move along the route ----
  const step2 = "Step 2 (keyboard: move the player along the route)";
  const held = new Set<ArrowKey>();
  const s0 = await readProbe(page);
  if (s0.position === null || s0.distanceLeft === null) throw new StepFailure(step2, "there is no position or no distance left before the move.");
  const fullPixelsBefore = await gate<number>(page, "routePixels", FULL, ...ROUTE_RGB);
  let previous = s0;
  let travelled = 0;
  let maxIncrease = 0;
  const moveStart = Date.now();
  let s1 = s0;
  while (Date.now() - moveStart < 60_000) {
    const s = await readProbe(page);
    s1 = s;
    if (s.position === null) break;
    travelled += Math.hypot(s.position.x - previous.position!.x, s.position.y - previous.position!.y);
    if (s.distanceLeft !== null && previous.distanceLeft !== null) {
      maxIncrease = Math.max(maxIncrease, s.distanceLeft - previous.distanceLeft);
    }
    previous = s;
    if (s.routeChanges !== s0.routeChanges || s.arrived || travelled >= TRAVEL_UNITS) break;
    const aim = pointAlong(s.remainingPoints, LOOKAHEAD);
    await holdKeys(page, held, aim === undefined ? [] : arrowKeysToward(aim.x - s.position.x, aim.y - s.position.y));
  }
  await holdKeys(page, held, []);
  const moveSeconds = (Date.now() - moveStart) / 1000;
  await gate<void>(page, "waitFrames", 5);
  s1 = await readProbe(page);
  if (s1.routeChanges !== s0.routeChanges) {
    throw new StepFailure(step2, `a new route was requested while the player moved along the route (${s1.routeChanges - s0.routeChanges} new route(s)).`);
  }
  if (travelled < TRAVEL_UNITS * 0.99) {
    throw new StepFailure(step2, `the player moved only ${travelled.toFixed(1)} world units in ${moveSeconds.toFixed(1)} s (wanted ${TRAVEL_UNITS}).`);
  }
  if (s1.distanceLeft === null) throw new StepFailure(step2, "the guidance has no distance left after the move.");
  const removed = s0.distanceLeft - s1.distanceLeft;
  if (!(removed >= TRAVEL_SHARE * travelled)) {
    throw new StepFailure(
      step2,
      `the travelled part did not disappear from the route: the player moved ${travelled.toFixed(1)} world units, the distance left fell by ${removed.toFixed(1)} (at least ${(TRAVEL_SHARE * travelled).toFixed(1)} expected).`,
    );
  }
  if (maxIncrease > 1e-6) throw new StepFailure(step2, `the distance left went up by ${maxIncrease} while the player followed the route.`);
  const startOfRemaining = s1.remainingPoints[0];
  if (startOfRemaining === undefined || s1.position === null || Math.hypot(startOfRemaining.x - s1.position.x, startOfRemaining.y - s1.position.y) > REROUTE_MARGIN) {
    throw new StepFailure(step2, "the remaining route does not start at the player.");
  }
  const pixelsMoved = await routePixels(page);
  requireRouteOnAllViews(step2, pixelsMoved);
  if (!(pixelsMoved[FULL]! < fullPixelsBefore)) {
    throw new StepFailure(step2, `the route line on the Full_Map did not get shorter: ${fullPixelsBefore} route line pixels before the move, ${pixelsMoved[FULL]} after.`);
  }
  run.lines.push(
    `PASS ${step2}: moved ${travelled.toFixed(1)} world units in ${moveSeconds.toFixed(1)} s (${(travelled / moveSeconds).toFixed(0)} units/s); distance left ${s0.distanceLeft.toFixed(1)} -> ${s1.distanceLeft.toFixed(1)} and never went up; no new route requested (route changes ${s1.routeChanges}); Full_Map route line pixels ${fullPixelsBefore} -> ${pixelsMoved[FULL]}; after the move: ${pixelText(pixelsMoved)}.`,
  );

  // ---- Step 3: leave the route ----
  const step3 = "Step 3 (keyboard: leave the route)";
  const route = s1.remainingPoints;
  let direction: { dx: number; dy: number } | undefined;
  for (let i = 1; i < route.length && direction === undefined; i++) {
    const dx = route[i]!.x - route[i - 1]!.x;
    const dy = route[i]!.y - route[i - 1]!.y;
    if (Math.hypot(dx, dy) > 1e-6) direction = { dx, dy };
  }
  if (direction === undefined || s1.position === null) throw new StepFailure(step3, "the remaining route has no direction to leave from.");
  const key = perpendicularKey(direction.dx, direction.dy);
  const leaveStart = Date.now();
  let away = 0;
  let s2: ProbeState = s1;
  while (Date.now() - leaveStart < 15_000) {
    await holdKeys(page, held, [key]);
    s2 = await readProbe(page);
    if (s2.position === null) break;
    away = distanceToPolyline(s2.position, route);
    if (away >= LEAVE_DISTANCE || s2.routeChanges !== s1.routeChanges) break;
  }
  await holdKeys(page, held, []);
  const releasedAt = Date.now();
  if (!(away >= LEAVE_DISTANCE)) {
    throw new StepFailure(step3, `the player got only ${away.toFixed(1)} world units away from the route (wanted ${LEAVE_DISTANCE}, the reroute margin is ${REROUTE_MARGIN}).`);
  }
  const rerouted = await waitForProbe(page, (s) => s.routeChanges > s1.routeChanges, REROUTE_DELAY_MS + 7000);
  if (rerouted === undefined) {
    throw new StepFailure(step3, `the player stayed ${away.toFixed(1)} world units from the route (margin ${REROUTE_MARGIN}) and no new route came within ${(REROUTE_DELAY_MS + 7000) / 1000} s (delay ${REROUTE_DELAY_MS} ms).`);
  }
  const rerouteAfterMs = Date.now() - releasedAt;
  await page.waitForTimeout(2500);
  await gate<void>(page, "waitFrames", 10);
  const s3 = await readProbe(page);
  if (s3.routeChanges !== s1.routeChanges + 1) {
    throw new StepFailure(step3, `expected exactly one new route, but the route was replaced ${s3.routeChanges - s1.routeChanges} times.`);
  }
  if (s3.noWayMessage !== null) throw new StepFailure(step3, `the new route request returned a No_Way_Result: "${s3.noWayMessage}"`);
  if (JSON.stringify(s3.destination) !== JSON.stringify(destination)) {
    throw new StepFailure(step3, `the new route goes to ${JSON.stringify(s3.destination)}, not to the same destination ${JSON.stringify(destination)}.`);
  }
  if (s3.position === null || s3.routeStart === null) throw new StepFailure(step3, "the new route has no start or the player has no position.");
  const startGap = Math.hypot(s3.routeStart.x - s3.position.x, s3.routeStart.y - s3.position.y);
  if (startGap > away + 1) {
    throw new StepFailure(step3, `the new route starts ${startGap.toFixed(1)} world units from the player, further than the old route was (${away.toFixed(1)}).`);
  }
  const pixelsRerouted = await routePixels(page);
  requireRouteOnAllViews(step3, pixelsRerouted);
  run.lines.push(
    `PASS ${step3}: left the route by ${away.toFixed(1)} world units (margin ${REROUTE_MARGIN}); the new route came ${rerouteAfterMs} ms after the keys were released (delay ${REROUTE_DELAY_MS} ms); one new route only; same destination "${chosen.id}"; it starts ${startGap.toFixed(1)} world units from the player; route length ${s3.routeLength?.toFixed(0)}; route line pixels: ${pixelText(pixelsRerouted)}.`,
  );

  // ---- Frame intervals, reported without a threshold ----
  const samples = await gate<Record<string, GateViewSample>>(page, "stop");
  run.lines.push("Frames with an interval above 50 ms (the animation-frame interval before each frame a View drew; no threshold):");
  for (const view of VIEWS) {
    const sample = samples[view.id] ?? { drawn: 0, gaps: [] };
    const max = sample.gaps.length === 0 ? 0 : Math.max(...sample.gaps);
    run.lines.push(`    ${view.name}: ${countSlowIntervals(sample.gaps)} of ${sample.drawn} drawn frames above 50 ms (longest interval ${max.toFixed(1)} ms)`);
  }

  if (touch) await checkLayout(page, run, "after the steps");
}

async function runAndReport(page: Page, title: string, touch: boolean): Promise<void> {
  const run: Run = { lines: [] };
  const note = touch
    ? "Input: touch tap on the Full_Map (hasTouch); the demo has no touch control that moves the player, so the player is moved with the keyboard."
    : "Input: real mouse click on the Full_Map, real keyboard arrow keys.";
  try {
    await runSteps(page, run, touch);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.log(["", `=== Gate: ${title} ===`, note, ...run.lines, `GATE FAILED: ${reason}`, `=== end Gate: ${title} ===`].join("\n"));
    throw error;
  }
  console.log(["", `=== Gate: ${title} ===`, note, ...run.lines, `GATE PASSED: ${title}`, `=== end Gate: ${title} ===`].join("\n"));
}

test("gate: click, follow and leave on the large map at 1280 px with mouse and keyboard", async ({ page }) => {
  await runAndReport(page, "1280 px wide, mouse and keyboard", false);
});

test("gate: same steps at 375 px wide with touch input", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL ?? "http://localhost:5173", viewport: { width: 375, height: 812 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await runAndReport(page, "375 px wide, touch", true);
  } finally {
    await context.close();
  }
});

import { expect, test } from "@playwright/test";
import type { CDPSession, Page } from "@playwright/test";

import { isViewError, projectTilted, unprojectTilted } from "../../kit/engine/src/index";
import type { Camera } from "../../kit/engine/src/index";
import { HERO_TILT_DEGREES } from "../src/core/hero-framing";
import { pageVoice } from "../src/core/page-voice";
import type { HeroProbeState, HeroTestProbe } from "../src/dom/test-probe";

// Touch on the Hero, phone project only (a `hasTouch` context at 375 px; see playwright.config.ts).
// One finger scrolls the page; two fingers move and zoom the map; a tap picks a place
// (Requirements 3.4, 3.7, 3.14 to 3.18). Touch events are sent with CDP `Input.dispatchTouchEvent`.

type ProbeWindow = Window & { __test?: HeroTestProbe };
type P = { x: number; y: number };

const state = (page: Page): Promise<HeroProbeState> => page.evaluate(() => (window as ProbeWindow).__test!.getState());

async function openHero(page: Page): Promise<void> {
  await page.goto("/?test");
  await page.waitForFunction(() => {
    const s = (window as ProbeWindow).__test?.getState();
    return s?.framed === true && s.camera !== undefined;
  });
}

class Fingers {
  private cdp: CDPSession | undefined;
  constructor(private readonly page: Page) {}

  private async send(type: "touchStart" | "touchMove" | "touchEnd", points: P[]): Promise<void> {
    this.cdp ??= await this.page.context().newCDPSession(this.page);
    await this.cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })),
    });
  }

  /** Moves fingers from `from` to `to` in `steps` steps. One or two fingers, as many points as given. */
  async gesture(from: P[], to: P[], steps = 10): Promise<void> {
    await this.send("touchStart", from);
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      await this.send(
        "touchMove",
        from.map((p, k) => ({ x: p.x + (to[k]!.x - p.x) * t, y: p.y + (to[k]!.y - p.y) * t })),
      );
    }
    await this.send("touchEnd", []);
  }

  async tap(at: P): Promise<void> {
    await this.send("touchStart", [at]);
    await this.send("touchEnd", []);
  }
}

function groundUnder(point: P, camera: Camera): P {
  const ground = unprojectTilted(point, HERO_TILT_DEGREES, camera);
  if (isViewError(ground)) throw new Error(ground.message);
  return ground;
}

function screenOf(ground: P, camera: Camera): P {
  const screen = projectTilted(ground, 0, HERO_TILT_DEGREES, camera);
  if (isViewError(screen)) throw new Error(screen.message);
  return screen;
}

const MIDDLE: P = { x: 187, y: 220 };

test("one finger moving over the Hero canvas scrolls the page and leaves the camera alone", async ({ page }) => {
  await openHero(page);
  const before = await state(page);
  const fingers = new Fingers(page);
  // Swipe up: the page scrolls down.
  await fingers.gesture([{ x: MIDDLE.x, y: 300 }], [{ x: MIDDLE.x, y: 120 }]);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const down = await page.evaluate(() => window.scrollY);
  // Swipe down: the page scrolls back up.
  await fingers.gesture([{ x: MIDDLE.x, y: 120 }], [{ x: MIDDLE.x, y: 300 }]);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(down);
  await page.evaluate(() => window.scrollTo(0, 0));
  const after = await state(page);
  expect(after.zoom).toBeCloseTo(before.zoom!, 6);
  expect(after.following, "one finger does not stop following").toBe(true);
});

test("two fingers moving together move the map with the grabbed point within 2 px and do not scroll", async ({ page }) => {
  // The Vehicle stands still (reduced motion, Play not pressed), so the camera does not follow it
  // between reading the state and the gesture; the check then measures the pan alone.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHero(page);
  const before = await state(page);
  const a: P = { x: MIDDLE.x - 50, y: MIDDLE.y };
  const b: P = { x: MIDDLE.x + 50, y: MIDDLE.y };
  const ground = groundUnder(MIDDLE, before.camera!);
  const dx = 60;
  const dy = 40;
  await new Fingers(page).gesture([a, b], [
    { x: a.x + dx, y: a.y + dy },
    { x: b.x + dx, y: b.y + dy },
  ]);
  await page.waitForTimeout(250);
  const after = await state(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(after.zoom!).toBeCloseTo(before.zoom!, 3);
  const moved = screenOf(ground, after.camera!);
  expect(Math.hypot(moved.x - (MIDDLE.x + dx), moved.y - (MIDDLE.y + dy)), "the grabbed point follows the fingers").toBeLessThanOrEqual(2);
  expect(after.following, "two fingers are a visitor input").toBe(false);
});

test("two fingers moving apart zoom the map about the midpoint, inside the kit limits, and do not scroll", async ({ page }) => {
  // The Vehicle stands still (reduced motion, Play not pressed), so the camera does not follow it
  // between reading the state and the gesture; the check then measures the zoom alone.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHero(page);
  const before = await state(page);
  const ground = groundUnder(MIDDLE, before.camera!);
  await new Fingers(page).gesture(
    [
      { x: MIDDLE.x - 30, y: MIDDLE.y },
      { x: MIDDLE.x + 30, y: MIDDLE.y },
    ],
    [
      { x: MIDDLE.x - 90, y: MIDDLE.y },
      { x: MIDDLE.x + 90, y: MIDDLE.y },
    ],
  );
  await page.waitForTimeout(250);
  const after = await state(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(after.zoom!).toBeGreaterThan(before.zoom! * 1.5);
  const limits = { min: 0.05, max: 8 };
  expect(after.zoom!).toBeGreaterThanOrEqual(limits.min);
  expect(after.zoom!).toBeLessThanOrEqual(limits.max);
  const moved = screenOf(ground, after.camera!);
  expect(Math.hypot(moved.x - MIDDLE.x, moved.y - MIDDLE.y), "the point under the midpoint stays put").toBeLessThanOrEqual(2);
});

test("a one-finger tap on a place sets the destination within one frame", async ({ page }) => {
  await openHero(page);
  const size = page.viewportSize()!;
  // A place that is on the canvas above the band and clear of the controls. The phone Hero is
  // zoomed in close, so the Zoom_Buttons' minus is pressed until one is in that area.
  const findTarget = async () => {
    const places = await page.evaluate(() => (window as ProbeWindow).__test!.getPlaces());
    return places.find(
      (p) => p.screen !== undefined && p.screen.x > 40 && p.screen.x < size.width - 80 && p.screen.y > 120 && p.screen.y < size.height * 0.45,
    );
  };
  let target = await findTarget();
  for (let presses = 0; target === undefined && presses < 8; presses += 1) {
    await page.locator("#hero-zoom-out").click();
    await page.waitForTimeout(120);
    target = await findTarget();
  }
  expect(target, "a place on the first screen").toBeDefined();
  const before = (await state(page)).routeEnd;
  await new Fingers(page).tap(target!.screen!);
  await expect
    .poll(async () => {
      const end = (await state(page)).routeEnd;
      return end !== undefined && (before === undefined || end.x !== before.x || end.y !== before.y);
    })
    .toBe(true);
});

test("the Touch_Hint shows once after the first one-finger move, hides, and does not overlap the Zoom_Buttons", async ({ page }) => {
  await openHero(page);
  const hint = page.locator("#hero-hint");
  await expect(hint).toBeHidden();
  const fingers = new Fingers(page);
  await fingers.gesture([{ x: MIDDLE.x, y: 300 }], [{ x: MIDDLE.x, y: 260 }], 4);
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText(pageVoice.touchHint());
  const rects = await page.evaluate(() => {
    const r = (id: string) => {
      const b = document.getElementById(id)!.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    };
    return { hint: r("hero-hint"), zoomIn: r("hero-zoom-in"), zoomOut: r("hero-zoom-out") };
  });
  for (const zoom of [rects.zoomIn, rects.zoomOut]) {
    const overlap = rects.hint.left < zoom.right && zoom.left < rects.hint.right && rects.hint.top < zoom.bottom && zoom.top < rects.hint.bottom;
    expect(overlap).toBe(false);
  }
  await expect(hint).toBeHidden({ timeout: 8000 });
  await fingers.gesture([{ x: MIDDLE.x, y: 260 }], [{ x: MIDDLE.x, y: 300 }], 4);
  await page.waitForTimeout(400);
  await expect(hint).toBeHidden();
});

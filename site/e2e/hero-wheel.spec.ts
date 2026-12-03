import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { isViewError, projectTilted, unprojectTilted } from "../../kit/engine/src/index";
import type { Camera } from "../../kit/engine/src/index";
import { HERO_TILT_DEGREES } from "../src/core/hero-framing";
import { pageVoice } from "../src/core/page-voice";
import type { HeroProbeState, HeroTestProbe } from "../src/dom/test-probe";

// The real wheel over the Hero, and the two Zoom_Buttons (Requirements 3.1 to 3.3, 3.13, 3.14).
// The page is opened with `?test`, which installs `window.__test` (src/dom/test-probe.ts).

type ProbeWindow = Window & { __test?: HeroTestProbe };

const state = (page: Page): Promise<HeroProbeState> => page.evaluate(() => (window as ProbeWindow).__test!.getState());

async function openHero(page: Page): Promise<void> {
  await page.goto("/?test");
  await page.waitForFunction(() => {
    const s = (window as ProbeWindow).__test?.getState();
    return s?.framed === true && s.camera !== undefined;
  });
}

const isDesktop = (page: Page): boolean => page.viewportSize()!.width >= 1000;

/** A point over the canvas that is above the band and clear of the controls. */
function canvasPoint(page: Page): { x: number; y: number } {
  const v = page.viewportSize()!;
  return { x: Math.round(v.width / 2), y: Math.round(v.height * 0.3) };
}

function groundUnder(point: { x: number; y: number }, camera: Camera): { x: number; y: number } {
  const ground = unprojectTilted(point, HERO_TILT_DEGREES, camera);
  if (isViewError(ground)) throw new Error(ground.message);
  return ground;
}

function screenOf(ground: { x: number; y: number }, camera: Camera): { x: number; y: number } {
  const screen = projectTilted(ground, 0, HERO_TILT_DEGREES, camera);
  if (isViewError(screen)) throw new Error(screen.message);
  return screen;
}

test("a plain wheel over the Hero scrolls the page and leaves the camera and following alone", async ({ page }) => {
  await openHero(page);
  const before = await state(page);
  const at = canvasPoint(page);
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const after = await state(page);
  expect(after.zoom).toBeCloseTo(before.zoom!, 6);
  expect(after.following, "a plain wheel does not stop following").toBe(true);
});

test("Ctrl+wheel zooms the map, keeps the point under the pointer within 2 px and does not scroll", async ({ page }) => {
  // The Vehicle stands still (reduced motion, Play not pressed), so the camera does not follow it
  // between reading the state and the wheel event. With a moving Vehicle the camera travels up
  // to 2 px a frame at the Hero's zoom, and the check would measure that travel, not the zoom.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHero(page);
  const at = canvasPoint(page);
  await page.mouse.move(at.x, at.y);
  const before = await state(page);
  const ground = groundUnder(at, before.camera!);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await state(page)).zoom).toBeGreaterThan(before.zoom! * 1.2);
  await page.waitForTimeout(250);
  const after = await state(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const moved = screenOf(ground, after.camera!);
  expect(Math.hypot(moved.x - at.x, moved.y - at.y), "the point under the pointer stays put").toBeLessThanOrEqual(2);
  expect(after.following, "Ctrl+wheel is a visitor input").toBe(false);
});

test("both Zoom_Buttons zoom by click, Enter and Space, and are 44 px", async ({ page }) => {
  await openHero(page);
  for (const [id, label, symbol, direction] of [
    ["hero-zoom-in", pageVoice.zoomInLabel(), pageVoice.zoomInSymbol(), 1],
    ["hero-zoom-out", pageVoice.zoomOutLabel(), pageVoice.zoomOutSymbol(), -1],
  ] as const) {
    const button = page.locator(`#${id}`);
    await expect(button).toHaveAttribute("aria-label", label);
    await expect(button).toHaveText(symbol);
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    for (const how of ["click", "Enter", "Space"] as const) {
      // Start from a middle zoom so the kit's limits never stop the step.
      const start = (await state(page)).zoom!;
      if (how === "click") await button.click();
      else {
        await button.focus();
        await page.keyboard.press(how);
      }
      await expect
        .poll(async () => {
          const z = (await state(page)).zoom!;
          return direction > 0 ? z / start : start / z;
        }, { message: `${id} by ${how}` })
        .toBeGreaterThan(1.2);
      // Undo the step with the other button's inverse so the next press starts mid-range.
      const back = page.locator(`#${direction > 0 ? "hero-zoom-out" : "hero-zoom-in"}`);
      await back.click();
      await page.waitForTimeout(200);
    }
  }
});

test("the Zoom_Buttons overlap nothing of the Hero text, buttons or Guidance_Line", async ({ page }) => {
  await openHero(page);
  // Show the hint too (desktop wheel), so it is part of the check.
  if (isDesktop(page)) {
    const at = canvasPoint(page);
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(0, 50);
    await expect(page.locator("#hero-hint")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  const rects = await page.evaluate(() => {
    const rect = (el: Element | null) => {
      if (el === null) return undefined;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const named: Record<string, ReturnType<typeof rect>> = {
      zoomIn: rect(document.getElementById("hero-zoom-in")),
      zoomOut: rect(document.getElementById("hero-zoom-out")),
      header: rect(document.querySelector(".site-header")),
      headline: rect(document.querySelector("h1")),
      sentence: rect(document.querySelector(".lead")),
      guidance: rect(document.getElementById("guidance-line")),
      hint: rect(document.getElementById("hero-hint")),
    };
    document.querySelectorAll(".hero .button").forEach((b, i) => (named[`button${i}`] = rect(b)));
    return { named, innerWidth: window.innerWidth };
  });
  const overlaps = (a: NonNullable<(typeof rects.named)[string]>, b: NonNullable<(typeof rects.named)[string]>) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  for (const zoom of ["zoomIn", "zoomOut"]) {
    const z = rects.named[zoom]!;
    expect(z.width).toBeGreaterThanOrEqual(44);
    expect(z.height).toBeGreaterThanOrEqual(44);
    expect(z.right).toBeLessThanOrEqual(rects.innerWidth);
    for (const [name, other] of Object.entries(rects.named)) {
      if (name === zoom || name === "zoomIn" || name === "zoomOut" || other === undefined) continue;
      expect(overlaps(z, other), `${zoom} overlaps ${name}`).toBe(false);
    }
  }
  const hint = rects.named.hint;
  if (hint !== undefined && hint.width > 0) {
    for (const [name, other] of Object.entries(rects.named)) {
      if (name === "hint" || other === undefined) continue;
      expect(overlaps(hint, other), `the hint overlaps ${name}`).toBe(false);
    }
  }
});

test("the Wheel_Hint shows once on the desktop project and never on the phone project", async ({ page }) => {
  await openHero(page);
  const hint = page.locator("#hero-hint");
  const at = canvasPoint(page);
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, 50);
  await page.waitForTimeout(300);
  if (isDesktop(page)) {
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText(pageVoice.zoomHint());
    await expect(hint).toBeHidden({ timeout: 8000 });
    await page.mouse.wheel(0, 50);
    await page.waitForTimeout(400);
    await expect(hint).toBeHidden();
  } else {
    await expect(hint).toBeHidden();
  }
});

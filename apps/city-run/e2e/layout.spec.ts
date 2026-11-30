import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { helpKeyboard, helpTouch } from "../src/voice";
import { collectProblems } from "./helpers";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const BUTTON_IDS = ["left", "right", "gas", "brake"] as const;

async function box(page: Page, selector: string): Promise<Box> {
  const found = await page.locator(selector).first().boundingBox();
  expect(found, `${selector} has a box`).not.toBeNull();
  return found as Box;
}

function inside(inner: Box, outer: Box): boolean {
  return (
    inner.x >= outer.x - 0.5 &&
    inner.y >= outer.y - 0.5 &&
    inner.x + inner.width <= outer.x + outer.width + 0.5 &&
    inner.y + inner.height <= outer.y + outer.height + 0.5
  );
}

function intersects(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

async function noHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
}

test("the page layout fits the window size", async ({ page }) => {
  const problems = collectProblems(page);
  const viewport = page.viewportSize()!;
  const wide = viewport.width >= 1024;

  await page.goto("/?seed=1");
  expect(await noHorizontalScroll(page), "no horizontal scroll at load").toBe(true);
  await expect(page.locator("#hud-guidance")).not.toHaveText("", { timeout: 5000 });
  await page.waitForTimeout(1000);
  expect(await noHorizontalScroll(page), "no horizontal scroll after frames").toBe(true);

  const section = await box(page, "#main-view-section");
  const main = await box(page, "#main-view");
  const mini = await box(page, "#minimap");
  const hud = await box(page, "#hud");
  const mapButton = await box(page, "#map-button");
  const window_ = { x: 0, y: 0, width: viewport.width, height: viewport.height };
  console.log(
    `${test.info().project.name} boxes`,
    JSON.stringify({ section, main, mini, hud, mapButton }),
  );

  for (const selector of ["#main-view", "#minimap", "#hud"]) {
    await expect(page.locator(selector)).toBeVisible();
  }
  expect(inside(mini, main), "minimap inside the main view").toBe(true);

  // Guidance wording in the real browser.
  const guidance = (await page.locator("#hud-guidance").textContent()) ?? "";
  expect(guidance).toMatch(/^[A-Z]/);
  if (/\d/.test(guidance)) expect(guidance).toMatch(/\d+ m\b/);

  if (wide) {
    await expect(page.locator("#map-button")).toBeVisible();
    for (const id of BUTTON_IDS) {
      await expect(page.locator(`[data-button="${id}"]`)).not.toBeVisible();
    }
    expect(window_.height - (section.y + section.height)).toBeLessThanOrEqual(16);
    expect(section.height).toBeGreaterThanOrEqual(700);
    const scrolls = await page.evaluate(
      () => document.documentElement.scrollHeight <= window.innerHeight + 1,
    );
    expect(scrolls, "no vertical page scroll").toBe(true);
    await expect(page.locator(".help-keyboard")).toBeVisible();
    await expect(page.locator(".help-touch")).toBeHidden();
    await expect(page.locator(".help-keyboard")).toHaveText(helpKeyboard());
  } else {
    for (const b of [main, mini, hud, mapButton]) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(viewport.width);
    }
    const buttons: Record<string, Box> = {};
    for (const id of BUTTON_IDS) {
      const selector = `[data-button="${id}"]`;
      await expect(page.locator(selector)).toBeVisible();
      const b = await box(page, selector);
      buttons[id] = b;
      expect(b.x, `${id} left edge`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${id} right edge`).toBeLessThanOrEqual(viewport.width);
      expect(b.width, `${id} width`).toBeGreaterThanOrEqual(56);
      expect(b.height, `${id} height`).toBeGreaterThanOrEqual(56);
      expect(inside(b, section), `${id} inside main view section`).toBe(true);
      const centreY = b.y + b.height / 2;
      expect(centreY, `${id} in the lower third`).toBeGreaterThanOrEqual(
        section.y + (section.height * 2) / 3,
      );
      const centreX = b.x + b.width / 2;
      if (id === "left" || id === "right") {
        expect(centreX, `${id} in the left half`).toBeLessThan(viewport.width / 2);
      } else {
        expect(centreX, `${id} in the right half`).toBeGreaterThan(viewport.width / 2);
      }
      expect(intersects(mini, b), `minimap and ${id} do not overlap`).toBe(false);
    }
    console.log("phone buttons", JSON.stringify(buttons));

    await expect(page.locator(".help-touch")).toBeVisible();
    await expect(page.locator(".help-keyboard")).toBeHidden();
    await expect(page.locator(".help-touch")).toHaveText(helpTouch());

    // Tab order: left, right, gas, brake.
    const seen: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press("Tab");
      const id = await page.evaluate(() =>
        document.activeElement?.getAttribute("data-button") ?? null,
      );
      if (id !== null) seen.push(id);
    }
    expect(seen.slice(0, 4)).toEqual([...BUTTON_IDS]);
  }

  // The buttons are drawn at partial opacity; the contrast loss from that
  // is not measured here, only that the opacity stays high.
  if (!wide) {
    const opacity = await page
      .locator(".touch-controls")
      .evaluate((el) => Number(getComputedStyle(el).opacity));
    expect(opacity).toBeGreaterThanOrEqual(0.8);
  }

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

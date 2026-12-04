import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { pageVoice } from "../src/core/page-voice";
import { CLOSED_ROAD_ID } from "../src/core/street-closure";
import type { HeroProbeState, HeroTestProbe } from "../src/dom/test-probe";

// The Block the road button in a real Chromium, at the two project sizes (1280 x 800, 375 x 667).
// The page is opened with `?test`, which installs `window.__test` (src/dom/test-probe.ts).
//
// Approach to the moving vehicle: the vehicle drives all the time while the Hero is on screen, so a
// route length changes by itself. Therefore the check does not compare lengths over time. It waits
// until the current route uses the road that will be closed, scrolls the button into view (the Hero
// then stops, because its frame loop is gated by visibility), reads the state, presses with real
// input, and reads the state again at once. The closed road must be in the route before and in
// neither the route nor the usable roads after. If the vehicle passed the road before the press,
// the attempt is repeated.

type ProbeWindow = Window & { __test?: HeroTestProbe };

const state = (page: Page): Promise<HeroProbeState> => page.evaluate(() => (window as ProbeWindow).__test!.getState());

const section = (page: Page): Locator => page.locator("#block-the-road");
const button = (page: Page): Locator => section(page).locator("button.street-button");
const line = (page: Page): Locator => section(page).locator(".street-line");
const region = (page: Page): Locator => section(page).locator('[aria-live="polite"]');

/** The throttle holds a line back for up to 2 s, and a timer writes it within 0.5 s more. */
const ANNOUNCE_TIMEOUT = 6_000;

async function openPage(page: Page): Promise<void> {
  await page.goto("/?test");
  await page.waitForFunction(() => {
    const s = (window as ProbeWindow).__test?.getState();
    return s !== undefined && s.vehicleRow !== undefined && s.routeLength > 0;
  });
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
}

/** Tries each place as the destination; true as soon as the route uses the road to be closed. */
function routeUsesClosedRoad(page: Page): Promise<boolean> {
  return page.evaluate((id) => {
    const probe = (window as ProbeWindow).__test!;
    for (const place of probe.getPlaces()) {
      if (probe.setDestination(place.id) && probe.getState().routeRoadIds.includes(id)) return true;
    }
    return false;
  }, CLOSED_ROAD_ID);
}

/** Real mouse click on the desktop project, real touch tap on the phone project. */
async function press(page: Page, touch: boolean, how: "pointer" | "Enter" | "Space"): Promise<void> {
  if (how === "pointer") {
    if (touch) await button(page).tap();
    else await button(page).click();
    return;
  }
  await button(page).focus();
  await expect(button(page)).toBeFocused();
  await page.keyboard.press(how);
}

async function expectClosed(page: Page): Promise<void> {
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  await expect(button(page)).toHaveText(/^Open the street by /);
  await expect(line(page)).toBeVisible();
  const text = (await line(page).textContent()) ?? "";
  // Owner decision 1 (Requirement 6.5 as amended): the page's own sentence in plain words.
  // Before it, this check expected the line to begin with "Dispatch notes: ".
  expect(text).toBe("The street by Clock Hall is closed. The route now goes round it.");
  await expect(region(page)).toHaveText(text, { timeout: ANNOUNCE_TIMEOUT });
  const s = await state(page);
  expect(s.blockedRoadIds, "the engine lists the closed road as blocked").toContain(CLOSED_ROAD_ID);
  expect(s.routeRoadIds, "the route does not use the closed road").not.toContain(CLOSED_ROAD_ID);
}

async function expectOpen(page: Page): Promise<void> {
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
  await expect(button(page)).toHaveText(/^Close the street by /);
  await expect(line(page)).toHaveText(pageVoice.streetOpen());
  await expect(region(page)).toHaveText(pageVoice.streetOpen(), { timeout: ANNOUNCE_TIMEOUT });
  const s = await state(page);
  expect(s.blockedRoadIds, "the closed road is no longer blocked").not.toContain(CLOSED_ROAD_ID);
  expect(s.routeLength, "a route exists again").toBeGreaterThan(0);
}

test("pressing the button closes and opens the street with a real pointer, Enter and Space", async ({ page }, info) => {
  test.setTimeout(240_000);
  const touch = info.project.name === "phone";
  await openPage(page);

  // Closing: choose a moment when the current route uses the road to be closed.
  let before: HeroProbeState | undefined;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await page.evaluate(() => window.scrollTo(0, 0));
    // Set each place as the destination until one has a route over the road to be closed
    // (which one depends on where the vehicle is). Otherwise let the vehicle drive on and retry.
    await expect
      .poll(() => routeUsesClosedRoad(page), { timeout: 60_000, intervals: [1_000] })
      .toBe(true);
    await button(page).scrollIntoViewIfNeeded();
    // The Hero stops once it is off screen; give the gate a moment, then read.
    await page.waitForTimeout(700);
    const read = await state(page);
    if (read.routeRoadIds.includes(CLOSED_ROAD_ID)) {
      before = read;
      break;
    }
  }
  expect(before, "found a moment when the route uses the closed road").toBeDefined();
  expect(before!.blockedRoadIds).not.toContain(CLOSED_ROAD_ID);

  await press(page, touch, "pointer");
  const after = await state(page);
  expect(after.routeRoadIds, "right after the press the route leaves the closed road").not.toContain(CLOSED_ROAD_ID);
  expect(
    after.routeLength !== before!.routeLength || !after.routeRoadIds.includes(CLOSED_ROAD_ID),
    `route ${before!.routeLength} -> ${after.routeLength}`,
  ).toBe(true);
  await expectClosed(page);

  // Enter opens the street.
  await press(page, touch, "Enter");
  await expectOpen(page);

  // Space closes it, Space opens it.
  await press(page, touch, "Space");
  await expectClosed(page);
  await press(page, touch, "Space");
  await expectOpen(page);
});

test("the skip link is the first focusable element and moves focus to the Section", async ({ page }) => {
  await openPage(page);
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => {
    const el = document.activeElement as HTMLAnchorElement | null;
    return { tag: el?.tagName, className: el?.className, href: el?.getAttribute("href") };
  });
  expect(first).toEqual({ tag: "A", className: "skip-link", href: "#block-the-road" });
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("block-the-road");
});

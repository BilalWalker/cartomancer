import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// Page layout (two columns from 900 pixels, one column on a phone) and the
// view note. Each test sets its own size, so both projects run the same checks.

test.use({ isMobile: false, hasTouch: false });

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function boxOf(page: Page, selector: string): Promise<Box> {
  const box = await page.locator(selector).boundingBox();
  if (box === null) throw new Error(`${selector} has no box`);
  return box;
}

/** Types a Room name into the destination Chooser and picks the Room. */
async function chooseRoom(page: Page, query: string, roomId: string): Promise<void> {
  await page.locator("#chooser-destination-input").fill(query);
  await page.locator(`#chooser-destination-list button[data-room-id="${roomId}"]`).click();
  await expect(page.locator("#step-list li").first()).toBeVisible();
}

test("1280 by 800: floor plan left and in view, Choosers, guidance and steps right, controls below", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?test");
  await expect(page.locator("#map-canvas")).toBeVisible();

  const map = await boxOf(page, "#map-container");
  const side = await boxOf(page, "#side-column");
  const choosers = await boxOf(page, "#choosers");
  const steps = await boxOf(page, "#step-list-region");
  expect(map.x + map.width).toBeLessThanOrEqual(side.x);
  expect(map.width).toBeGreaterThan(side.width);
  // The whole floor plan is on the first screen.
  expect(map.y).toBeGreaterThanOrEqual(0);
  expect(map.y + map.height).toBeLessThanOrEqual(800);

  // The right column holds the Choosers, the guidance line and the Step_List.
  for (const selector of ["#choosers", "#guidance", "#step-list-region"]) {
    const box = await boxOf(page, selector);
    expect(box.x, selector).toBeGreaterThanOrEqual(side.x);
    expect(box.x + box.width, selector).toBeLessThanOrEqual(side.x + side.width + 1);
  }
  expect(choosers.x).toBeGreaterThan(map.x + map.width - 1);

  // The step buttons, "Move me here" and the link field come below the Step_List.
  const position = await boxOf(page, "#position-controls");
  const link = await boxOf(page, "#link-controls");
  expect(position.x).toBeGreaterThanOrEqual(side.x);
  expect(position.y).toBeGreaterThanOrEqual(steps.y + steps.height - 1);
  expect(link.y).toBeGreaterThanOrEqual(position.y + position.height - 1);

  // Each Chooser list is about five rows high and holds more rows than that.
  const list = await boxOf(page, "#chooser-start-list");
  expect(list.height).toBeLessThan(260);
});

test("1280 by 800: the floor plan stays in the window while the right column scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?test");
  await expect(page.locator("#map-canvas")).toBeVisible();
  await chooseRoom(page, "pharm", "pharmacy");

  expect(await page.locator("#map-region").evaluate((el) => getComputedStyle(el).position)).toBe("sticky");

  // Make the right column taller than the window, so the page has to scroll.
  await page.evaluate(() => {
    const filler = document.createElement("div");
    filler.id = "test-filler";
    filler.style.height = "1500px";
    document.getElementById("side-column")!.appendChild(filler);
  });
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);

  const map = await boxOf(page, "#map-container");
  expect(map.y).toBeGreaterThanOrEqual(0);
  expect(map.y + map.height).toBeLessThanOrEqual(800);
  const side = await boxOf(page, "#side-column");
  expect(map.x + map.width).toBeLessThanOrEqual(side.x);
});

test("375 by 667: floor plan first at full width, then the Choosers, then the steps, no sideways scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/?test");
  await expect(page.locator("#map-canvas")).toBeVisible();

  const map = await boxOf(page, "#map-container");
  const choosers = await boxOf(page, "#choosers");
  const steps = await boxOf(page, "#step-list-region");
  const position = await boxOf(page, "#position-controls");
  const heading = await boxOf(page, "#page-title");

  // Short heading, then the plan.
  expect(heading.height).toBeLessThan(60);
  expect(map.y).toBeGreaterThanOrEqual(heading.y + heading.height - 1);
  expect(map.y + map.height).toBeLessThanOrEqual(667);
  // The plan fills the page width inside the body padding.
  const content = await page.evaluate(() => document.documentElement.clientWidth);
  expect(Math.abs(map.width - (content - 24))).toBeLessThanOrEqual(1);
  // One column: Choosers below the plan, steps below the Choosers.
  expect(choosers.y).toBeGreaterThanOrEqual(map.y + map.height - 1);
  expect(steps.y).toBeGreaterThanOrEqual(choosers.y + choosers.height - 1);
  expect(position.y).toBeGreaterThanOrEqual(steps.y + steps.height - 1);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
  await chooseRoom(page, "pharm", "pharmacy");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBe(0);
});

const KIND_FILLS: Record<string, string> = {
  exam: "rgb(214, 232, 245)",
  service: "rgb(245, 225, 189)",
  waiting: "rgb(211, 236, 202)",
  office: "rgb(230, 216, 242)",
  facilities: "rgb(245, 210, 207)",
};

for (const size of [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "375x667", width: 375, height: 667 },
]) {
  test(`the kind legend sits under the plan, lists five kinds with their fills at ${size.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/?test");
    await expect(page.locator("#map-canvas")).toBeVisible();

    const map = await boxOf(page, "#map-container");
    const legend = await boxOf(page, "#kind-legend");
    expect(legend.y).toBeGreaterThanOrEqual(map.y + map.height - 1);
    expect(legend.height).toBeLessThan(120);
    // The plan stays first: it starts above the legend and above the Choosers.
    const choosers = await boxOf(page, "#choosers");
    expect(map.y).toBeLessThan(legend.y);
    if (size.width < 900) expect(legend.y + legend.height).toBeLessThanOrEqual(choosers.y + 1);

    const items = page.locator("#kind-legend li");
    await expect(items).toHaveCount(5);
    for (const [kind, fill] of Object.entries(KIND_FILLS)) {
      const item = page.locator(`#kind-legend li[data-kind="${kind}"]`);
      await expect(item).toBeVisible();
      await expect(item).toContainText(new RegExp(kind, "i"));
      const swatch = item.locator(".kind-swatch");
      await expect(swatch).toHaveAttribute("aria-hidden", "true");
      expect(await swatch.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(fill);
    }
  });
}

test("the About this guide element is closed and holds the two facts", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/?test");
  const details = page.locator("#about-details");
  await expect(details).not.toHaveAttribute("open", /.*/);
  await expect(page.locator("#about-summary")).toHaveText("About this guide");
  await expect(page.locator("#one-floor-line")).toBeHidden();
  await page.locator("#about-summary").click();
  await expect(page.locator("#one-floor-line")).toBeVisible();
  await expect(page.locator("#cannot-locate-line")).toBeVisible();
});

// ---------------------------------------------------------------------------
// No view note for a view that waits for a size.
// ---------------------------------------------------------------------------

const SIZES = [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "375x667", width: 375, height: 667 },
];

async function expectNoNote(page: Page): Promise<void> {
  await expect(page.locator("#page-error")).toBeHidden();
  await expect(page.locator("#page-error")).toHaveText("");
  await expect(page.getByText("The view is not ready")).toHaveCount(0);
  await expect(page.getByText("Front desk note")).toHaveCount(0);
}

for (const size of SIZES) {
  test(`no view note after a normal load at ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/?test");
    await expect(page.locator("#map-canvas")).toBeVisible();
    await page.waitForTimeout(800);
    await expectNoNote(page);
  });

  test(`no view note after a load with the plan hidden, then shown at ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.addInitScript(() => {
      const style = document.createElement("style");
      style.id = "test-hide";
      style.textContent = "#map-container { display: none !important; }";
      document.addEventListener("DOMContentLoaded", () => document.head.appendChild(style));
    });
    await page.goto("/?test");
    await page.waitForTimeout(800);
    await expectNoNote(page);
    await page.evaluate(() => document.getElementById("test-hide")?.remove());
    await expect(page.locator("#map-canvas")).toBeVisible();
    await page.waitForTimeout(800);
    await expectNoNote(page);
    const canvas = await boxOf(page, "#map-canvas");
    expect(canvas.width).toBeGreaterThan(0);
  });
}

test("at 375 by 667 the plan stays in view when a Room far down a list is picked", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/?test");
  await expect(page.locator("#map-canvas")).toBeVisible();
  const row = page.locator('#chooser-destination-list button[data-room-id="radiology"]');
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(page.locator("#step-list li")).not.toHaveCount(0);
  const map = await boxOf(page, "#map-container");
  expect(map.y).toBeGreaterThanOrEqual(0);
  expect(map.y + map.height).toBeLessThanOrEqual(667);
  // The pressed row is not under the plan.
  const pressed = await boxOf(page, '#chooser-destination-list button[data-room-id="radiology"]');
  expect(pressed.y).toBeGreaterThanOrEqual(map.y + map.height);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBe(0);
});

test("at 375 by 812 the plan starts high and the example routes scroll inside their own row", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/?test");
  await expect(page.locator("#map-canvas")).toBeVisible();
  const map = await boxOf(page, "#map-container");
  // Heading, intro, one row of pills and the details line: under 230 pixels.
  expect(map.y).toBeLessThan(230);
  const row = page.locator("#example-routes ul");
  const sizes = await row.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(sizes.scroll).toBeGreaterThan(sizes.client);
  // The row scrolls; the page does not.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  // The last pill is reached by scrolling the row, and is a full touch target.
  const last = page.locator("#example-routes a").last();
  await last.scrollIntoViewIfNeeded();
  const box = (await last.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
});


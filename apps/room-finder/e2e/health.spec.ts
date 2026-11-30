import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// Page health: no network after load, no sideways scroll, the Full_Map drawn
// after being hidden, and text contrast. Each test sets its own size, so the
// two projects run the same checks.

const SIZES = [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "375x667", width: 375, height: 667 },
];

test.use({ isMobile: false, hasTouch: false });

/** Types a Room name into the destination Chooser and picks the Room. */
async function chooseRoom(page: Page, query: string, roomId: string): Promise<void> {
  await page.locator("#chooser-destination-input").fill(query);
  await page.locator(`#chooser-destination-list button[data-room-id="${roomId}"]`).click();
  await expect(page.locator("#step-list li").first()).toBeVisible();
}

test("no network request after load, including choosing and moving", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/?test");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#map-canvas")).toBeVisible();

  // Every request of the load is to the page's own origin.
  const origin = new URL(page.url()).origin;
  for (const url of requests) {
    expect(url.startsWith(origin) || url.startsWith("data:") || url.startsWith("blob:")).toBe(true);
  }

  const afterLoad = requests.length;
  await chooseRoom(page, "pharm", "pharmacy");
  await page.locator("#map-canvas").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(500);
  expect(requests.slice(afterLoad)).toEqual([]);
});

for (const size of SIZES) {
  test(`no sideways scroll at ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/?test");
    await expect(page.locator("#map-canvas")).toBeVisible();

    const measure = () =>
      page.evaluate(() => ({
        doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        body: document.body.scrollWidth - document.documentElement.clientWidth,
      }));
    expect(await measure()).toEqual({ doc: 0, body: 0 });

    await chooseRoom(page, "pharm", "pharmacy");
    expect(await measure()).toEqual({ doc: 0, body: 0 });
  });
}

// ---------------------------------------------------------------------------
// The Full_Map after its area was hidden (design table point 7).
// ---------------------------------------------------------------------------

/** Counts pixels that differ from the most common colour of the canvas. */
function paintedPixels(page: Page): Promise<{ painted: number; width: number; height: number }> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#map-canvas");
    if (!canvas) throw new Error("no canvas");
    const context = canvas.getContext("2d");
    if (!context || canvas.width === 0 || canvas.height === 0) {
      return { painted: 0, width: canvas.width, height: canvas.height };
    }
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const counts = new Map<number, number>();
    const total = data.length / 4;
    for (let i = 0; i < total; i += 1) {
      const key = ((data[i * 4]! << 24) | (data[i * 4 + 1]! << 16) | (data[i * 4 + 2]! << 8) | data[i * 4 + 3]!) >>> 0;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let most = 0;
    for (const count of counts.values()) if (count > most) most = count;
    return { painted: total - most, width: canvas.width, height: canvas.height };
  });
}

for (const size of SIZES) {
  test(`Full_Map is not blank when first shown after being hidden at ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/?test");
    await expect(page.locator("#map-canvas")).toBeVisible();
    await page.waitForTimeout(800);
    const before = await paintedPixels(page);
    expect(before.painted).toBeGreaterThan(500);

    await page.evaluate(() => {
      document.querySelector<HTMLElement>("#map-container")!.style.display = "none";
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      document.querySelector<HTMLElement>("#map-container")!.style.display = "";
    });
    await page.waitForTimeout(800);

    const after = await paintedPixels(page);
    expect(after.width).toBeGreaterThan(0);
    expect(after.height).toBeGreaterThan(0);
    expect(after.painted).toBeGreaterThan(500);
  });
}

test("Full_Map is drawn when the page is first loaded with the area hidden, then shown", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    const style = document.createElement("style");
    style.id = "test-hide";
    style.textContent = "#map-container { display: none !important; }";
    document.addEventListener("DOMContentLoaded", () => document.head.appendChild(style));
  });
  await page.goto("/?test");
  await page.waitForTimeout(800);
  await page.evaluate(() => document.getElementById("test-hide")?.remove());
  await page.waitForTimeout(800);
  const shown = await paintedPixels(page);
  expect(shown.width).toBeGreaterThan(0);
  expect(shown.painted).toBeGreaterThan(500);
});

// ---------------------------------------------------------------------------
// Computed-style text contrast.
// ---------------------------------------------------------------------------

interface ContrastRow {
  text: string;
  selector: string;
  ratio: number;
  color: string;
  background: string;
}

/** Reads computed colours of every visible text element and computes WCAG ratios. */
function contrastRows(page: Page): Promise<ContrastRow[]> {
  return page.evaluate(() => {
    type Rgba = [number, number, number, number];

    function parse(value: string): Rgba {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) throw new Error(`cannot read colour: ${value}`);
      const parts = match[1]!.split(/[ ,/]+/).filter((part) => part !== "").map(Number);
      return [parts[0]!, parts[1]!, parts[2]!, parts.length > 3 ? parts[3]! : 1];
    }
    function over(top: Rgba, bottom: Rgba): Rgba {
      const alpha = top[3] + bottom[3] * (1 - top[3]);
      if (alpha === 0) return [0, 0, 0, 0];
      const mix = (a: number, b: number) => (a * top[3] + b * bottom[3] * (1 - top[3])) / alpha;
      return [mix(top[0], bottom[0]), mix(top[1], bottom[1]), mix(top[2], bottom[2]), alpha];
    }
    function channel(value: number): number {
      const s = value / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }
    function luminance(c: Rgba): number {
      return 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
    }
    function ratio(a: Rgba, b: Rgba): number {
      const la = luminance(a);
      const lb = luminance(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }
    /** Effective background: walk up the ancestors, layering transparent ones. */
    function backgroundOf(element: Element): Rgba {
      const layers: Rgba[] = [];
      for (let node: Element | null = element; node; node = node.parentElement) {
        layers.push(parse(getComputedStyle(node).backgroundColor));
      }
      let result: Rgba = [255, 255, 255, 1]; // the browser's canvas colour
      for (let i = layers.length - 1; i >= 0; i -= 1) result = over(layers[i]!, result);
      return result;
    }
    function opacityOf(element: Element): number {
      let value = 1;
      for (let node: Element | null = element; node; node = node.parentElement) {
        value *= Number(getComputedStyle(node).opacity);
      }
      return value;
    }
    function visible(element: Element): boolean {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) return false;
      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden") return false;
      }
      return true;
    }
    function describe(element: Element): string {
      return element.id ? `#${element.id}` : element.tagName.toLowerCase() + (element.className ? `.${element.className}` : "");
    }

    const rows: ContrastRow[] = [];
    for (const element of Array.from(document.body.querySelectorAll("*"))) {
      if (element.closest("[disabled]")) continue; // disabled controls are exempt in WCAG
      if (!visible(element)) continue;
      const own = Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? "")
        .join("")
        .trim();
      const isField = element instanceof HTMLInputElement && (element.value !== "" || element.placeholder !== "");
      if (own === "" && !isField) continue;
      const background = backgroundOf(element);
      const opaqueBackground = over(background, [255, 255, 255, 1]);
      let color = parse(getComputedStyle(element).color);
      color[3] *= opacityOf(element);
      color = over(color, opaqueBackground);
      rows.push({
        text: own.slice(0, 40),
        selector: describe(element),
        ratio: ratio(color, opaqueBackground),
        color: `rgb(${Math.round(color[0])}, ${Math.round(color[1])}, ${Math.round(color[2])})`,
        background: `rgb(${Math.round(opaqueBackground[0])}, ${Math.round(opaqueBackground[1])}, ${Math.round(opaqueBackground[2])})`,
      });
    }
    return rows;
  });
}

for (const size of SIZES) {
  test(`text contrast is at least 4.5 to 1 at ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/?test");
    await expect(page.locator("#map-canvas")).toBeVisible();

    const empty = await contrastRows(page);
    expect(empty.length).toBeGreaterThan(5);

    // With a route, the Step_List and guidance text are in the page too.
    await chooseRoom(page, "pharm", "pharmacy");
    const rows = [...empty, ...(await contrastRows(page))];
    expect(rows.some((row) => row.selector.includes("step-list") || row.selector === "li")).toBe(true);

    const failures = rows.filter((row) => row.ratio < 4.5);
    expect(failures, JSON.stringify(failures, null, 1)).toEqual([]);
  });
}

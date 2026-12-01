// Early_Look (task 3.1): opens the built maker in real Chromium at three sizes,
// draws with the mouse and with touch, writes screenshots and measurements to
// docs/early-look/. Run from kit/maker with `vite preview --port 4175` up:
//   node scripts/early-look.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const BASE = "http://localhost:4175/?test";
const OUT = resolve(process.cwd(), "docs/early-look");
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "1280x800", width: 1280, height: 800, touch: false },
  { name: "820x1180", width: 820, height: 1180, touch: true },
  { name: "375x667", width: 375, height: 667, touch: true },
];

// A map with a wall, a road through it and a loose node.
const WALLED = {
  formatVersion: 1,
  nodes: [
    { id: "n1", x: 100, y: 300 },
    { id: "n2", x: 500, y: 300 },
    { id: "n3", x: 100, y: 500 },
    { id: "n4", x: 500, y: 500 },
    { id: "n5", x: 650, y: 120 },
  ],
  roads: [
    { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 12, kind: "main" },
    { id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 12, kind: "side" },
  ],
  places: [],
  blockedAreas: [
    {
      id: "a1",
      kind: "wall",
      polygon: [
        { x: 280, y: 220 },
        { x: 320, y: 220 },
        { x: 320, y: 400 },
        { x: 280, y: 400 },
      ],
    },
  ],
  props: [],
  style: { colors: {}, lineStyles: {} },
};

const report = {};

async function worldToPage(page, x, y) {
  const box = await page.evaluate(() => {
    const c = document.getElementById("editor-canvas");
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, width: c.clientWidth, height: c.clientHeight };
  });
  const zoom = Math.min((box.width - 48) / 800, (box.height - 48) / 600);
  return {
    x: box.left + box.width / 2 + (x - 400) * zoom,
    y: box.top + box.height / 2 + (y - 300) * zoom,
  };
}

function probe(page, what) {
  return page.evaluate((w) => {
    const p = window.__mapMaker;
    if (w === "counts") return p.getDocumentCounts();
    if (w === "problems") return p.getProblems();
    if (w === "selection") return p.getSelection();
    return null;
  }, what);
}

// Pixel summary of the editor canvas: non-background pixels and a few colours.
function canvasPixels(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById("editor-canvas");
    const ctx = canvas.getContext("2d");
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const bg = [d[0], d[1], d[2]];
    let other = 0;
    let red = 0;
    let road = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.abs(r - bg[0]) > 6 || Math.abs(g - bg[1]) > 6 || Math.abs(b - bg[2]) > 6) other += 1;
      if (Math.abs(r - 0xb3) <= 8 && Math.abs(g - 0x26) <= 8 && Math.abs(b - 0x1e) <= 8) red += 1;
      if (Math.abs(r - 0xec) <= 2 && Math.abs(g - 0xe6) <= 2 && Math.abs(b - 0xd6) <= 2) road += 1;
    }
    return { width: canvas.width, height: canvas.height, background: bg, nonBackground: other, red, roadFill: road };
  });
}

function targets(page) {
  return page.evaluate(() => {
    const out = [];
    const sel = "button, select, input, [role=tab], canvas";
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      out.push({ id: el.id || el.tagName, w: Math.round(r.width), h: Math.round(r.height) });
    }
    return out;
  });
}

function layout(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
    narrowNoteHidden: document.getElementById("narrow-note").hidden,
    narrowNoteText: document.getElementById("narrow-note").textContent,
    narrowNoteVisible: document.getElementById("narrow-note").getBoundingClientRect().height > 0,
    canvasBox: (() => {
      const r = document.getElementById("editor-canvas").getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    })(),
  }));
}

async function mouseRoad(page, ...pts) {
  for (const [x, y] of pts) {
    const at = await worldToPage(page, x, y);
    await page.mouse.click(at.x, at.y);
  }
  await page.keyboard.press("Enter");
}

async function touchRoad(page, ...pts) {
  for (const [x, y] of pts) {
    const at = await worldToPage(page, x, y);
    await page.touchscreen.tap(at.x, at.y);
  }
  const last = await worldToPage(page, pts[pts.length - 1][0], pts[pts.length - 1][1]);
  await page.touchscreen.tap(last.x, last.y);
}

async function shot(page, name) {
  await page.screenshot({ path: resolve(OUT, name) });
}

async function openWalled(page) {
  const chooser = page.waitForEvent("filechooser");
  await page.click("#btn-open");
  await (await chooser).setFiles({
    name: "walled.map.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(WALLED)),
  });
  await page.waitForFunction(() => document.getElementById("status-line").textContent.includes("walled"));
}

const browser = await chromium.launch();
try {
  for (const size of SIZES) {
    const ctx = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      hasTouch: size.touch,
      isMobile: size.width < 500,
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(e.message));
    const r = {};
    report[size.name] = r;

    await page.goto(BASE);
    await page.waitForFunction(() => window.__mapMaker !== undefined);
    await page.waitForTimeout(300);
    r.layout = await layout(page);
    r.targets = await targets(page);
    await shot(page, `${size.name}-00-start.png`);

    // Mouse drawing (also at 375, where a mouse is not the main input but works).
    const mouseT0 = Date.now();
    r.toolsVisible = await page.locator("#tool-road").isVisible();
    if (r.toolsVisible) {
    await page.click("#tool-road");
    await mouseRoad(page, [100, 300], [500, 300]);
    await mouseRoad(page, [300, 100], [300, 300]);
    // Hover near an existing node with the road tool mid-draw: snap marker.
    const start = await worldToPage(page, 500, 300);
    await page.mouse.click(start.x, start.y);
    const hoverNear = await worldToPage(page, 505, 420);
    await page.mouse.move(hoverNear.x, hoverNear.y, { steps: 6 });
    await page.waitForTimeout(150);
    await shot(page, `${size.name}-01-mouse-midroad.png`);
    // Hover over an existing road: snap to the road.
    const onRoad = await worldToPage(page, 200, 303);
    await page.mouse.move(onRoad.x, onRoad.y, { steps: 6 });
    await page.waitForTimeout(150);
    await shot(page, `${size.name}-02-mouse-snap-road.png`);
    await page.keyboard.press("Escape");
    r.mouseDrawMs = Date.now() - mouseT0;
    r.afterMouse = await probe(page, "counts");
    await shot(page, `${size.name}-03-mouse-drawn.png`);
    }

    // Problem marks: open the walled map, draw one more road, a loose end stays.
    await openWalled(page);
    if (r.toolsVisible) {
      await page.click("#tool-road");
      await mouseRoad(page, [100, 100], [600, 100]);
    }
    await page.waitForTimeout(500);
    r.problems = await probe(page, "problems");
    r.problemsPanelText = await page.evaluate(() => document.getElementById("problems").innerText);
    r.pixelsWalled = await canvasPixels(page);
    await shot(page, `${size.name}-04-problems.png`);

    // Problem list click selects.
    const firstItem = page.locator("#problems-list li").first();
    if ((await firstItem.count()) > 0) {
      const target = firstItem.locator("button, a").first();
      if ((await target.count()) > 0) await target.click();
      else await firstItem.click();
      await page.waitForTimeout(200);
      r.selectionAfterProblemClick = await probe(page, "selection");
      await shot(page, `${size.name}-05-problem-selected.png`);
    }

    // Hide and show the canvas.
    const before = await canvasPixels(page);
    await page.evaluate(() => { document.getElementById("editor").style.display = "none"; });
    await page.waitForTimeout(200);
    await page.evaluate(() => { document.getElementById("editor").style.display = ""; });
    await page.waitForTimeout(400);
    const after = await canvasPixels(page);
    r.hideShow = { before, after };
    r.noteAfterShow = await page.evaluate(() => document.getElementById("status-line").textContent);
    await shot(page, `${size.name}-06-after-hide-show.png`);

    // Tab switch (the 375 layout uses tabs).
    r.tabsVisible = await page.locator("#tab-try").isVisible();
    if (r.tabsVisible) {
      await page.click("#tab-try");
      await page.waitForTimeout(200);
      await shot(page, `${size.name}-07-try-tab.png`);
      await page.click("#tab-draw");
      await page.waitForTimeout(400);
    }
    r.afterTabSwitch = await canvasPixels(page);
    await shot(page, `${size.name}-08-back-to-draw.png`);

    if (size.name === "820x1180") {
      // Touch drawing on a fresh page.
      await page.goto(BASE);
      await page.waitForFunction(() => window.__mapMaker !== undefined);
      await page.waitForTimeout(300);
      await page.tap("#tool-road");
      const t0 = Date.now();
      await touchRoad(page, [100, 200], [500, 200], [500, 450]);
      await touchRoad(page, [100, 450], [500, 450]);
      r.touchDrawMs = Date.now() - t0;
      await page.waitForTimeout(300);
      r.afterTouch = await probe(page, "counts");
      r.touchPixels = await canvasPixels(page);
      await shot(page, "820x1180-09-touch-drawn.png");
      await openWalled(page);
      await page.tap("#tool-road");
      await touchRoad(page, [100, 100], [600, 100]);
      await page.waitForTimeout(500);
      r.touchProblems = await probe(page, "problems");
      await shot(page, "820x1180-10-touch-problems.png");
    }

    r.errors = errors;
    await ctx.close();
  }
} finally {
  await browser.close();
}
writeFileSync(resolve(OUT, "measurements.json"), JSON.stringify(report, null, 2) + "\n");
console.log("done");

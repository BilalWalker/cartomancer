// Early_Look helper (task 7.1): opens the built page in Chromium at two sizes,
// takes screenshots and prints measurements as JSON. Run after `vite preview`.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const url = process.env.EARLY_URL ?? "http://localhost:4177/";
const outDir = new URL("../docs/early-look/", import.meta.url);
mkdirSync(outDir, { recursive: true });

const sizes = [
  { name: "1280x800", width: 1280, height: 800, touch: false },
  { name: "375x667", width: 375, height: 667, touch: true },
];

const browser = await chromium.launch({ headless: true });
const results = {};
for (const s of sizes) {
  const ctx = await browser.newContext({
    viewport: { width: s.width, height: s.height },
    hasTouch: s.touch,
    isMobile: s.touch,
    deviceScaleFactor: s.touch ? 2 : 1,
  });
  const page = await ctx.newPage();
  const consoleMsgs = [];
  const failed = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") consoleMsgs.push(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => consoleMsgs.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => failed.push(r.url()));
  page.on("response", (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: new URL(`${s.name}-a.png`, outDir).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: new URL(`${s.name}-b.png`, outDir).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
  await page.screenshot({
    path: new URL(`${s.name}-full.png`, outDir).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
    fullPage: true,
  });
  const m = await page.evaluate(() => {
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const cs = (el) => getComputedStyle(el);
    const h1 = document.querySelector("h1");
    const lead = document.querySelector(".lead");
    const canvas = document.getElementById("hero-canvas");
    return {
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: window.innerWidth,
      h1: { text: h1?.textContent, size: cs(h1).fontSize, color: cs(h1).color },
      lead: { text: lead?.textContent, size: cs(lead).fontSize, color: cs(lead).color },
      bandBg: cs(document.querySelector(".hero-band")).backgroundColor,
      guidance: document.getElementById("guidance-line")?.textContent,
      buttons: [...document.querySelectorAll(".button")].map((b) => ({
        text: b.textContent,
        href: b.getAttribute("href"),
        ...rect(b),
      })),
      canvas: { ...rect(canvas), attrW: canvas.width, attrH: canvas.height },
      heroError: document.getElementById("hero-error")?.textContent,
      heroErrorHidden: document.getElementById("hero-error")?.hidden,
    };
  });
  results[s.name] = { ...m, console: consoleMsgs, failedRequests: failed };
  await ctx.close();
}
await browser.close();
writeFileSync(new URL("measurements.json", outDir), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));

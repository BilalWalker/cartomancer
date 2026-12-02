// Quick look at the One map three views Section (task 11.1): opens the built page, scrolls the
// Section into view, takes a screenshot per size and prints measurements as JSON.
// Run after `vite preview`; set LOOK_URL to change the address.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const url = process.env.LOOK_URL ?? "http://localhost:4178/";
const outDir = fileURLToPath(new URL("../docs/three-views/", import.meta.url));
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
  });
  const page = await ctx.newPage();
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.getElementById("three-views")?.scrollIntoView());
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${outDir}${s.name}.png` });
  results[s.name] = await page.evaluate(() => {
    const figures = [...document.querySelectorAll("#three-views figure")].map((f) => {
      const r = f.querySelector("canvas").getBoundingClientRect();
      return {
        caption: f.querySelector("figcaption")?.textContent,
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    });
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      figures,
      noWayHidden: document.getElementById("three-views-no-way")?.hidden,
      error: document.getElementById("three-views-error")?.textContent,
    };
  });
  results[s.name].problems = problems;
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));

import { readFileSync } from "node:fs";
import { expect, test as base } from "@playwright/test";
import type { Page } from "@playwright/test";

import { Engine } from "../../engine/src/index.js";
import type { MapMakerProbe } from "../src/test-probe";

export type ProbeWindow = Window & { __mapMaker?: MapMakerProbe };

export interface PageProblems {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
}

/** Starts collecting console errors, page errors and failed requests. */
export function collectProblems(page: Page): PageProblems {
  const problems: PageProblems = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on("console", (message) => {
    if (message.type() === "error") problems.consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => {
    problems.pageErrors.push(error.message);
  });
  page.on("requestfailed", (request) => {
    problems.failedRequests.push(`${request.url()} ${request.failure()?.errorText ?? ""}`);
  });
  return problems;
}

/**
 * The test function of these checks. Every test also fails on a console
 * error, a page error, a failed request, or a request to anything but the
 * page's own build files (the page, scripts and styles of the same origin).
 */
export const test = base.extend<{ guard: PageProblems }>({
  guard: [
    async ({ page, baseURL }, use) => {
      const problems = collectProblems(page);
      const origin = new URL(baseURL!).origin;
      const outside: string[] = [];
      page.on("request", (request) => {
        const url = request.url();
        const type = request.resourceType();
        const own = url.startsWith(origin + "/");
        const buildFile = ["document", "script", "stylesheet"].includes(type);
        if (!own || !buildFile) outside.push(`${type} ${url}`);
      });
      await use(problems);
      expect(outside, "requests beyond the page's own build files").toEqual([]);
      expect(problems.failedRequests).toEqual([]);
      expect(problems.consoleErrors).toEqual([]);
      expect(problems.pageErrors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Opens the maker with the test probe and waits until it is there. */
export async function openMaker(page: Page): Promise<void> {
  await page.goto("/?test");
  await page.waitForFunction(() => (window as ProbeWindow).__mapMaker !== undefined);
}

export interface Counts {
  nodes: number;
  roads: number;
  places: number;
  blockedAreas: number;
  props: number;
}

export function counts(page: Page): Promise<Counts> {
  return page.evaluate(() => (window as ProbeWindow).__mapMaker!.getDocumentCounts());
}

export function history(page: Page): Promise<{ undo: number; redo: number }> {
  return page.evaluate(() => (window as ProbeWindow).__mapMaker!.getHistoryDepth());
}

export function selection(page: Page): Promise<{ type: string; id: string } | null> {
  return page.evaluate(() => (window as ProbeWindow).__mapMaker!.getSelection());
}

export function problemCodes(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as ProbeWindow).__mapMaker!.getProblems().map((p) => p.code));
}

/**
 * Where a world point is on screen, for the first fit of the 800 by 600 work
 * area: the page fits it with a margin of 24 px, centred. The point is in page
 * coordinates, the way the mouse and the touch screen want it. The editor
 * reads pointer positions from the border box, so the border box is used.
 */
export async function worldToPage(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = await page.evaluate(() => {
    const c = document.getElementById("editor-canvas")!;
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, width: c.clientWidth, height: c.clientHeight };
  });
  const zoom = Math.min((box.width - 48) / 800, (box.height - 48) / 600);
  return {
    x: box.left + box.width / 2 + (x - 400) * zoom,
    y: box.top + box.height / 2 + (y - 300) * zoom,
  };
}

/** Clicks the Save button and returns the downloaded text. */
export async function saveText(page: Page): Promise<string> {
  const download = page.waitForEvent("download");
  await page.click("#btn-save");
  const file = await download;
  const path = await file.path();
  return readFileSync(path, "utf8");
}

/** Chooses a file in the Open file chooser. */
export async function openFile(
  page: Page,
  file: string | { name: string; mimeType: string; buffer: Buffer },
): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await page.click("#btn-open");
  await (await chooser).setFiles(file);
}

/** True when the Engine loads the text with no error. */
export function engineAccepts(text: string): { ok: boolean; errors: string[] } {
  const result = new Engine().loadMap(text);
  if ("errors" in result) return { ok: false, errors: result.errors.map((e) => e.message) };
  return { ok: true, errors: [] };
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/**
 * Counts canvas pixels within `tolerance` of a colour (each channel). The
 * canvas is the editor's unless `canvasId` names another one.
 */
export function countPixels(
  page: Page,
  colour: Rgb,
  tolerance: number,
  canvasId = "editor-canvas",
): Promise<number> {
  return page.evaluate(
    ({ colour: c, tolerance: t, canvasId: id }) => {
      const canvas = document.getElementById(id) as HTMLCanvasElement;
      const ctx = canvas.getContext("2d");
      if (ctx === null) return -1;
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (
          Math.abs(data[i]! - c.r) <= t &&
          Math.abs(data[i + 1]! - c.g) <= t &&
          Math.abs(data[i + 2]! - c.b) <= t
        ) {
          n += 1;
        }
      }
      return n;
    },
    { colour, tolerance, canvasId },
  );
}

/** What the Try_It panel reports through the test probe. */
export function tryData(page: Page): Promise<{
  start: unknown;
  destination: unknown;
  routeLength: number | null;
  rerouteCount: number;
  noWay: string | null;
  view: string;
  viewShown: boolean;
}> {
  return page.evaluate(() => (window as ProbeWindow).__mapMaker!.getTry());
}

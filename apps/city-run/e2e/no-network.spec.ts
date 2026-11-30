import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { ProbeState, TestProbe } from "../src/test-probe";
import { collectProblems } from "./helpers";

type ProbeWindow = Window & { __cityRun?: TestProbe; __netCalls?: string[] };

function state(page: Page): Promise<ProbeState> {
  return page.evaluate(() => (window as ProbeWindow).__cityRun!.getState());
}

/** A fixed wait with the page's own timer (the legitimate way to wait a set time). */
function wait(page: Page, ms: number): Promise<unknown> {
  return page.evaluate((t) => new Promise((resolve) => setTimeout(resolve, t)), ms);
}

function netCalls(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as ProbeWindow).__netCalls ?? []);
}

test("no request of any kind is made after load, during ten seconds of play", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const problems = collectProblems(page);

  // Count every call that could reach the network, before any page script runs.
  await page.addInitScript(() => {
    const w = window as unknown as ProbeWindow & Record<string, unknown>;
    const calls: string[] = [];
    w.__netCalls = calls;

    const origFetch = window.fetch;
    window.fetch = function (...args: Parameters<typeof fetch>) {
      calls.push("fetch");
      return origFetch.apply(this, args);
    };
    const origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (
      this: XMLHttpRequest,
      ...args: unknown[]
    ) {
      calls.push("xhr");
      return (origOpen as (...a: unknown[]) => void).apply(this, args);
    } as typeof XMLHttpRequest.prototype.open;
    const origBeacon = navigator.sendBeacon;
    navigator.sendBeacon = function (...args: Parameters<typeof navigator.sendBeacon>) {
      calls.push("sendBeacon");
      return origBeacon.apply(this, args);
    };
    for (const name of ["WebSocket", "EventSource"] as const) {
      const Orig = w[name] as new (...a: unknown[]) => object;
      w[name] = new Proxy(Orig, {
        construct(target, args) {
          calls.push(name);
          return Reflect.construct(target, args);
        },
      });
    }
  });

  const requests: { url: string; type: string }[] = [];
  page.on("request", (request) => {
    requests.push({ url: request.url(), type: request.resourceType() });
  });

  await page.goto("/?test&seed=1");
  await page.waitForFunction(() => (window as ProbeWindow).__cityRun !== undefined);
  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe("driving");
  await page.waitForLoadState("networkidle");

  // The settle point.
  const settledCount = requests.length;
  const settledUrls = requests.map((r) => `${r.type} ${r.url}`);
  const settledCalls = await netCalls(page);
  console.log("requests after load:\n" + settledUrls.join("\n"));
  console.log("network API calls after load: " + JSON.stringify(settledCalls));

  expect(settledCount).toBeGreaterThan(0);
  for (const r of requests) {
    expect(r.url.startsWith(origin + "/"), `same origin: ${r.url}`).toBe(true);
    expect(["fetch", "xhr", "websocket", "eventsource", "image", "font", "media"]).not.toContain(
      r.type,
    );
    expect(r.url).not.toMatch(/\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|mp3|ogg|wav|mp4|webm)(\?|$)/i);
  }

  // Ten seconds of play: autopilot, a reroute, the map opened and closed,
  // and a place chosen from the map.
  await page.evaluate(() => (window as ProbeWindow).__cityRun!.setAutopilot(true));
  await wait(page, 2_000);

  const nudged = await page.evaluate(() => (window as ProbeWindow).__cityRun!.nudgeOffRoute());
  expect(nudged).toBe(true);
  await wait(page, 2_000);

  await page.keyboard.press("m");
  await expect
    .poll(() => page.evaluate(() => document.getElementById("map-overlay")!.hidden), {
      timeout: 5_000,
    })
    .toBe(false);
  await wait(page, 1_000);
  await page.keyboard.press("Escape");
  await expect
    .poll(() => page.evaluate(() => document.getElementById("map-overlay")!.hidden), {
      timeout: 5_000,
    })
    .toBe(true);
  await wait(page, 1_000);

  await page.keyboard.press("m");
  await expect
    .poll(() => page.evaluate(() => document.getElementById("map-overlay")!.hidden), {
      timeout: 5_000,
    })
    .toBe(false);
  await page.keyboard.press("]");
  await expect.poll(() => page.locator("#map-live").innerText(), { timeout: 5_000 }).not.toBe("");
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.evaluate(() => document.getElementById("map-overlay")!.hidden), {
      timeout: 5_000,
    })
    .toBe(true);

  // Fill up to ten seconds of play on the new run.
  await wait(page, 4_000);
  expect((await state(page)).phase).not.toBe("none");

  expect(requests.map((r) => `${r.type} ${r.url}`)).toEqual(settledUrls);
  expect(requests.length).toBe(settledCount);
  expect(await netCalls(page)).toEqual(settledCalls);
  expect(problems.failedRequests).toEqual([]);
  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
});

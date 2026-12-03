import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The real dist-site/ (made by `npm run build:site` at the repository root) is served under
// a prefix two folders deep. Every page must load with no failed request and no uncaught error,
// and the three Hero buttons must lead to the right page. Nothing outside the prefix is served,
// so a link or asset that climbs out of the site folder shows up as a 404 here.

const DIST = resolve(fileURLToPath(new URL("../../dist-site", import.meta.url)));
const PREFIX = "/some/sub/path/";

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

let server: Server;
let origin = "";

function respond(url: string, method: string): { status: number; headers: Record<string, string>; body?: Buffer } {
  const pathname = decodeURIComponent(new URL(url, "http://x").pathname);
  if (!pathname.startsWith(PREFIX)) {
    if (pathname + "/" === PREFIX) return { status: 301, headers: { Location: PREFIX } };
    return { status: 404, headers: { "Content-Type": "text/plain" }, body: Buffer.from("Not found") };
  }
  const relative = normalize(pathname.slice(PREFIX.length));
  const file = resolve(join(DIST, relative));
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    return { status: 404, headers: { "Content-Type": "text/plain" }, body: Buffer.from("Not found") };
  }
  let target = file;
  if (existsSync(target) && statSync(target).isDirectory()) {
    if (!pathname.endsWith("/")) return { status: 301, headers: { Location: pathname + "/" } };
    target = join(target, "index.html");
  }
  if (!existsSync(target) || !statSync(target).isFile()) {
    return { status: 404, headers: { "Content-Type": "text/plain" }, body: Buffer.from("Not found") };
  }
  const body = readFileSync(target);
  return {
    status: 200,
    headers: {
      "Content-Type": CONTENT_TYPES[extname(target).toLowerCase()] ?? "application/octet-stream",
      "Content-Length": String(body.length),
    },
    body: method === "HEAD" ? undefined : body,
  };
}

test.beforeAll(async () => {
  if (!existsSync(join(DIST, "index.html"))) {
    throw new Error(
      `dist-site/index.html is missing (looked in ${DIST}). Run "npm run build:site" at the repository root first.`,
    );
  }
  server = createServer((req, res) => {
    const out = respond(req.url ?? "/", req.method ?? "GET");
    res.writeHead(out.status, out.headers);
    res.end(out.body);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise<void>((done) => server.close(() => done()));
});

interface Problems {
  failed: string[];
  errors: string[];
  clear(): void;
}

function watch(page: Page): Problems {
  const problems: Problems = {
    failed: [],
    errors: [],
    clear() {
      problems.failed.length = 0;
      problems.errors.length = 0;
    },
  };
  page.on("response", (response) => {
    if (response.status() >= 400) problems.failed.push(`${response.status()} ${response.url()}`);
  });
  page.on("requestfailed", async (request) => {
    // Chromium reports the page's own HEAD check (main.ts) as aborted when the page then
    // navigates away, even though the server answered it. Only that case is not a failure:
    // a navigation-aborted request that already got an answer below 400 (the answer itself
    // is checked by the "response" listener above).
    const answered = await request.response();
    if (
      request.failure()?.errorText === "net::ERR_ABORTED" &&
      request.method() === "HEAD" &&
      request.resourceType() === "fetch" &&
      answered !== null &&
      answered.status() < 400
    ) {
      return;
    }
    problems.failed.push(
      `${request.failure()?.errorText ?? "failed"} ${request.method()} ${request.resourceType()} ${request.url()}`,
    );
  });
  page.on("pageerror", (error) => problems.errors.push(error.message));
  return problems;
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("load");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(750);
}

const PAGES = [
  { name: "landing page", path: "" },
  { name: "City Run", path: "city-run/" },
  { name: "Room Finder", path: "room-finder/" },
  { name: "maker", path: "maker/" },
];

for (const entry of PAGES) {
  test(`${entry.name} loads under a sub-path with no failed request and no page error`, async ({ page }) => {
    const problems = watch(page);
    const response = await page.goto(`${origin}${PREFIX}${entry.path}`);
    expect(response?.status()).toBe(200);
    await settle(page);
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });
}

const BUTTONS = [
  { label: "Play City Run", path: "city-run/?map=harbour" },
  { label: "Find a room", path: "room-finder/" },
  { label: "Draw your own map", path: "maker/" },
];

for (const button of BUTTONS) {
  test(`the "${button.label}" button leads to ${button.path} under a sub-path`, async ({ page }) => {
    const problems = watch(page);
    await page.goto(`${origin}${PREFIX}`);
    await settle(page);
    problems.clear();
    const link = page.getByRole("link", { name: button.label });
    await expect(link).toHaveAttribute("href", `./${button.path}`);
    await link.click();
    // A function, not a pattern: "?" in a pattern matches any one character.
    await page.waitForURL((url) => url.href === `${origin}${PREFIX}${button.path}`);
    await settle(page);
    expect(page.url()).toBe(`${origin}${PREFIX}${button.path}`);
    expect(await page.title()).not.toBe("");
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });
}

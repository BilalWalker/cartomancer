// Entry point. With frame-loop.ts, the only file that reads the real clock
// and the browser globals; everything else gets them injected.
import { Engine } from "@kit/index.js";

import cityText from "../maps/city.map.json?raw";
import { createPage } from "./page.js";
import { seedFromQuery } from "./seed.js";

if (typeof document !== "undefined") {
  const seed = seedFromQuery(window.location.search, Date.now() % 2147483647);
  createPage({
    engine: new Engine(),
    cityText,
    seed,
    doc: document,
    win: window,
    requestFrame: (callback) => window.requestAnimationFrame(() => callback()),
    cancelFrame: (handle) => window.cancelAnimationFrame(handle),
    now: () => performance.now(),
  }).start();
}

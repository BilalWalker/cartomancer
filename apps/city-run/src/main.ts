// Entry point. With frame-loop.ts, the only file that reads the real clock
// and the browser globals; everything else gets them injected.
import { Engine } from "@kit/index.js";

import cityText from "../maps/city.map.json?raw";
import { createPage } from "./page.js";
import { seedFromQuery } from "./seed.js";
import { installTestProbe } from "./test-probe.js";
import { applyTheme } from "./theme.js";
import { DISTANCE_UNIT_LABEL } from "./voice.js";

if (typeof document !== "undefined") {
  applyTheme(document.documentElement);
  const seed = seedFromQuery(window.location.search, Date.now() % 2147483647);
  const page = createPage({
    engine: new Engine({ distanceUnitLabel: DISTANCE_UNIT_LABEL }),
    cityText,
    seed,
    doc: document,
    win: window,
    requestFrame: (callback) => window.requestAnimationFrame(() => callback()),
    cancelFrame: (handle) => window.cancelAnimationFrame(handle),
    now: () => performance.now(),
  });
  installTestProbe(window as { __cityRun?: unknown }, page, window.location.search);
  page.start();
}

// Entry point. With frame-loop.ts, the only file that reads the real clock
// and the browser globals; everything else gets them injected. The one
// exception is ground-picture.ts, which uses the browser's Image and canvas
// classes to decode the ground picture before the page starts.
import { Engine } from "@kit/index.js";

import groundSvg from "../assets/city-ground.svg?raw";
import cityText from "../maps/city.map.json?raw";
import { landEdge } from "./ground-art.js";
import { loadGroundPicture } from "./ground-picture.js";
import { createPage } from "./page.js";
import { seedFromQuery } from "./seed.js";
import { installTestProbe } from "./test-probe.js";
import { applyTheme } from "./theme.js";
import { DISTANCE_UNIT_LABEL } from "./voice.js";

if (typeof document !== "undefined") {
  applyTheme(document.documentElement);
  const seed = seedFromQuery(window.location.search, Date.now() % 2147483647);
  void loadGroundPicture(groundSvg).then((images) => {
    const page = createPage({
      engine: new Engine({ distanceUnitLabel: DISTANCE_UNIT_LABEL }),
      cityText,
      seed,
      images,
      land: landEdge(),
      doc: document,
      win: window,
      requestFrame: (callback) => window.requestAnimationFrame(() => callback()),
      cancelFrame: (handle) => window.cancelAnimationFrame(handle),
      now: () => performance.now(),
    });
    installTestProbe(window as { __cityRun?: unknown }, page, window.location.search);
    page.start();
  });
}

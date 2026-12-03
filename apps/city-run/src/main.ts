// Entry point. With frame-loop.ts, the only file that reads the real clock
// and the browser globals; everything else gets them injected. The one
// exception is ground-picture.ts, which uses the browser's Image and canvas
// classes to decode the ground picture before the page starts.
import { Engine } from "@kit/index.js";

import { loadGroundPicture } from "./ground-picture.js";
import { MAP_CHOICES, mapFromQuery, searchWithMap } from "./map-choice.js";
import { loadMapSource } from "./map-source.js";
import { createPage } from "./page.js";
import { seedFromQuery } from "./seed.js";
import { installTestProbe } from "./test-probe.js";
import { applyTheme } from "./theme.js";
import { DISTANCE_UNIT_LABEL } from "./voice.js";

/** Fills the map chooser and reloads the page with the chosen map. */
function bindMapChooser(current: string): void {
  const chooser = document.getElementById("map-choice");
  if (!(chooser instanceof HTMLSelectElement)) return;
  for (const choice of MAP_CHOICES) {
    const option = document.createElement("option");
    option.value = choice.id;
    option.textContent = choice.name;
    option.selected = choice.id === current;
    chooser.append(option);
  }
  chooser.addEventListener("change", () => {
    window.location.search = searchWithMap(window.location.search, chooser.value);
  });
}

async function start(): Promise<void> {
  applyTheme(document.documentElement);
  const seed = seedFromQuery(window.location.search, Date.now() % 2147483647);
  const mapId = mapFromQuery(window.location.search);
  bindMapChooser(mapId);
  const source = await loadMapSource(mapId);
  const images = source.ground === undefined ? {} : await loadGroundPicture(source.ground.svg, source.ground.picture);
  const page = createPage({
    engine: new Engine({ distanceUnitLabel: DISTANCE_UNIT_LABEL }),
    cityText: source.mapText,
    seed,
    images,
    land: source.land,
    ...(source.otherLands === undefined ? {} : { otherLands: source.otherLands }),
    ...(source.blockDetail === undefined ? {} : { blockDetail: source.blockDetail }),
    doc: document,
    win: window,
    requestFrame: (callback) => window.requestAnimationFrame(() => callback()),
    cancelFrame: (handle) => window.cancelAnimationFrame(handle),
    now: () => performance.now(),
  });
  installTestProbe(window as { __cityRun?: unknown }, page, window.location.search);
  page.start();
}

if (typeof document !== "undefined") void start();

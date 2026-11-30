// Entry point. With frame-loop.ts, the only file that reads the real clock
// and the browser globals; everything else gets them injected.
import clinicText from "../maps/clinic.map.json?raw";
import floorPlanUrl from "../assets/clinic-floor-plan.svg?url";
import { createFrameLoop } from "./frame-loop.js";
import { mountFloorView } from "./floor-view.js";
import { Game } from "./game.js";
import { WORLD_HEIGHT, WORLD_WIDTH } from "./map/clinic-layout.js";
import { decodePicture } from "./picture.js";
import { fillShell, showPageError } from "./page-shell.js";
import "./styles.css";
import { applyTheme } from "./theme.js";

if (typeof document !== "undefined") {
  applyTheme(document.documentElement);
  fillShell(document);
  const game = new Game({ mapText: clinicText });
  const started = game.start();
  if (!started.ok) {
    showPageError(document, started.message);
  } else {
    const canvas = document.getElementById("map-canvas") as HTMLCanvasElement;
    const container = document.getElementById("map-container") as HTMLElement;
    const liveRegion = document.getElementById("live-region") as HTMLElement;
    const engine = game.getEngine();
    if (engine !== undefined) {
      void mountFloorView({
        engine,
        canvas,
        liveRegion,
        loadPicture: () => decodePicture(floorPlanUrl, WORLD_WIDTH, WORLD_HEIGHT),
        show: (text) => showPageError(document, text),
        watchResize: (callback) => new ResizeObserver(() => callback()).observe(container),
      });
    }
    // Later tasks feed the position here.
    createFrameLoop({
      requestFrame: (callback) => window.requestAnimationFrame(() => callback()),
      cancelFrame: (handle) => window.cancelAnimationFrame(handle),
      now: () => performance.now(),
      onFrame: () => {},
    }).start();
  }
}

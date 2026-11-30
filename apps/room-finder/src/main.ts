// Entry point. With frame-loop.ts, the only file that reads the real clock
// and the browser globals; everything else gets them injected.
import clinicText from "../maps/clinic.map.json?raw";
import floorPlanUrl from "../assets/clinic-floor-plan.svg?url";
import type { ChooserDocument, ChooserNode } from "./chooser/chooser-view.js";
import { wireChoosing } from "./choosing-page.js";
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
  const started = game.start(performance.now());
  if (!started.ok) {
    showPageError(document, started.message);
  } else {
    const canvas = document.getElementById("map-canvas") as HTMLCanvasElement;
    const container = document.getElementById("map-container") as HTMLElement;
    const liveRegion = document.getElementById("live-region") as HTMLElement;
    const engine = game.getEngine();
    const choosing = wireChoosing({
      // Real elements fit the small Chooser node shape; the cast says so.
      doc: document as unknown as ChooserDocument,
      game,
      choosers: document.getElementById("choosers") as unknown as ChooserNode,
      stepList: document.getElementById("step-list") as unknown as ChooserNode,
      liveRegion,
      nowMs: () => performance.now(),
    });
    if (engine !== undefined) {
      void mountFloorView({
        onSelect: choosing.onSelect,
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

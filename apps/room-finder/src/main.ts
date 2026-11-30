// Entry point. With frame-loop.ts, the only file that reads the real clock
// and the browser globals; everything else gets them injected.
import clinicText from "../maps/clinic.map.json?raw";
import { createFrameLoop } from "./frame-loop.js";
import { Game } from "./game.js";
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
    // Later tasks draw the floor plan and feed the position here.
    createFrameLoop({
      requestFrame: (callback) => window.requestAnimationFrame(() => callback()),
      cancelFrame: (handle) => window.cancelAnimationFrame(handle),
      now: () => performance.now(),
      onFrame: () => {},
    }).start();
  }
}

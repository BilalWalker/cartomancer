import { createHeroEngine } from "../core/hero-engine.js";
import { pageVoice } from "../core/page-voice.js";
import { paletteVariables } from "../core/palette-vars.js";
import { GUIDANCE_LINE_ID, HERO_CANVAS_ID, HERO_ERROR_ID, HERO_LIVE_ID } from "../core/shell.js";
import { createFrameLoop } from "./frame-loop.js";
import { mountHero } from "./hero.js";
import { gateHero, watchHeroResize } from "./hero-gating.js";
import { createLiveRegion } from "./live-region.js";
import { createPlayButton, wirePlayButton } from "./play-button.js";
import { createHeroProbe, installHeroProbe } from "./test-probe.js";
import { createVisibilityGate } from "./visibility-gate.js";

/** Sets every palette colour as a CSS custom property on the page root. */
function applyPalette(root: HTMLElement): void {
  for (const [name, value] of Object.entries(paletteVariables())) {
    root.style.setProperty(name, value);
  }
}

/**
 * A button opens its page when the page exists. When the server answers
 * that the page is missing, the Guidance_Line says so. When the check cannot
 * run at all (for example a page opened from a folder), the link works as an
 * ordinary link.
 */
function wireButtons(doc: Document): void {
  const line = doc.getElementById(GUIDANCE_LINE_ID);
  const links = Array.from(doc.querySelectorAll<HTMLAnchorElement>("a.button"));
  for (const link of links) {
    link.addEventListener("click", (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const href = link.href;
      const label = link.textContent ?? "";
      fetch(href, { method: "HEAD" })
        .then((response) => {
          if (response.ok) {
            window.location.assign(href);
          } else if (line) {
            line.textContent = pageVoice.missingDestination(label);
          }
        })
        .catch(() => {
          window.location.assign(href);
        });
    });
  }
}

/** Mounts the live Hero map. The Hero shows its own errors and never stops the page. */
function startHero(doc: Document, reducedMotion: boolean): void {
  const canvas = doc.getElementById(HERO_CANVAS_ID);
  const errorSlot = doc.getElementById(HERO_ERROR_ID);
  if (!(canvas instanceof HTMLCanvasElement) || errorSlot === null) return;
  const line = doc.getElementById(GUIDANCE_LINE_ID);
  const announceRegion = createLiveRegion(doc, HERO_LIVE_ID);
  canvas.insertAdjacentElement("afterend", announceRegion);
  const engine = createHeroEngine();
  const hero = mountHero({
    engine,
    canvas,
    errorSlot,
    announceRegion,
    guidanceLine: line ?? undefined,
    reducedMotion,
  });
  if (hero.isStill()) {
    const button = createPlayButton(doc, pageVoice.heroPlayLabel());
    canvas.insertAdjacentElement("beforebegin", button);
    wirePlayButton(button, () => {
      hero.play();
      canvas.focus();
    });
  }
  installHeroProbe(window as { __test?: unknown }, window.location.search, () =>
    createHeroProbe({ hero, engine, canvas }),
  );
  const loop = createFrameLoop({ onFrame: (dtMs, nowMs) => hero.frame(nowMs, dtMs) });
  const gate = createVisibilityGate(canvas);
  gateHero(hero, loop, gate, doc.visibilityState === "visible");
  if (typeof ResizeObserver === "function") {
    watchHeroResize(canvas, hero, (callback) => new ResizeObserver(callback));
  }
}

/** Read once, when the page starts. */
const reducedMotion =
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

applyPalette(document.documentElement);
wireButtons(document);
startHero(document, reducedMotion);

import type { Engine, ImageLookup } from "@kit/index.js";
import groundSvg from "../../../apps/city-run/assets/city-ground.svg?raw";
import { CITY_PICTURE } from "../../../apps/city-run/src/ground-art.js";
import { loadGroundPicture } from "../../../apps/city-run/src/ground-picture.js";
import { announceThrottled } from "../core/announce-throttle.js";
import { createHeroEngine } from "../core/hero-engine.js";
import { hintRules } from "../core/hero-zoom.js";
import type { PointerKinds } from "../core/hero-zoom.js";
import { pageVoice } from "../core/page-voice.js";
import { paletteVariables } from "../core/palette-vars.js";
import {
  GUIDANCE_LINE_ID,
  HERO_CANVAS_ID,
  HERO_ERROR_ID,
  HERO_HINT_ID,
  HERO_ID,
  HERO_LIVE_ID,
  SKIP_TARGET_ID,
  THREE_VIEWS_ID,
  ZOOM_IN_ID,
  ZOOM_OUT_ID,
} from "../core/shell.js";
import { mountBlockTheRoad } from "./block-the-road.js";
import { createFrameLoop } from "./frame-loop.js";
import { HERO_MAP_TEXT, mountHero } from "./hero.js";
import type { HeroHandle } from "./hero.js";
import { gateHero, watchHeroResize } from "./hero-gating.js";
import { createHeroZoom } from "./hero-zoom.js";
import type { GuardTarget, HeroZoom } from "./hero-zoom.js";
import { createLiveRegion } from "./live-region.js";
import { createPlayButton, wirePlayButton } from "./play-button.js";
import { createSimOwnership } from "./sim-ownership.js";
import { mountThreeViews } from "./three-views.js";
import type { ThreeViews } from "./three-views.js";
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

/** True when the media query matches. Every media query of the page is read through this, once, at start. */
function mediaMatches(query: string): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

/** Whether the device has a fine or a coarse pointer. */
function readPointerKinds(): PointerKinds {
  return { fine: mediaMatches("(any-pointer: fine)"), coarse: mediaMatches("(any-pointer: coarse)") };
}

/** The wheel, touch and zoom-button controls of the Hero (see hero-zoom.ts). */
function createHeroControls(doc: Document, canvas: HTMLCanvasElement, announceRegion: HTMLElement): HeroZoom {
  const section = doc.getElementById(HERO_ID) ?? canvas.parentElement ?? canvas;
  const zoomIn = doc.getElementById(ZOOM_IN_ID);
  const zoomOut = doc.getElementById(ZOOM_OUT_ID);
  return createHeroZoom({
    section: section as unknown as GuardTarget,
    buttons: zoomIn !== null && zoomOut !== null ? { zoomIn, zoomOut } : undefined,
    hint: doc.getElementById(HERO_HINT_ID) ?? undefined,
    rules: hintRules(readPointerKinds()),
    announce: (text) => announceThrottled(announceRegion, text, performance.now()),
    schedule: (ms, fn) => {
      window.setTimeout(fn, ms);
    },
  });
}

/** Mounts the live Hero map. The Hero shows its own errors and never stops the page. */
function startHero(
  doc: Document,
  reducedMotion: boolean,
  images: ImageLookup,
): { hero: HeroHandle; engine: Engine } | undefined {
  const canvas = doc.getElementById(HERO_CANVAS_ID);
  const errorSlot = doc.getElementById(HERO_ERROR_ID);
  if (!(canvas instanceof HTMLCanvasElement) || errorSlot === null) return undefined;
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
    zoom: createHeroControls(doc, canvas, announceRegion),
    images,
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
  // One real frame loop, two claims (see sim-ownership.ts). It runs while the Hero OR the
  // three views Section is visible. While the Hero is off screen but the three views are
  // visible, `hero.simulate` advances the vehicle with the Hero's own view still destroyed.
  const threeViewsSection = doc.getElementById(THREE_VIEWS_ID);
  let threeViews: ThreeViews | undefined;
  const loop = createFrameLoop({
    onFrame: (dtMs, nowMs) => {
      if (ownership.heroActive()) hero.frame(nowMs, dtMs);
      else hero.simulate(nowMs, dtMs);
      threeViews?.frame();
    },
  });
  const ownership = createSimOwnership(loop);
  const gate = createVisibilityGate(canvas);
  gateHero(hero, ownership.hero, gate, doc.visibilityState === "visible");
  if (threeViewsSection !== null) {
    threeViews = mountThreeViews(doc, threeViewsSection, {
      engine,
      hero,
      images,
      gate: createVisibilityGate(threeViewsSection),
      loop: ownership.views,
    });
  }
  if (typeof ResizeObserver === "function") {
    watchHeroResize(canvas, hero, (callback) => new ResizeObserver(callback));
  }
  return { hero, engine };
}

/** How often a held-back announcement of the Block the road Section is checked. */
const ANNOUNCE_FLUSH_MS = 500;

/**
 * Fills the Block the road Section. The Hero's frame loop stops while the Hero is off screen,
 * where this button usually is, so a timer here writes announcements the throttle held back.
 */
function startBlockTheRoad(doc: Document, started: { hero: HeroHandle; engine: Engine } | undefined): void {
  const section = doc.getElementById(SKIP_TARGET_ID);
  if (started === undefined || section === null) return;
  const block = mountBlockTheRoad(doc, section, {
    engine: started.engine,
    hero: started.hero,
    originalText: HERO_MAP_TEXT,
    now: () => performance.now(),
  });
  window.setInterval(() => block.flush(performance.now()), ANNOUNCE_FLUSH_MS);
}

/** Read once, when the page starts. */
const reducedMotion = mediaMatches("(prefers-reduced-motion: reduce)");

applyPalette(document.documentElement);
wireButtons(document);
// The City Run map's ground (land, beach, lawns) is a picture; the views are mounted once it is
// decoded, so the first frame already shows the land. Without it they draw the streets alone.
void loadGroundPicture(groundSvg, CITY_PICTURE).then((images) => {
  startBlockTheRoad(document, startHero(document, reducedMotion, images));
});

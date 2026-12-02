import type { PageVoice } from "./page-voice.js";

/** The id of the section the skip link moves focus to. */
export const SKIP_TARGET_ID = "block-the-road";

/** Ids of the Sections held by `main`, in page order. */
export const HERO_ID = "hero";
export const THREE_VIEWS_ID = "three-views";

/** Id of the line directly below the headline. */
export const GUIDANCE_LINE_ID = "guidance-line";

/** Ids of the Hero canvas and of the slot that shows its load or view error. */
export const HERO_CANVAS_ID = "hero-canvas";
export const HERO_ERROR_ID = "hero-error";

/** Ids of the two Zoom_Buttons and of the slot of the Wheel_Hint and the Touch_Hint. */
export const ZOOM_IN_ID = "hero-zoom-in";
export const ZOOM_OUT_ID = "hero-zoom-out";
export const HERO_HINT_ID = "hero-hint";

/** Id of the polite live region the Hero announces into (created by main.ts). */
export const HERO_LIVE_ID = "hero-live";

/** Relative targets of the three buttons. No leading slash, no scheme. */
export const BUTTON_TARGETS = {
  play: "./city-run/",
  room: "./room-finder/",
  draw: "./maker/",
} as const;

export interface ShellButton {
  key: keyof typeof BUTTON_TARGETS;
  href: string;
  label: string;
}

/** The three buttons, in the order the page shows them. */
export function shellButtons(voice: PageVoice): ShellButton[] {
  return [
    { key: "play", href: BUTTON_TARGETS.play, label: voice.playButtonLabel() },
    { key: "room", href: BUTTON_TARGETS.room, label: voice.roomButtonLabel() },
    { key: "draw", href: BUTTON_TARGETS.draw, label: voice.drawButtonLabel() },
  ];
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * The body of the page as HTML, every visible text taken from the Page_Voice.
 * Vite writes it into index.html at the `<!--shell-->` marker (see
 * scripts/shell-plugin.ts), so the built page shows this text without script.
 */
export function renderShell(voice: PageVoice): string {
  const buttons = shellButtons(voice)
    .map((b) => `<a class="button" data-button="${b.key}" href="${b.href}">${escapeHtml(b.label)}</a>`)
    .join("");
  return [
    `<a class="skip-link" href="#${SKIP_TARGET_ID}">${escapeHtml(voice.skipLinkLabel())}</a>`,
    `<header class="site-header">${escapeHtml(voice.siteName())}</header>`,
    `<main>`,
    `<section id="${HERO_ID}" class="hero">`,
    `<canvas id="${HERO_CANVAS_ID}" class="hero-canvas" tabindex="0" aria-label="${escapeHtml(voice.heroCanvasLabel())}"></canvas>`,
    `<div class="zoom-controls">`,
    `<button type="button" id="${ZOOM_IN_ID}" class="zoom-button" aria-label="${escapeHtml(voice.zoomInLabel())}">${escapeHtml(voice.zoomInSymbol())}</button>`,
    `<button type="button" id="${ZOOM_OUT_ID}" class="zoom-button" aria-label="${escapeHtml(voice.zoomOutLabel())}">${escapeHtml(voice.zoomOutSymbol())}</button>`,
    `</div>`,
    `<p id="${HERO_HINT_ID}" class="wheel-hint" aria-hidden="true" hidden></p>`,
    `<p id="${HERO_ERROR_ID}" class="hero-error" role="alert" hidden></p>`,
    `<div class="hero-band">`,
    `<div class="band-inner">`,
    `<h1>${escapeHtml(voice.heroHeadline())}</h1>`,
    `<p id="${GUIDANCE_LINE_ID}" class="guidance"></p>`,
    `<p class="lead">${escapeHtml(voice.heroSentence())}</p>`,
    `<div class="actions">${buttons}</div>`,
    `</div>`,
    `</div>`,
    `</section>`,
    `<section id="${SKIP_TARGET_ID}" tabindex="-1"></section>`,
    `<section id="${THREE_VIEWS_ID}"></section>`,
    `</main>`,
  ].join("");
}

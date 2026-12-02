import type { PageVoice } from "./page-voice.js";

/** The id of the section the skip link moves focus to. */
export const SKIP_TARGET_ID = "block-the-road";

/** Id of the line directly below the headline. */
export const GUIDANCE_LINE_ID = "guidance-line";

/** Relative targets of the three buttons. No leading slash, no scheme. */
export const BUTTON_TARGETS = {
  play: "../city-run/",
  room: "../room-finder/",
  draw: "../maker/",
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
    `<header class="band">`,
    `<div class="band-inner">`,
    `<h1>${escapeHtml(voice.heroHeadline())}</h1>`,
    `<p id="${GUIDANCE_LINE_ID}" class="guidance" role="status" aria-live="polite"></p>`,
    `<p class="lead">${escapeHtml(voice.heroSentence())}</p>`,
    `<div class="actions">${buttons}</div>`,
    `</div>`,
    `</header>`,
    `<main>`,
    `<section id="${SKIP_TARGET_ID}" tabindex="-1"></section>`,
    `</main>`,
  ].join("");
}

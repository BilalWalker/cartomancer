import type { BoxKey, CardKey, MapKey, PageVoice } from "./page-voice.js";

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

/** Id of the Click_Hint: the line that says a place on the map can be clicked (Requirement 3.19). */
export const CLICK_HINT_ID = "hero-click-hint";

/** Id of the polite live region the Hero announces into (created by main.ts). */
export const HERO_LIVE_ID = "hero-live";

/** Where City Run lives, relative to the landing page. */
export const CITY_RUN_PATH = "./city-run/";

/**
 * The repository of the kit. The one address of the page with a scheme
 * (Requirement 16.2 as amended, owner decision 4). The page loads nothing from it.
 */
export const REPOSITORY_URL = "https://github.com/BilalWalker/cartomancer";

/** The map the "Play" button opens: the harbour city, a full town with a coast and bridges. */
export const PLAY_MAP_ID = "harbour";

/** Relative targets of the three buttons. No leading slash, no scheme. */
export const BUTTON_TARGETS = {
  play: `${CITY_RUN_PATH}?map=${PLAY_MAP_ID}`,
  room: "./room-finder/",
  draw: "./maker/",
} as const;

export interface ShellButton {
  key: keyof typeof BUTTON_TARGETS;
  href: string;
  label: string;
}

/** Ids of the Sections below the three views. */
export const MAPS_ID = "five-maps";
export const CARDS_ID = "built-on-the-kit";
export const BOX_ID = "in-the-box";

/** The five maps of City Run, in the order the page shows them: the key, and the map's id in the address. */
export const MAP_CARDS: readonly { key: MapKey; mapId: string }[] = [
  { key: "town", mapId: "town" },
  { key: "harbour", mapId: "harbour" },
  { key: "twin", mapId: "twin" },
  { key: "country", mapId: "country" },
  { key: "kingsmere", mapId: "kingsmere" },
];

/** The three things built on the kit: the key, where its card leads and its picture. */
export const TOOL_CARDS: readonly { key: CardKey; target: keyof typeof BUTTON_TARGETS; picture: string }[] = [
  { key: "cityRun", target: "play", picture: "tool-city-run" },
  { key: "roomFinder", target: "room", picture: "tool-room-finder" },
  { key: "maker", target: "draw", picture: "tool-maker" },
];

/** What is in the box, in the order the page lists it. */
export const BOX_ITEMS: readonly BoxKey[] = ["engine", "views", "maker", "generators", "agent"];

/** Where the pictures of the page are, and the size in pixels of a map picture and of a tool picture. */
export const PICTURE_FOLDER = "./pictures/";
export const MAP_PICTURE_SIZE = { width: 696, height: 360 } as const;
export const TOOL_PICTURE_SIZE = { width: 768, height: 397 } as const;

function picture(name: string, alt: string, size: { width: number; height: number }): string {
  return `<img class="card-picture" src="${PICTURE_FOLDER}${name}.jpg" alt="${escapeHtml(alt)}" width="${size.width}" height="${size.height}" loading="lazy" decoding="async" />`;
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
  const maps = MAP_CARDS.map(
    (card) =>
      `<li class="card"><a class="card-link" data-map="${card.mapId}" href="${CITY_RUN_PATH}?map=${card.mapId}">` +
      picture(`map-${card.mapId}`, voice.mapAlt(card.key), MAP_PICTURE_SIZE) +
      `<span class="card-name">${escapeHtml(voice.mapName(card.key))}</span></a>` +
      `<p class="card-text">${escapeHtml(voice.mapSentence(card.key))}</p>` +
      `<p class="card-action">${escapeHtml(voice.mapAction())}</p></li>`,
  ).join("");
  const tools = TOOL_CARDS.map(
    (card) =>
      `<li class="card"><a class="card-link" data-card="${card.key}" href="${BUTTON_TARGETS[card.target]}">` +
      picture(card.picture, voice.cardAlt(card.key), TOOL_PICTURE_SIZE) +
      `<span class="card-name">${escapeHtml(voice.cardName(card.key))}</span></a>` +
      `<p class="card-text">${escapeHtml(voice.cardSentence(card.key))}</p></li>`,
  ).join("");
  const box = BOX_ITEMS.map(
    (item) => `<div class="box-item"><dt>${escapeHtml(voice.boxName(item))}</dt><dd>${escapeHtml(voice.boxSentence(item))}</dd></div>`,
  ).join("");
  return [
    `<a class="skip-link" href="#${SKIP_TARGET_ID}">${escapeHtml(voice.skipLinkLabel())}</a>`,
    `<header class="site-header">`,
    `<span class="site-name"><span class="site-mark" aria-hidden="true"></span>${escapeHtml(voice.siteName())}</span>`,
    `<nav class="site-nav" aria-label="${escapeHtml(voice.navLabel())}">`,
    `<a href="#${MAPS_ID}">${escapeHtml(voice.navMaps())}</a>`,
    `<a href="#${CARDS_ID}">${escapeHtml(voice.navCards())}</a>`,
    `<a href="#${BOX_ID}">${escapeHtml(voice.navBox())}</a>`,
    `</nav>`,
    `</header>`,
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
    `<p id="${CLICK_HINT_ID}" class="click-hint">${escapeHtml(voice.clickHint())}</p>`,
    `<p class="lead">${escapeHtml(voice.heroSentence())}</p>`,
    `<div class="actions">${buttons}</div>`,
    `</div>`,
    `</div>`,
    `</section>`,
    `<section id="${SKIP_TARGET_ID}" tabindex="-1"></section>`,
    `<section id="${THREE_VIEWS_ID}"></section>`,
    `<section id="${MAPS_ID}">`,
    `<h2>${escapeHtml(voice.mapsHeading())}</h2>`,
    `<ul class="card-grid card-grid-maps">${maps}</ul>`,
    `</section>`,
    `<section id="${CARDS_ID}">`,
    `<h2>${escapeHtml(voice.cardsHeading())}</h2>`,
    `<ul class="card-grid card-grid-three">${tools}</ul>`,
    `</section>`,
    `<section id="${BOX_ID}">`,
    `<h2>${escapeHtml(voice.boxHeading())}</h2>`,
    `<dl class="box-list">${box}</dl>`,
    `</section>`,
    `</main>`,
    `<footer class="site-footer"><p>${escapeHtml(voice.footerCredits())}</p>` +
      `<p><a class="repo-link" href="${REPOSITORY_URL}">${escapeHtml(voice.repoLinkText())}</a></p></footer>`,
  ].join("");
}

/**
 * Element ids of index.html. The page, the HUD, the result panel, the
 * views and the map overlay all rely on these names; tests/page.test.ts
 * checks that each one appears exactly once in index.html.
 */
export const ELEMENT_IDS = {
  game: "game",
  mainViewSection: "main-view-section",
  mainView: "main-view",
  minimap: "minimap",
  hud: "hud",
  hudGuidance: "hud-guidance",
  hudDestination: "hud-destination",
  hudDistance: "hud-distance",
  hudTimer: "hud-timer",
  hudSpeed: "hud-speed",
  hudMessage: "hud-message",
  result: "result",
  resultTitle: "result-title",
  resultTime: "result-time",
  resultDistance: "result-distance",
  resultScore: "result-score",
  nextRun: "next-run",
  resultKicker: "result-kicker",
  resultLine: "result-line",
  resultScale: "result-scale",
  resultBarFill: "result-bar-fill",
  resultMap: "result-map",
  controls: "controls",
  mapButton: "map-button",
  touchControlsSlot: "touch-controls-slot",
  help: "help",
  mapOverlay: "map-overlay",
  fullMap: "full-map",
  mapLive: "map-live",
  mapWhole: "map-whole",
  mapClose: "map-close",
} as const;

export type ElementIdKey = keyof typeof ELEMENT_IDS;

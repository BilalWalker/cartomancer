import type { Engine } from "@kit/index.js";
import { noWay, viewNotice } from "../../../apps/city-run/src/voice.js";
import { announceThrottled, flushAnnouncement } from "../core/announce-throttle.js";
import type { TextTarget } from "../core/announce-throttle.js";
import { pageVoice } from "../core/page-voice.js";
import { CLOSED_ROAD_ID, CLOSURE_PLACE_ID, withStreetClosed } from "../core/street-closure.js";
import { createLiveRegion } from "./live-region.js";
import type { ReloadResult } from "./vehicle-sim.js";

/** The part of a button the Section drives. A real `<button>` satisfies it. */
export interface StreetButton {
  textContent: string | null;
  setAttribute(name: string, value: string): void;
  addEventListener(type: "click", listener: () => void): void;
}

/** The part of the Hero the Section uses: one call that reloads the map and keeps the vehicle going. */
export interface StreetHero {
  reloadMap(text: string): ReloadResult;
}

export type StreetEngine = Pick<Engine, "getPlaces" | "getBlockedRoads">;

export interface BlockTheRoadDeps {
  /** The shared Hero_Engine (read only here). */
  engine: StreetEngine;
  hero: StreetHero;
  /** The City_Map text exactly as loaded at the start. Opening the street loads this text again. */
  originalText: string;
  button: StreetButton;
  /** The visible line inside the Section. */
  line: TextTarget & { hidden?: boolean };
  /** The polite live region. */
  announceRegion: TextTarget;
  /** The time for the announcement throttle. main.ts supplies it; this module reads no clock. */
  now(): number;
}

export interface BlockTheRoad {
  /** True while the street is closed. */
  isClosed(): boolean;
  /** The same as a press of the button. */
  toggle(): void;
  /** Writes an announcement the 2-second throttle held back, once its time is over. */
  flush(nowMs: number): void;
}

/** The engine's own notice text for the closed road, or undefined when the engine reports none. */
function closedNotice(engine: StreetEngine): string | undefined {
  const entry = engine.getBlockedRoads().find((blocked) => blocked.roadId === CLOSED_ROAD_ID);
  return entry?.notices[0]?.message;
}

/**
 * The behaviour of the Block the road button. A press loads the map with the street closed (or
 * the original text) into the Hero_Engine at once, through the Hero, and shows one line.
 */
export function createBlockTheRoad(deps: BlockTheRoadDeps): BlockTheRoad {
  let closed = false;

  const placeName = (): string => {
    const place = deps.engine.getPlaces().find((p) => p.id === CLOSURE_PLACE_ID);
    return place?.name ?? CLOSURE_PLACE_ID;
  };

  const render = (): void => {
    const name = placeName();
    deps.button.textContent = closed ? pageVoice.openButtonLabel(name) : pageVoice.closeButtonLabel(name);
    deps.button.setAttribute("aria-pressed", closed ? "true" : "false");
  };

  const show = (text: string): void => {
    deps.line.textContent = text;
    if (deps.line.hidden !== undefined) deps.line.hidden = false;
    announceThrottled(deps.announceRegion, text, deps.now());
  };

  function toggle(): void {
    const closing = !closed;
    const result = deps.hero.reloadMap(closing ? withStreetClosed(deps.originalText) : deps.originalText);
    if (!result.ok) {
      show(result.message);
      return;
    }
    closed = closing;
    render();
    if (result.outcome === "replaced" || result.outcome === "stuck") {
      show(noWay("other", result.message));
    } else if (closing) {
      const message = closedNotice(deps.engine);
      if (message !== undefined) show(viewNotice(message));
    } else {
      show(pageVoice.streetOpen());
    }
  }

  deps.button.addEventListener("click", toggle);
  render();

  return {
    isClosed: () => closed,
    toggle,
    flush: (nowMs) => {
      flushAnnouncement(deps.announceRegion, nowMs);
    },
  };
}

/** Fills the Section: a heading, the button, the visible line and the live region. */
export function mountBlockTheRoad(
  doc: Document,
  section: HTMLElement,
  deps: Pick<BlockTheRoadDeps, "engine" | "hero" | "originalText" | "now">,
): BlockTheRoad {
  const heading = doc.createElement("h2");
  heading.textContent = pageVoice.blockRoadHeading();
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "street-button";
  const line = doc.createElement("p");
  line.className = "street-line";
  line.hidden = true;
  const announceRegion = createLiveRegion(doc);
  section.append(heading, button, line, announceRegion);
  return createBlockTheRoad({ ...deps, button, line, announceRegion });
}

// The HUD: writes the frame summary into the page's text elements. Pure of
// DOM libraries and clock: elements are structural, time is the `dtMs`
// passed to `update`.
import type { NoWayReason } from "@kit/index.js";

import type { FrameSummary } from "../game.js";
import type { NoWayCause } from "../no-way-cause.js";
import { formatDistance, formatSpeed, formatTime } from "../format.js";
import { hudDestination, hudDistanceLeft, hudSpeed, hudTime, noWay, rerouteNotice } from "../voice.js";
import { ELEMENT_IDS } from "./ids.js";

export interface ElementLike {
  textContent: string | null;
  setAttribute?(name: string, value: string): void;
  removeAttribute?(name: string): void;
}

export interface HudElements {
  guidance: ElementLike;
  destination: ElementLike;
  distance: ElementLike;
  timer: ElementLike;
  speed: ElementLike;
  message: ElementLike;
}

export const NOTICE_MS = 4000;

/** Resolve the HUD elements by id; throws a plain Error naming a missing id. */
export function hudElementsFrom(doc: {
  getElementById(id: string): ElementLike | null;
}): HudElements {
  const need = (id: string): ElementLike => {
    const found = doc.getElementById(id);
    if (!found) throw new Error(`The page is missing the element "${id}".`);
    return found;
  };
  return {
    guidance: need(ELEMENT_IDS.hudGuidance),
    destination: need(ELEMENT_IDS.hudDestination),
    distance: need(ELEMENT_IDS.hudDistance),
    timer: need(ELEMENT_IDS.hudTimer),
    speed: need(ELEMENT_IDS.hudSpeed),
    message: need(ELEMENT_IDS.hudMessage),
  };
}

type Kind = "notice" | "error" | "";

export class Hud {
  private readonly els: HudElements;
  private notice: { text: string; remainingMs: number } | undefined;
  private error: string | undefined;
  private noWay: string | undefined;
  private lastGuidance: string | undefined;
  private lastDestination: string | undefined;
  private lastDistance: string | undefined;
  private lastTimer: string | undefined;
  private lastSpeed: string | undefined;
  private lastMessage: string | undefined;
  private lastKind: Kind | undefined;

  private readonly classify: (reason: NoWayReason) => NoWayCause;
  private readonly causes = new Map<NoWayReason, NoWayCause>();

  /** `classify` tells the lake apart from other causes; default is "other". */
  constructor(elements: HudElements, classify: (reason: NoWayReason) => NoWayCause = () => "other") {
    this.els = elements;
    this.classify = classify;
  }

  private causeOf(reason: NoWayReason | undefined): NoWayCause {
    if (reason === undefined) return "other";
    let cause = this.causes.get(reason);
    if (cause === undefined) {
      cause = this.classify(reason);
      this.causes.set(reason, cause);
    }
    return cause;
  }

  update(summary: FrameSummary, dtMs: number): void {
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    if (this.notice) {
      this.notice.remainingMs -= dt;
      if (this.notice.remainingMs <= 0) this.notice = undefined;
    }
    if (summary.rerouted) this.showNotice(rerouteNotice());
    this.noWay =
      summary.message === undefined
        ? undefined
        : noWay(this.causeOf(summary.messageReason), summary.message);

    if (summary.guidanceSentence !== this.lastGuidance) {
      this.els.guidance.textContent = summary.guidanceSentence;
      this.lastGuidance = summary.guidanceSentence;
    }
    this.write("destination", summary.destinationName ? hudDestination(summary.destinationName) : "");
    // Once arrived, the distance left and the speed say nothing: the result
    // card has the figures of the run.
    const there = summary.phase === "arrived";
    this.write(
      "distance",
      there || summary.distanceLeft === undefined
        ? ""
        : hudDistanceLeft(formatDistance(summary.distanceLeft)),
    );
    this.write("timer", hudTime(formatTime(summary.elapsedMs)));
    this.write("speed", there ? "" : hudSpeed(formatSpeed(summary.speed)));
    this.renderMessage();
  }

  /** A notice (for example from a view's onNotice); lasts 4 s of game time. */
  showNotice(text: string): void {
    this.notice = { text, remainingMs: NOTICE_MS };
    this.renderMessage();
  }

  /** An error; stays until `clearMessage`. */
  showError(text: string): void {
    this.error = text;
    this.renderMessage();
  }

  /** Takes the error away when it is still `text`; another error stays. */
  clearError(text: string): void {
    if (this.error !== text) return;
    this.error = undefined;
    this.renderMessage();
  }

  clearMessage(): void {
    this.error = undefined;
    this.notice = undefined;
    this.renderMessage();
  }

  private write(key: "destination" | "distance" | "timer" | "speed", text: string): void {
    const cache = {
      destination: "lastDestination",
      distance: "lastDistance",
      timer: "lastTimer",
      speed: "lastSpeed",
    } as const;
    if (this[cache[key]] === text) return;
    this[cache[key]] = text;
    this.els[key].textContent = text;
  }

  private renderMessage(): void {
    let text = "";
    let kind: Kind = "";
    if (this.error !== undefined) {
      text = this.error;
      kind = "error";
    } else if (this.noWay !== undefined) {
      text = this.noWay;
      kind = "notice";
    } else if (this.notice) {
      text = this.notice.text;
      kind = "notice";
    }
    if (text === this.lastMessage && kind === this.lastKind) return;
    this.lastMessage = text;
    this.lastKind = kind;
    this.els.message.textContent = text;
    if (kind === "error") this.els.message.setAttribute?.("data-kind", "error");
    else this.els.message.removeAttribute?.("data-kind");
  }
}

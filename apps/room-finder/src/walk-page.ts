// The route walking control: one button that lets the route walker take
// the visitor along the route, and stops it again. With reduced motion asked
// for, nothing glides: each press goes to the next turn at once. Pure of
// globals and clock: the document, the walker and `nowMs` are passed in.
import type { ControlDocument, ControlLiveRegion, ControlNode } from "./control-dom.js";
import type { MoveOutcome } from "./game.js";
import type { RouteWalker } from "./route-walker.js";
import { walkNoRoute, walkRouteHelp, walkRouteLabel, walkStarted, walkStopped } from "./voice.js";

export interface WalkPageOptions {
  doc: ControlDocument;
  /** The box under the guidance block that takes the button and its help line. */
  container: ControlNode;
  walker: RouteWalker;
  liveRegion: ControlLiveRegion;
  /** The name of the destination, for the line said when the walk starts. */
  destinationName: () => string | undefined;
  /** True when the visitor asked the system for reduced motion. */
  reducedMotion: () => boolean;
  nowMs: () => number;
  /** Shows an outcome that changed something (the page's `show`). */
  show: (outcome: MoveOutcome) => void;
}

export interface WalkPage {
  button: ControlNode;
  /** Bring the label and the pressed state in step with the walker (each frame). */
  refresh(): void;
}

export function wireWalk(options: WalkPageOptions): WalkPage {
  const { doc, container, walker, liveRegion, destinationName, reducedMotion, nowMs, show } = options;

  const button = doc.createElement("button");
  button.type = "button";
  button.id = "walk-route";
  button.setAttribute("aria-describedby", "walk-route-help");

  const help = doc.createElement("p");
  help.id = "walk-route-help";

  let shownLabel: string | undefined;
  let shownPressed: string | undefined;
  let shownHelp: string | undefined;

  function refresh(): void {
    const reduced = reducedMotion();
    const walking = walker.isWalking();
    const label = walkRouteLabel(walking, reduced);
    if (label !== shownLabel) {
      shownLabel = label;
      button.textContent = label;
    }
    // With reduced motion the button is a plain press, not a switch.
    const pressed = reduced ? "" : walking ? "true" : "false";
    if (pressed !== shownPressed) {
      shownPressed = pressed;
      if (pressed !== "") button.setAttribute("aria-pressed", pressed);
    }
    const helpText = walkRouteHelp(reduced);
    if (helpText !== shownHelp) {
      shownHelp = helpText;
      help.textContent = helpText;
    }
  }

  button.addEventListener("click", () => {
    if (reducedMotion()) {
      const outcome = walker.canWalk() ? walker.walkToNextTurn(nowMs()) : undefined;
      if (outcome === undefined) liveRegion.textContent = walkNoRoute();
      else show(outcome);
    } else if (walker.isWalking()) {
      walker.stop();
      liveRegion.textContent = walkStopped();
    } else if (walker.start()) {
      liveRegion.textContent = walkStarted(destinationName() ?? "");
    } else {
      liveRegion.textContent = walkNoRoute();
    }
    refresh();
  });

  refresh();
  container.append(button, help);
  return { button, refresh };
}

// The position controls: four step buttons, the arrow keys on the position
// group, and the "move me here" toggle. Every step goes through
// `Game.step`, so buttons and keys share one path. Pure of globals and
// clock: the document and `nowMs` are passed in.
import type { ControlDocument, ControlEvent, ControlNode } from "./control-dom.js";
import type { Game, MoveOutcome } from "./game.js";
import type { StepDirection } from "./position/position-step.js";
import {
  moveHereHelp,
  moveHereLabel,
  positionControlLabel,
  stepButtonLabel,
  stepHelp,
} from "./voice.js";

export interface MovingPageOptions {
  doc: ControlDocument;
  game: Game;
  /** The existing #position-controls landmark. */
  container: ControlNode;
  /** The caller's clock; this file reads none. */
  nowMs: () => number;
  /** Shows an outcome that changed something (the page's `show`). */
  show: (outcome: MoveOutcome) => void;
}

export interface MovingPage {
  /** The focusable group that takes the arrow keys. */
  group: ControlNode;
  /** The "move me here" toggle. */
  moveHere: ControlNode;
}

const ARROW_TO_DIRECTION: Readonly<Record<string, StepDirection>> = {
  ArrowUp: "forward",
  ArrowDown: "back",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const BUTTON_ORDER: readonly StepDirection[] = ["forward", "back", "left", "right"];

export function wireMoving(options: MovingPageOptions): MovingPage {
  const { doc, game, container, nowMs, show } = options;

  function press(direction: StepDirection): void {
    const outcome = game.step(direction, nowMs());
    if (outcome.changed) show(outcome);
  }

  const group = doc.createElement("div");
  group.id = "position-group";
  group.setAttribute("role", "group");
  group.setAttribute("tabindex", "0");
  group.setAttribute("aria-label", positionControlLabel());
  group.addEventListener("keydown", (event: ControlEvent) => {
    const direction = event.key === undefined ? undefined : ARROW_TO_DIRECTION[event.key];
    if (direction === undefined) return;
    event.preventDefault?.();
    press(direction);
  });

  for (const direction of BUTTON_ORDER) {
    const button = doc.createElement("button");
    button.type = "button";
    button.id = `step-${direction}`;
    button.textContent = stepButtonLabel(direction);
    button.addEventListener("click", () => press(direction));
    group.append(button);
  }

  const stepHint = doc.createElement("p");
  stepHint.id = "step-help";
  stepHint.textContent = stepHelp();
  group.setAttribute("aria-describedby", "step-help");

  const moveHere = doc.createElement("button");
  moveHere.type = "button";
  moveHere.id = "move-here";
  moveHere.textContent = moveHereLabel();
  moveHere.setAttribute("aria-pressed", "false");
  moveHere.setAttribute("aria-describedby", "move-here-help");
  moveHere.addEventListener("click", () => {
    const on = !game.isPlaceMode();
    game.setPlaceMode(on);
    moveHere.setAttribute("aria-pressed", on ? "true" : "false");
  });

  const help = doc.createElement("p");
  help.id = "move-here-help";
  help.textContent = moveHereHelp();

  container.append(group, stepHint, moveHere, help);
  return { group, moveHere };
}

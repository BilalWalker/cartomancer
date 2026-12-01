// Grid on or off, and the Grid step (5, 10, 20 or 50). The Grid starts off.

import { DEFAULT_GRID_STEP, parseGridStep } from "../model/grid.js";
import { buttons, statusGrid } from "../voice.js";
import type { ButtonLike, ChoiceFieldLike, TextLike } from "./dom-like.js";

export interface GridDeps {
  toggleButton: ButtonLike & { textContent: string | null };
  stepField: ChoiceFieldLike;
  statusLine: TextLike;
  /** The step in world units, or null for no Grid. */
  apply: (step: number | null) => void;
}

export interface GridPanel {
  readonly on: boolean;
  readonly step: number;
}

export function mountGridPanel(deps: GridDeps): GridPanel {
  let on = false;
  let step = DEFAULT_GRID_STEP;

  const show = (): void => {
    deps.toggleButton.textContent = on ? buttons.gridOn : buttons.gridOff;
    deps.toggleButton.setAttribute("aria-pressed", String(on));
    deps.stepField.value = String(step);
    // The step matters only while the Grid is on.
    deps.stepField.disabled = !on;
    deps.apply(on ? step : null);
    deps.statusLine.textContent = statusGrid(on, step);
  };

  deps.toggleButton.addEventListener("click", () => {
    on = !on;
    show();
  });

  deps.stepField.addEventListener("change", () => {
    const chosen = parseGridStep(deps.stepField.value);
    if (chosen !== null) step = chosen;
    show();
  });

  deps.toggleButton.textContent = buttons.gridOff;
  deps.toggleButton.setAttribute("aria-pressed", "false");
  deps.stepField.value = String(step);
  deps.stepField.disabled = true;
  return {
    get on(): boolean {
      return on;
    },
    get step(): number {
      return step;
    },
  };
}

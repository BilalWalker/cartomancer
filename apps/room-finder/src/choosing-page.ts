// Connects the two Choosers, the Full_Map selection and the Step_List to the
// Game. Pure of globals and clock: the document, the elements and `nowMs` are
// passed in, so tests use a small fake and main.ts passes the real ones.
import type { FullMapSelection } from "@kit/index.js";

import { createChooserView } from "./chooser/chooser-view.js";
import type {
  ChooserDocument,
  ChooserLiveRegion,
  ChooserNode,
  ChooserView,
} from "./chooser/chooser-view.js";
import type { ChoiceOutcome, Game } from "./game.js";
import type { GuidanceDisplay } from "./guidance-page.js";
import { arrivedNext, clearRouteLabel, listKeysHelp, pickAnotherLabel, stepsReplaced } from "./voice.js";

export interface ChoosingPageOptions {
  doc: ChooserDocument;
  game: Game;
  /** The existing #choosers landmark. */
  choosers: ChooserNode;
  /** The existing ordered list for the Step_List. */
  stepList: ChooserNode;
  liveRegion: ChooserLiveRegion;
  /** The caller's clock; this file reads none. */
  nowMs: () => number;
  /** Called after every outcome is shown (the page keeps the link in step). */
  onChange?: () => void;
  /** The box under the guidance block that takes the "Pick another room" button. */
  arrivalActions?: ChooserNode;
  /** The guidance block, refreshed after every outcome. */
  guidance?: GuidanceDisplay;
}

export interface ChoosingPage {
  startChooser: ChooserView;
  destinationChooser: ChooserView;
  /** The Full_Map `onSelect` handler. */
  onSelect(selection: FullMapSelection): void;
  /** Show an outcome from the Game: the Steps, the line and the chosen Rooms. */
  show(outcome: ChoiceOutcome): void;
  /**
   * The visitor has arrived (true) or is on the way again (false). On arrival
   * the status line says what can be done next and a "Pick another room"
   * button is shown.
   */
  setArrived(arrived: boolean): void;
}

export function wireChoosing(options: ChoosingPageOptions): ChoosingPage {
  const { doc, game, choosers, stepList, liveRegion, nowMs, onChange, guidance } = options;
  const rooms = game.getRooms();

  // The Steps now on the page, as text, to tell a replacement from a repeat.
  let shownSteps: string[] = [];

  function show(outcome: ChoiceOutcome): void {
    const texts = outcome.steps.map((step) => step.text);
    const replaced =
      texts.length !== shownSteps.length || texts.some((text, index) => text !== shownSteps[index]);
    if (replaced) {
      shownSteps = texts;
      stepList.replaceChildren(
        ...texts.map((text) => {
          const item = doc.createElement("li");
          item.textContent = text;
          return item;
        }),
      );
    }
    // An empty line (a silent change) leaves the Live_Region as it was. A new
    // set of Steps is announced after the line; no Steps is said by the line.
    if (outcome.message !== "") {
      liveRegion.textContent =
        replaced && texts.length > 0
          ? `${outcome.message} ${stepsReplaced(texts.length)}`
          : outcome.message;
    }
    guidance?.refresh();
    startChooser.setChosen(game.getStartRoomId());
    destinationChooser.setChosen(game.getDestinationRoomId());
    onChange?.();
  }

  const startBox = doc.createElement("div");
  const destinationBox = doc.createElement("div");
  // The clear button comes after both Choosers, so the tab order follows the
  // reading order: start, destination, clear.
  const clearBox = doc.createElement("div");
  clearBox.id = "clear-route-box";
  const clearButton = doc.createElement("button");
  clearButton.type = "button";
  clearButton.id = "clear-route";
  clearButton.textContent = clearRouteLabel();
  clearButton.addEventListener("click", () => show(game.clearRoute()));
  // Shown only on arrival; it leads back to the destination search field.
  const pickAnother = doc.createElement("button");
  pickAnother.type = "button";
  pickAnother.id = "pick-another";
  pickAnother.textContent = pickAnotherLabel();
  pickAnother.hidden = true;
  pickAnother.addEventListener("click", () => {
    doc.getElementById?.("chooser-destination-input")?.focus?.();
  });
  clearBox.append(clearButton);
  const keysHelp = doc.createElement("p");
  keysHelp.id = "list-keys-help";
  keysHelp.textContent = listKeysHelp();
  clearBox.append(keysHelp);
  // It sits right under the arrival line; without a place for it, it is not shown.
  options.arrivalActions?.append(pickAnother);
  choosers.append(startBox, destinationBox, clearBox);

  const startChooser = createChooserView({
    doc,
    container: startBox,
    liveRegion,
    kind: "start",
    rooms,
    onChoose: (id) => show(game.chooseStart(id, nowMs())),
  });
  const destinationChooser = createChooserView({
    doc,
    container: destinationBox,
    liveRegion,
    kind: "destination",
    rooms,
    onChoose: (id) => show(game.chooseDestination(id)),
  });
  // The default Start_Spot is shown as the "I am at" choice.
  startChooser.setChosen(game.getStartRoomId());

  return {
    startChooser,
    destinationChooser,
    onSelect: (selection) => show(game.applySelection(selection, nowMs())),
    show,
    setArrived(arrived) {
      pickAnother.hidden = !arrived;
      if (arrived) liveRegion.textContent = arrivedNext();
    },
  };
}

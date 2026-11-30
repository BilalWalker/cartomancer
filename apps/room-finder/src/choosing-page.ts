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
}

export interface ChoosingPage {
  startChooser: ChooserView;
  destinationChooser: ChooserView;
  /** The Full_Map `onSelect` handler. */
  onSelect(selection: FullMapSelection): void;
}

export function wireChoosing(options: ChoosingPageOptions): ChoosingPage {
  const { doc, game, choosers, stepList, liveRegion, nowMs } = options;
  const rooms = game.getRooms();

  function show(outcome: ChoiceOutcome): void {
    stepList.replaceChildren(
      ...outcome.steps.map((step) => {
        const item = doc.createElement("li");
        item.textContent = step.text;
        return item;
      }),
    );
    liveRegion.textContent = outcome.message;
    startChooser.setChosen(game.getStartRoomId());
    destinationChooser.setChosen(game.getDestinationRoomId());
  }

  const startBox = doc.createElement("div");
  const destinationBox = doc.createElement("div");
  choosers.append(startBox, destinationBox);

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
  };
}

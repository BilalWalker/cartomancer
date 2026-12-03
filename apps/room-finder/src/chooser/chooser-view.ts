// One Chooser on the page: a labelled search input and a list of real
// buttons, one per matching Room. The document and containers are passed in,
// so tests drive it with a small fake and the page passes the real ones.
// Each instance keeps its own query and its own last valid choice.
import type { PlaceData } from "@kit/index.js";

import { chooserHelp, chooserLabel, kindLabel, matchCount, noMatch } from "../voice.js";
import type { ChooserKind } from "../voice.js";
import { filterRooms } from "./chooser.js";

/** The part of a DOM node the view uses. Real elements fit it. */
export interface ChooserNode {
  textContent: string | null;
  hidden: boolean;
  id: string;
  className: string;
  value?: string;
  type?: string;
  htmlFor?: string;
  setAttribute(name: string, value: string): void;
  append(...children: ChooserNode[]): void;
  replaceChildren(...children: ChooserNode[]): void;
  addEventListener(type: string, handler: () => void): void;
}

export interface ChooserDocument {
  createElement(tag: string): ChooserNode;
}

/** The Live_Region: only its text is written. */
export interface ChooserLiveRegion {
  textContent: string | null;
}

export interface ChooserViewOptions {
  doc: ChooserDocument;
  container: ChooserNode;
  liveRegion: ChooserLiveRegion;
  kind: ChooserKind;
  rooms: readonly PlaceData[];
  /** Called with the Room id when the visitor picks a Room. */
  onChoose: (roomId: string) => void;
}

export interface ChooserView {
  /** Set the search text, as typing does. */
  setQuery(query: string): void;
  getQuery(): string;
  /** The id of the last Room picked, or undefined before any pick. */
  getChosen(): string | undefined;
  /**
   * Show a Room as the chosen one without calling `onChoose`, for a choice
   * made elsewhere (a default, or a tap on the map). Undefined clears it.
   */
  setChosen(roomId: string | undefined): void;
}

export function createChooserView(options: ChooserViewOptions): ChooserView {
  const { doc, container, liveRegion, kind, rooms, onChoose } = options;
  const prefix = `chooser-${kind}`;

  const label = doc.createElement("label");
  label.htmlFor = `${prefix}-input`;
  label.textContent = chooserLabel(kind);

  const help = doc.createElement("p");
  help.id = `${prefix}-help`;
  help.textContent = chooserHelp(kind);

  const input = doc.createElement("input");
  input.id = `${prefix}-input`;
  input.type = "search";
  input.value = "";
  input.setAttribute("aria-describedby", `${prefix}-help`);
  input.setAttribute("autocomplete", "off");

  const message = doc.createElement("p");
  message.id = `${prefix}-message`;
  message.hidden = true;

  const list = doc.createElement("ul");
  list.id = `${prefix}-list`;

  container.append(label, help, input, message, list);

  let query = "";
  let chosen: string | undefined;

  /** The buttons in the list now, in order, with the Room each one is for. */
  let shown: Array<{ id: string; button: ChooserNode }> = [];

  function optionFor(room: PlaceData): ChooserNode {
    const item = doc.createElement("li");
    const button = doc.createElement("button");
    button.type = "button";
    button.textContent = `${room.name} (${kindLabel(room.category)})`;
    button.setAttribute("data-room-id", room.id);
    button.setAttribute("aria-pressed", room.id === chosen ? "true" : "false");
    button.addEventListener("click", () => {
      chosen = room.id;
      render(filterRooms(rooms, query, kindLabel));
      onChoose(room.id);
    });
    item.append(button);
    shown.push({ id: room.id, button });
    return item;
  }

  /**
   * Shows the matching Rooms. When they are the Rooms already listed, the
   * buttons stay and only their pressed state changes, so the button a
   * visitor has just pressed with the keyboard keeps the focus.
   */
  function render(matches: readonly PlaceData[]): void {
    const same = matches.length === shown.length && matches.every((room, index) => shown[index]?.id === room.id);
    if (same) {
      for (const { id, button } of shown) button.setAttribute("aria-pressed", id === chosen ? "true" : "false");
      return;
    }
    shown = [];
    list.replaceChildren(...matches.map(optionFor));
  }

  function setQuery(next: string): void {
    query = next;
    const matches = filterRooms(rooms, query, kindLabel);
    if (matches.length === 0) {
      // The list is empty; the last valid choice is kept and not re-sent.
      message.textContent = noMatch();
      message.hidden = false;
      liveRegion.textContent = noMatch();
      render([]);
      return;
    }
    message.textContent = "";
    message.hidden = true;
    liveRegion.textContent = matchCount(matches.length);
    render(matches);
  }

  input.addEventListener("input", () => setQuery(input.value ?? ""));
  render(filterRooms(rooms, query, kindLabel));

  return {
    setQuery,
    getQuery: () => query,
    getChosen: () => chosen,
    setChosen(roomId) {
      chosen = roomId;
      render(filterRooms(rooms, query, kindLabel));
    },
  };
}

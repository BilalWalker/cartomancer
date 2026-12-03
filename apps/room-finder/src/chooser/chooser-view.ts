// One Chooser on the page: a labelled search input and a list of real
// buttons, one per matching Room. The document and containers are passed in,
// so tests drive it with a small fake and the page passes the real ones.
// Each instance keeps its own query and its own last valid choice.
import type { PlaceData } from "@kit/index.js";

import { chooserHelp, chooserLabel, chooserListLabel, kindLabel, matchCount, noMatch } from "../voice.js";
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
  addEventListener(type: string, handler: (event?: ChooserEvent) => void): void;
  focus?(): void;
  /** Layout numbers of a real element; a list uses them to keep a row in view. */
  offsetTop?: number;
  offsetHeight?: number;
  clientHeight?: number;
  scrollTop?: number;
}

/** The part of a key event the view reads. */
export interface ChooserEvent {
  key?: string;
  preventDefault?(): void;
}

export interface ChooserDocument {
  createElement(tag: string): ChooserNode;
  getElementById?(id: string): { focus?(): void } | null;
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
  list.setAttribute("aria-label", chooserListLabel(kind));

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
    button.addEventListener("click", () => choose(room.id, true));
    button.addEventListener("keydown", (event) => moveInList(room.id, event));
    item.append(button);
    shown.push({ id: room.id, button });
    return item;
  }

  /**
   * The list is one stop of the Tab key: only one row takes the Tab (the
   * chosen Room when it is listed, else the first row) and the arrow keys,
   * Home and End move between the rows. Without this a keyboard visitor had
   * to press Tab through every Room of both lists to reach the controls
   * under them.
   */
  let tabStop: string | undefined;

  function setTabStop(roomId: string | undefined): void {
    const listed = shown.some((entry) => entry.id === roomId);
    tabStop = listed ? roomId : shown.some((entry) => entry.id === chosen) ? chosen : shown[0]?.id;
    for (const { id, button } of shown) button.setAttribute("tabindex", id === tabStop ? "0" : "-1");
  }

  function moveInList(fromId: string, event: ChooserEvent | undefined): void {
    const index = shown.findIndex((entry) => entry.id === fromId);
    if (index < 0 || event?.key === undefined) return;
    const last = shown.length - 1;
    const next =
      event.key === "ArrowDown"
        ? Math.min(last, index + 1)
        : event.key === "ArrowUp"
          ? Math.max(0, index - 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : undefined;
    if (next === undefined) return;
    event.preventDefault?.();
    const target = shown[next]!;
    setTabStop(target.id);
    target.button.focus?.();
    keepInView(target.button);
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
      setTabStop(shown.some((entry) => entry.id === chosen) ? chosen : tabStop);
      return;
    }
    shown = [];
    list.replaceChildren(...matches.map(optionFor));
    setTabStop(chosen);
  }

  /** The visitor picked a Room, from the list or with Enter in the search field. */
  function choose(roomId: string, fromList: boolean): void {
    chosen = roomId;
    // The search text has done its work: the field is emptied and the whole
    // list is back, so the next choice does not start from a list of one.
    const narrowed = query.trim() !== "";
    query = "";
    input.value = "";
    message.textContent = "";
    message.hidden = true;
    render(filterRooms(rooms, query, kindLabel));
    const row = shown.find((entry) => entry.id === roomId)?.button;
    // A narrowed list was made again, so the pressed button is gone: the
    // focus goes to the same Room in the whole list.
    if (narrowed && fromList) row?.focus?.();
    keepInView(row);
    onChoose(roomId);
  }

  /** Scrolls the list (never the page) so that a row is inside its box. */
  function keepInView(row: ChooserNode | undefined): void {
    const top = row?.offsetTop;
    const height = row?.offsetHeight;
    const box = list.clientHeight;
    const scrolled = list.scrollTop;
    if (top === undefined || height === undefined || box === undefined || scrolled === undefined) return;
    if (top < scrolled) list.scrollTop = top;
    else if (top + height > scrolled + box) list.scrollTop = top + height - box;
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
  // Enter in the search field picks the first Room of the list: the only one
  // when the text has narrowed the list that far. With no match it does nothing.
  input.addEventListener("keydown", (event) => {
    if (event?.key !== "Enter") return;
    const first = filterRooms(rooms, query, kindLabel)[0];
    if (first === undefined) return;
    event.preventDefault?.();
    choose(first.id, false);
  });
  render(filterRooms(rooms, query, kindLabel));

  return {
    setQuery,
    getQuery: () => query,
    getChosen: () => chosen,
    setChosen(roomId) {
      const changed = roomId !== chosen;
      chosen = roomId;
      render(filterRooms(rooms, query, kindLabel));
      // A choice made elsewhere (a tap on the plan, a link) is brought into the box.
      if (changed) keepInView(shown.find((entry) => entry.id === roomId)?.button);
    },
  };
}

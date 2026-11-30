// The link controls: a read-only field showing the link to the chosen route
// and a copy button. Copying uses the clipboard when there is one; otherwise,
// or when it refuses, the field is selected and the visitor is told to copy
// by hand. Pure of globals: the document, origin and clipboard are passed in.
import type { ControlDocument, ControlLiveRegion, ControlNode } from "./control-dom.js";
import type { Game } from "./game.js";
import { copyByHand, copyLinkLabel, linkFieldLabel, routeLinkCopied } from "./voice.js";

export interface ClipboardLike {
  writeText(text: string): Promise<void>;
}

export interface LinkPageOptions {
  doc: ControlDocument;
  game: Game;
  /** The existing #link-controls landmark. */
  container: ControlNode;
  liveRegion: ControlLiveRegion;
  /** The page address without any fragment. */
  origin: () => string;
  /** `navigator.clipboard`, or undefined when the browser has none. */
  clipboard: ClipboardLike | undefined;
}

export interface LinkPage {
  /** Show the link for the route now chosen; returns it, or undefined when there is none. */
  refresh(): string | undefined;
  /** Copy the link, or fall back to selecting it for a copy by hand. */
  copy(): Promise<void>;
  field: ControlNode;
  button: ControlNode;
}

export function wireLinkControls(options: LinkPageOptions): LinkPage {
  const { doc, game, container, liveRegion, origin, clipboard } = options;

  const label = doc.createElement("label");
  label.htmlFor = "link-field";
  label.textContent = linkFieldLabel();

  const field = doc.createElement("input");
  field.id = "link-field";
  field.type = "text";
  field.value = "";
  field.readOnly = true;

  const button = doc.createElement("button");
  button.type = "button";
  button.id = "copy-link";
  button.textContent = copyLinkLabel();
  button.disabled = true;

  function fallback(): void {
    field.select?.();
    liveRegion.textContent = copyByHand();
  }

  async function copy(): Promise<void> {
    const link = field.value ?? "";
    if (link === "") return;
    if (clipboard === undefined) {
      fallback();
      return;
    }
    try {
      await clipboard.writeText(link);
      liveRegion.textContent = routeLinkCopied();
    } catch {
      fallback();
    }
  }

  button.addEventListener("click", () => {
    void copy();
  });

  container.append(label, field, button);

  return {
    refresh() {
      const link = game.currentRouteLink(origin());
      field.value = link ?? "";
      button.disabled = link === undefined;
      return link;
    },
    copy,
    field,
    button,
  };
}

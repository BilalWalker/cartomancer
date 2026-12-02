/** The part of a button the Play control needs. A real DOM button satisfies it. */
export interface PlayButtonLike {
  hidden: boolean;
  addEventListener(type: "click", listener: () => void): void;
  addEventListener(type: "keydown", listener: (event: { key: string; preventDefault(): void }) => void): void;
}

/** Creates the real `<button>` shown under reduced motion. Labels come from the Page_Voice. */
export function createPlayButton(doc: Document, label: string): HTMLButtonElement {
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "play-motion";
  button.textContent = label;
  return button;
}

/**
 * Calls `onPlay` on a pointer click, on Enter and on Space, then hides the button.
 * A real button also turns Enter and Space into a click; `onPlay` is safe to call twice.
 */
export function wirePlayButton(button: PlayButtonLike, onPlay: () => void): void {
  const fire = (): void => {
    onPlay();
    button.hidden = true;
  };
  button.addEventListener("click", fire);
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
      event.preventDefault();
      fire();
    }
  });
}

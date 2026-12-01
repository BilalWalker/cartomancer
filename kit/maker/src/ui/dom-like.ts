// The small shapes of page elements that the panels touch. Real elements fit
// them; tests pass plain stand-ins.

export type { ButtonLike, TextLike } from "./input.js";

/** An element that can be shown and hidden, and hears events. */
export interface BoxLike {
  hidden: boolean;
  addEventListener(type: string, listener: (event: never) => void): void;
}

/** A text input. */
export interface FieldLike {
  value: string;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: (event: never) => void): void;
  focus?(): void;
}

/** A choice list or a text field that can be switched off. */
export interface ChoiceFieldLike extends FieldLike {
  disabled: boolean;
}

/** A check box. */
export interface CheckLike {
  checked: boolean;
  addEventListener(type: string, listener: () => void): void;
}

/** A text element that can be shown and hidden. */
export interface NoteLike {
  textContent: string | null;
  hidden: boolean;
}

/** What a file chooser hands over. */
export interface FileLike {
  name: string;
  size: number;
  text(): Promise<string>;
}

export interface FileFieldLike {
  files: ArrayLike<FileLike> | null;
  value: string;
  click(): void;
  addEventListener(type: string, listener: () => void): void;
}

export interface KeyEventLike {
  key: string;
}

// The small part of the DOM the position and link controls use. Real
// elements fit it (main.ts casts); tests pass a small fake.

export interface ControlEvent {
  key?: string;
  preventDefault?(): void;
}

export interface ControlNode {
  textContent: string | null;
  hidden: boolean;
  id: string;
  className: string;
  value?: string;
  type?: string;
  htmlFor?: string;
  disabled?: boolean;
  readOnly?: boolean;
  setAttribute(name: string, value: string): void;
  append(...children: ControlNode[]): void;
  addEventListener(type: string, handler: (event: ControlEvent) => void): void;
  /** Selects the text of a field; only text fields have it. */
  select?(): void;
}

export interface ControlDocument {
  createElement(tag: string): ControlNode;
}

/** The Live_Region: only its text is written. */
export interface ControlLiveRegion {
  textContent: string | null;
}

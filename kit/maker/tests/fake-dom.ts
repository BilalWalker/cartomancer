// Stub page elements for the panel tests: just enough to click, type and look.

import type { FileFieldLike, FileLike } from "../src/ui/dom-like.js";

type Listener = (event: never) => void;

class Listeners {
  private readonly map = new Map<string, Listener[]>();
  addEventListener(type: string, listener: Listener): void {
    this.map.set(type, [...(this.map.get(type) ?? []), listener]);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.map.set(type, (this.map.get(type) ?? []).filter((l) => l !== listener));
  }
  fire(type: string, event: object = {}): void {
    for (const fn of this.map.get(type) ?? []) (fn as (e: object) => void)(event);
  }
}

export class FakeButton extends Listeners {
  textContent: string | null = "";
  disabled = false;
  hidden = false;
  focused = false;
  readonly attributes: Record<string, string> = {};
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  focus(): void {
    this.focused = true;
  }
  click(): void {
    this.fire("click");
  }
}

export class FakeField extends Listeners {
  value = "";
  focused = false;
  readonly attributes: Record<string, string> = {};
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  focus(): void {
    this.focused = true;
  }
  type(text: string): void {
    this.value = text;
    this.fire("input");
  }
}

export class FakeCheck extends Listeners {
  checked = false;
  toggle(): void {
    this.checked = !this.checked;
    this.fire("change");
  }
}

export class FakeSelect extends FakeField {
  disabled = false;
  choose(value: string): void {
    this.value = value;
    this.fire("change");
  }
}

export class FakeNote {
  textContent: string | null = "";
  hidden = false;
}

export class FakeBox extends Listeners {
  hidden = true;
}

export class FakeFileField extends Listeners implements FileFieldLike {
  files: FileLike[] | null = null;
  value = "";
  clicks = 0;
  click(): void {
    this.clicks += 1;
  }
  choose(file: FileLike): void {
    this.files = [file];
    this.value = `C:\\fake\\${file.name}`;
    this.fire("change");
  }
}

export function fakeFile(name: string, text: string, size = text.length): FileLike {
  return { name, size, text: () => Promise.resolve(text) };
}

/** Lets pending promise callbacks run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

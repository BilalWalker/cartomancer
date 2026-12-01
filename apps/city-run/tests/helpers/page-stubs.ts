// Shared stub DOM and fake frame loop for the page tests (Node, no browser).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";
import { Engine } from "@kit/index.js";
import { createPage } from "../../src/page.js";
import type { Page, PageDeps } from "../../src/page.js";
import { ELEMENT_IDS } from "../../src/ui/ids.js";

export const CITY = readFileSync(
  fileURLToPath(new URL("../../maps/city.map.json", import.meta.url)),
  "utf8",
);

type Listener = (event: never) => void;

/** A page element stub: text, flags, children and a listener registry. */
export class El {
  textContent: string | null = "";
  hidden = false;
  readonly children: El[] = [];
  readonly attrs = new Map<string, string>();
  readonly listeners = new Map<string, Set<Listener>>();
  inside: unknown[] = [];
  constructor(private readonly doc: { activeElement: unknown }) {}
  focus(): void {
    this.doc.activeElement = this;
  }
  appendChild(child: El): void {
    this.children.push(child);
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }
  contains(node: unknown): boolean {
    return this.inside.includes(node);
  }
  getBoundingClientRect(): { width: number; height: number } {
    return { width: 800, height: 600 };
  }
  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }
  count(): number {
    let n = 0;
    for (const set of this.listeners.values()) n += set.size;
    return n + this.children.reduce((sum, c) => sum + c.count(), 0);
  }
  fire(type: string, event: object = {}): void {
    for (const l of [...(this.listeners.get(type) ?? [])]) (l as (e: object) => void)(event);
  }
}

interface FakeHandle {
  resize: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  zoomAt: ReturnType<typeof vi.fn>;
  follow: ReturnType<typeof vi.fn>;
  fit: ReturnType<typeof vi.fn>;
  pan: ReturnType<typeof vi.fn>;
}

export function setup(cityText: string = CITY) {
  const doc = { activeElement: null as unknown, els: new Map<string, El>() };
  const body = new El(doc);
  doc.activeElement = body;
  for (const id of Object.values(ELEMENT_IDS)) doc.els.set(id, new El(doc));
  const el = (id: string): El => doc.els.get(id)!;
  el(ELEMENT_IDS.mapOverlay).inside = [el(ELEMENT_IDS.fullMap), el(ELEMENT_IDS.mapWhole), el(ELEMENT_IDS.mapClose)];
  el(ELEMENT_IDS.mapOverlay).hidden = true;
  el(ELEMENT_IDS.result).hidden = true;
  const docApi = {
    getElementById: (id: string) => doc.els.get(id) ?? null,
    get activeElement() {
      return doc.activeElement;
    },
    createElement: () => new El(doc),
  };

  const win = new El(doc);
  const keyEvent = (type: "keydown" | "keyup", code: string) => {
    const event = { code, prevented: false, preventDefault() { event.prevented = true; } };
    win.fire(type, event);
    return event;
  };

  const handles: Record<string, FakeHandle[]> = { tilted: [], mini: [], full: [] };
  const options: Record<string, Array<Record<string, unknown>>> = { tilted: [], mini: [], full: [] };
  const fake = (name: string) =>
    vi.fn((_canvas: unknown, _engine: unknown, opts: Record<string, unknown>) => {
      options[name]!.push(opts);
      const handle = {
        resize: vi.fn(),
        destroy: vi.fn(),
        zoomAt: vi.fn(),
        follow: vi.fn(),
        fit: vi.fn(),
        pan: vi.fn(),
      };
      handles[name]!.push(handle);
      return handle;
    });
  const mounts = {
    mountTiltedView: fake("tilted"),
    mountMinimap: fake("mini"),
    mountFullMap: fake("full"),
  };

  let now = 1000;
  let pending: (() => void) | undefined;
  const tasks: Array<() => void> = [];
  const engine = new Engine();
  const deps: PageDeps = {
    engine,
    cityText,
    seed: 12345,
    doc: docApi,
    win: win as unknown as PageDeps["win"],
    requestFrame: (cb) => {
      pending = cb;
      return 1;
    },
    cancelFrame: () => {
      pending = undefined;
    },
    now: () => now,
    mounts: mounts as never,
    queueTask: (task) => tasks.push(task),
  };
  const page: Page = createPage(deps);
  const step = (frames = 1, ms = 16): void => {
    for (let i = 0; i < frames; i++) {
      now += ms;
      const cb = pending;
      pending = undefined;
      cb?.();
    }
  };
  const flush = (): void => {
    for (const task of tasks.splice(0)) task();
  };
  const text = (id: string): string => el(id).textContent ?? "";
  const distanceFrom = (x: number, y: number): number => {
    const car = page.getGame()!.getCar();
    return Math.hypot(car.x - x, car.y - y);
  };
  return { page, doc, body, win, el, keyEvent, mounts, handles, options, step, flush, text, engine, distanceFrom, now: () => now };
}

export type Setup = ReturnType<typeof setup>;

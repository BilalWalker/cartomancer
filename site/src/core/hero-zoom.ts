// Pure decisions of the Hero's wheel, touch and zoom-button controls (Decision D10).
// No DOM and no clock: the listeners that use them are in dom/hero-zoom.ts.

/** The zoom a press of a Zoom_Button asks for; the button that zooms out uses its inverse. */
export const ZOOM_BUTTON_FACTOR = 1.5;

/** A single wheel or pinch step never zooms by more than this factor, or less than its inverse. */
export const ZOOM_FACTOR_MIN = 0.5;
export const ZOOM_FACTOR_MAX = 2;

/** Pixels of wheel movement for one line (`deltaMode` 1) and one page (`deltaMode` 2). */
export const PIXELS_PER_LINE = 16;
export const PIXELS_PER_PAGE = 400;

/** How long a hint stays on the page. */
export const HINT_MS = 5000;

export interface Point2 {
  x: number;
  y: number;
}

export interface WheelLike {
  ctrlKey?: boolean;
  deltaY?: number;
  deltaMode?: number;
}

export type WheelAction = { kind: "scroll" } | { kind: "zoom"; factor: number };

export function clampFactor(factor: number): number {
  if (!Number.isFinite(factor)) return 1;
  return Math.min(ZOOM_FACTOR_MAX, Math.max(ZOOM_FACTOR_MIN, factor));
}

/**
 * A plain wheel scrolls the page. A wheel with Ctrl held (a trackpad pinch arrives the same way)
 * zooms by `2^(-delta / 100)`, with line and page deltas converted to pixels, held between 0.5 and 2.
 */
export function wheelAction(event: WheelLike): WheelAction {
  if (event.ctrlKey !== true) return { kind: "scroll" };
  const raw = event.deltaY ?? 0;
  const unit = event.deltaMode === 1 ? PIXELS_PER_LINE : event.deltaMode === 2 ? PIXELS_PER_PAGE : 1;
  return { kind: "zoom", factor: clampFactor(Math.pow(2, -(raw * unit) / 100)) };
}

export interface TouchMove {
  /** How far the midpoint of the two touches moved. */
  dx: number;
  dy: number;
  /** Current distance over previous distance, held between 0.5 and 2. */
  factor: number;
  /** The current midpoint. */
  midpoint: Point2;
}

type Pair = readonly [Point2, Point2];

const middle = (pair: Pair): Point2 => ({ x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2 });
const gap = (pair: Pair): number => Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);

/** The move of a two-finger gesture from the previous to the current positions of the two touches. */
export function touchAction(previous: Pair, current: Pair): TouchMove {
  const before = middle(previous);
  const midpoint = middle(current);
  const wasApart = gap(previous);
  return {
    dx: midpoint.x - before.x,
    dy: midpoint.y - before.y,
    factor: wasApart > 0 ? clampFactor(gap(current) / wasApart) : 1,
    midpoint,
  };
}

export interface HintRule {
  /** True on the first call only, and only when the rule is enabled. */
  shouldShow(): boolean;
}

export function createHintRule(options: { enabled: boolean }): HintRule {
  let shown = false;
  return {
    shouldShow() {
      if (!options.enabled || shown) return false;
      shown = true;
      return true;
    },
  };
}

/** What `matchMedia` says about the pointers of the device, read once by main.ts. */
export interface PointerKinds {
  fine: boolean;
  coarse: boolean;
}

/** The wheel hint is for devices with a fine pointer; the touch hint for devices with a coarse pointer only. */
export function hintRules(kinds: PointerKinds): { wheel: HintRule; touch: HintRule } {
  return {
    wheel: createHintRule({ enabled: kinds.fine }),
    touch: createHintRule({ enabled: kinds.coarse && !kinds.fine }),
  };
}

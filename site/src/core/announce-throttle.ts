/** The smallest element shape the throttle needs. */
export interface TextTarget {
  textContent: string | null;
}

export const ANNOUNCE_INTERVAL_MS = 2000;

interface ThrottleState {
  lastWriteMs: number;
  pending: string | null;
}

const states = new WeakMap<TextTarget, ThrottleState>();

/**
 * Writes `text` into `el` at most once per 2 seconds and never when the
 * text is unchanged. Returns true when a write happened.
 *
 * A text suppressed by the throttle is not lost: it is remembered as the
 * latest pending text (a newer suppressed text replaces an older one), and
 * `flushAnnouncement` writes it once 2 seconds have passed. A caller that
 * offers its current text on every frame gets the same result without
 * calling the flush. If the pending text turns out equal to what is
 * already shown, it is dropped.
 *
 * No clock is read here: the caller passes `nowMs`.
 */
export function announceThrottled(el: TextTarget, text: string, nowMs: number): boolean {
  const state = states.get(el);
  if (text === (el.textContent ?? "")) {
    if (state) state.pending = null;
    return false;
  }
  if (state && nowMs - state.lastWriteMs < ANNOUNCE_INTERVAL_MS) {
    state.pending = text;
    return false;
  }
  el.textContent = text;
  states.set(el, { lastWriteMs: nowMs, pending: null });
  return true;
}

/** Writes the remembered pending text if 2 seconds have passed since the last write. */
export function flushAnnouncement(el: TextTarget, nowMs: number): boolean {
  const state = states.get(el);
  if (!state || state.pending === null) return false;
  return announceThrottled(el, state.pending, nowMs);
}

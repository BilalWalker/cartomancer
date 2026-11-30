// Text for the timer, distance and speed. Pure. World units are shown as metres.
import { DISTANCE_UNIT_LABEL } from "./voice.js";

const MAX_SHOWN = Number.MAX_SAFE_INTEGER;

function clean(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(value, MAX_SHOWN);
}

/** Milliseconds as `m:ss.t`. Floors, so the timer never runs ahead. */
export function formatTime(ms: number): string {
  const tenths = Math.floor(clean(ms) / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor(tenths / 10) % 60;
  const tenth = tenths % 10;
  return `${minutes}:${String(seconds).padStart(2, "0")}.${tenth}`;
}

/** World units as a whole number of metres, e.g. `1234 m`. */
export function formatDistance(units: number): string {
  return `${Math.round(clean(units))} ${DISTANCE_UNIT_LABEL}`;
}

/** Units per second as a whole number of metres per second, sign dropped. */
export function formatSpeed(unitsPerSecond: number): string {
  const value = Number.isFinite(unitsPerSecond) ? Math.abs(unitsPerSecond) : 0;
  return `${Math.round(Math.min(value, MAX_SHOWN))} ${DISTANCE_UNIT_LABEL}/s`;
}

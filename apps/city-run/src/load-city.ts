import type { Engine } from "@kit/index.js";

export type LoadCityResult = { ok: true } | { ok: false; message: string };

const FALLBACK_MESSAGE = "The city map could not be loaded.";

/**
 * Load the city map text into the engine. On failure the engine keeps
 * whatever map it had before, and the first error is returned in words.
 */
export function loadCity(engine: Engine, text: string): LoadCityResult {
  const result = engine.loadMap(text);
  if ("errors" in result) {
    const first = result.errors[0];
    return { ok: false, message: first?.message || FALLBACK_MESSAGE };
  }
  return { ok: true };
}

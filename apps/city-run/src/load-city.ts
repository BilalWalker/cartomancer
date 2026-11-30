import type { Engine } from "@kit/index.js";

import { mapLoadError } from "./voice.js";

export type LoadCityResult = { ok: true } | { ok: false; message: string };

/**
 * Load the city map text into the engine. On failure the engine keeps
 * whatever map it had before, and the first error is returned in words:
 * the engine's own message inside the voice wrapper.
 */
export function loadCity(engine: Engine, text: string): LoadCityResult {
  const result = engine.loadMap(text);
  if ("errors" in result) {
    const first = result.errors[0];
    return { ok: false, message: mapLoadError(first?.message ?? "") };
  }
  return { ok: true };
}

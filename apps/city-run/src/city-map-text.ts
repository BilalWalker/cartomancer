// The text of the City Run map file, made from the layout and the palette.
// Pure and deterministic: the script writes it, the test compares with it.
import { layout } from "./city-layout.js";
import { buildMap } from "./map-builder.js";
import { palette } from "./palette.js";

/** The exact text of `maps/city.map.json`, ending with one newline. */
export function cityMapText(): string {
  return JSON.stringify(buildMap(layout, palette), null, 2) + "\n";
}

// The text of the City Run map file, made from the layout and the palette.
// Pure and deterministic: the script writes it, the test compares with it.
import { layout } from "./city-layout.js";
import { buildMap } from "./map-builder.js";
import { palette } from "./palette.js";
import { townGroundAreas } from "./town-ground.js";

/** The exact text of `maps/city.map.json`, ending with one newline. */
export function cityMapText(): string {
  // The ground is drawn as shapes, not as a picture: the kit draws a picture in
  // strips in a tilted view, which turns every slanted edge into steps.
  const { backgroundPicture: _picture, ...rest } = layout;
  return JSON.stringify(buildMap({ ...rest, groundAreas: townGroundAreas(layout, palette) }, palette), null, 2) + "\n";
}

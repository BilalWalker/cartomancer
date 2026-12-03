// Builds the map file for City Run from the layout data and the palette.
// Pure: the same inputs always give the same map. Only the kit's style keys
// (colors, lineStyles) are copied; the HUD colours never reach the map.
import type { MapFile, StyleData } from "@kit/index.js";
import type { CityLayout } from "./city-layout.js";
import type { Palette } from "./palette.js";

function buildStyle(palette: Palette): StyleData {
  const lineStyles: StyleData["lineStyles"] = {};
  for (const [name, line] of Object.entries(palette.lineStyles)) {
    lineStyles[name] =
      line.dash !== undefined
        ? { width: line.width, dash: [...line.dash] }
        : { width: line.width };
  }
  return { colors: { ...palette.colors }, lineStyles };
}

/** Make the map file (format version 1) for a layout and a palette. */
export function buildMap(layout: CityLayout, palette: Palette): MapFile {
  const map: MapFile = {
    formatVersion: 1,
    nodes: layout.nodes.map((n) => ({ ...n })),
    roads: layout.roads.map((r) => ({ ...r })),
    places: layout.places.map((p) => ({ ...p })),
    blockedAreas: layout.blockedAreas.map((a) => ({
      ...a,
      polygon: a.polygon.map((pt) => ({ ...pt })),
    })),
    props: layout.props.map((p) => ({ ...p })),
    style: buildStyle(palette),
  };
  if (layout.groundAreas !== undefined) {
    map.groundAreas = layout.groundAreas.map((g) => ({ ...g, polygon: g.polygon.map((pt) => ({ ...pt })) }));
  }
  if (layout.backgroundPicture !== undefined) map.backgroundPicture = { ...layout.backgroundPicture };
  return map;
}

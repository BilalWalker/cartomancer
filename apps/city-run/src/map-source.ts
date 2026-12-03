// The files and numbers of one map, fetched only when that map is shown:
// its map text, its ground picture, the picture's size and the shore.
import { TOWN } from "./map-choice.js";
import { PLANS } from "./maps/index.js";
import { mainland } from "./maps/plan.js";

export interface MapSource {
  mapText: string;
  groundSvg: string;
  /** The reference the map file uses for its ground picture, and the picture's size in pixels. */
  picture: { ref: string; widthPx: number; heightPx: number };
  /** The shore the car cannot leave, as a closed outline. */
  land: readonly { x: number; y: number }[];
  /** The building detail of the map's look, when it differs from City Run's usual one. */
  blockDetail?: { windows?: boolean; roofRim?: boolean; shadow?: boolean };
}

/** One loader per map file, so the bundler can split each map into its own piece. */
const MAP_TEXTS: Record<string, () => Promise<{ default: string }>> = {
  harbour: () => import("../maps/harbour.map.json?raw"),
  country: () => import("../maps/country.map.json?raw"),
};
const GROUND_SVGS: Record<string, () => Promise<{ default: string }>> = {
  harbour: () => import("../assets/harbour-ground.svg?raw"),
  country: () => import("../assets/country-ground.svg?raw"),
};

export async function loadMapSource(id: string): Promise<MapSource> {
  const plan = PLANS.find((p) => p.id === id);
  const mapText = MAP_TEXTS[id];
  const groundSvg = GROUND_SVGS[id];
  if (id === TOWN.id || plan === undefined || mapText === undefined || groundSvg === undefined) {
    const [map, ground, art] = await Promise.all([
      import("../maps/city.map.json?raw"),
      import("../assets/city-ground.svg?raw"),
      import("./ground-art.js"),
    ]);
    return {
      mapText: map.default,
      groundSvg: ground.default,
      picture: art.CITY_PICTURE,
      land: art.landEdge(),
    };
  }
  const [map, ground] = await Promise.all([mapText(), groundSvg()]);
  return {
    mapText: map.default,
    groundSvg: ground.default,
    picture: {
      ref: plan.picture.ref,
      widthPx: plan.world.width / plan.picture.scale,
      heightPx: plan.world.height / plan.picture.scale,
    },
    land: mainland(plan),
    ...(plan.blockDetail === undefined ? {} : { blockDetail: plan.blockDetail }),
  };
}

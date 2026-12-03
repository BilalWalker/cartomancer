// The files and numbers of one map, fetched only when that map is shown:
// its map text and the shore.
import { TOWN } from "./map-choice.js";
import { PLANS } from "./maps/index.js";
import { landOutlines } from "./maps/plan.js";

export interface MapSource {
  mapText: string;
  /** The shore the car cannot leave, as a closed outline. */
  land: readonly { x: number; y: number }[];
  /** The shores of further lands the car may also drive on. */
  otherLands?: readonly (readonly { x: number; y: number }[])[];
  /** The building detail of the map's look, when it differs from City Run's usual one. */
  blockDetail?: { windows?: boolean; roofRim?: boolean; shadow?: boolean; outline?: boolean; roadShapes?: boolean; shading?: boolean; roofs?: boolean; facades?: boolean; trees?: boolean; hills?: boolean };
}

/** One loader per map file, so the bundler can split each map into its own piece. */
const MAP_TEXTS: Record<string, () => Promise<{ default: string }>> = {
  harbour: () => import("../maps/harbour.map.json?raw"),
  country: () => import("../maps/country.map.json?raw"),
  twin: () => import("../maps/twin.map.json?raw"),
  kingsmere: () => import("../maps/kingsmere.map.json?raw"),
};

export async function loadMapSource(id: string): Promise<MapSource> {
  const plan = PLANS.find((p) => p.id === id);
  const mapText = MAP_TEXTS[id];
  if (id === TOWN.id || plan === undefined || mapText === undefined) {
    const [map, land] = await Promise.all([import("../maps/city.map.json?raw"), import("./land.js")]);
    return {
      mapText: map.default,
      land: land.landEdge(),
    };
  }
  const [land, ...otherLands] = landOutlines(plan).slice(0, plan.builtLands ?? 1);
  return {
    mapText: (await mapText()).default,
    land: land as readonly { x: number; y: number }[],
    ...(otherLands.length === 0 ? {} : { otherLands }),
    ...(plan.blockDetail === undefined ? {} : { blockDetail: plan.blockDetail }),
  };
}

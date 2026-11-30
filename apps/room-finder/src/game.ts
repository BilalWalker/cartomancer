// Game core: owns the Engine and the Rooms. Pure of DOM and clock.
// Later tasks add the Choosers, steps, position steps and the route link.
import { Engine } from "@kit/index.js";
import type { PlaceData } from "@kit/index.js";

import { DISTANCE_UNIT_LABEL, mapLoadError } from "./voice.js";

export type StartResult =
  | { ok: true; rooms: readonly PlaceData[] }
  | { ok: false; message: string };

export interface GameDeps {
  /** An engine without a map. Defaults to one that writes distances in metres. */
  engine?: Engine;
  /** The text of the bundled map file. */
  mapText: string;
}

export class Game {
  private readonly engine: Engine;
  private readonly mapText: string;
  private rooms: readonly PlaceData[] = [];
  private started = false;

  constructor(deps: GameDeps) {
    this.engine = deps.engine ?? new Engine({ distanceUnitLabel: DISTANCE_UNIT_LABEL });
    this.mapText = deps.mapText;
  }

  /**
   * Load the map. On failure the first engine error is returned through
   * the voice, and nothing else is built: no Rooms are exposed.
   */
  start(): StartResult {
    this.rooms = [];
    this.started = false;
    const result = this.engine.loadMap(this.mapText);
    if ("errors" in result) {
      return { ok: false, message: mapLoadError(result.errors[0]?.message ?? "") };
    }
    this.rooms = this.engine.getPlaces();
    this.started = true;
    return { ok: true, rooms: this.rooms };
  }

  /** The Rooms in file order; empty until a load has succeeded. */
  getRooms(): readonly PlaceData[] {
    return this.rooms;
  }

  /** The engine, once the map has loaded; undefined after a failed load. */
  getEngine(): Engine | undefined {
    return this.started ? this.engine : undefined;
  }
}

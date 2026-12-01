// Property 24: a Route_Link change applies the same way on load and in place.
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createAddressFollower } from "../src/link/address-follower.js";
import type { ChoiceOutcome } from "../src/game.js";
import { Game } from "../src/game.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function setup() {
  const game = new Game({ mapText: clinicText });
  expect(game.start(0).ok).toBe(true);
  const shown: ChoiceOutcome[] = [];
  const follower = createAddressFollower({ game, nowMs: () => 0, show: (o) => shown.push(o) });
  return { game, shown, follower };
}

const roomIds = setup().game.getRooms().map((room) => room.id);
const offFloorId = fc
  .stringMatching(/^[a-z0-9]{1,8}$/)
  .map((s) => `nowhere-${s}`)
  .filter((id) => !roomIds.includes(id));
const placeId = fc.oneof(fc.constantFrom(...roomIds), offFloorId);

describe("Property 24: a route-link change applies the same way on load and in place", () => {
  /** **Validates: Requirements 16.1, 16.2** */
  it("gives the same choice and messages on load and on hashchange", () => {
    fc.assert(
      fc.property(placeId, placeId, (from, to) => {
        const fragment = `#from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
        const loaded = setup();
        loaded.follower.applyOnLoad(fragment);
        const changed = setup();
        changed.follower.onHashChange(fragment);

        expect(changed.game.getStartRoomId()).toBe(loaded.game.getStartRoomId());
        expect(changed.game.getDestinationRoomId()).toBe(loaded.game.getDestinationRoomId());
        expect(changed.shown).toEqual(loaded.shown);

        const message = changed.shown.map((o) => o.message).join("\n");
        for (const id of [from, to]) {
          if (!roomIds.includes(id)) expect(message).toContain(voice.unknownPlace(id));
        }
        if (!roomIds.includes(to)) expect(changed.game.getDestinationRoomId()).toBeUndefined();
      }),
      { numRuns: 100 },
    );
  });
});

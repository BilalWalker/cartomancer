// The visitor walks away from the Entrance and then picks the Entrance as
// the destination. A route back is drawn, but a link "from Entrance to
// Entrance" would open as "You are already at Entrance", not as this route.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { Game } from "../src/game.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

describe("route link back to the start Room", () => {
  it("offers no link from a Room to itself", () => {
    const game = new Game({ mapText: clinicText });
    game.start(0);
    let t = 100;
    for (let i = 0; i < 6; i += 1) game.step("forward", (t += 100));
    const outcome = game.chooseDestination("entrance");
    expect(outcome.routeFound).toBe(true);
    expect(game.currentRouteLink("https://example.org/")).toBeUndefined();
  });

  it("still offers the link for two different Rooms after a walk", () => {
    const game = new Game({ mapText: clinicText });
    game.start(0);
    let t = 100;
    for (let i = 0; i < 6; i += 1) game.step("forward", (t += 100));
    game.chooseDestination("pharmacy");
    expect(game.currentRouteLink("https://example.org/")).toBe("https://example.org/#from=entrance&to=pharmacy");
  });
});

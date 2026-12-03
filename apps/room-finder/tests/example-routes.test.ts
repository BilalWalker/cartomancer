// The example routes under the heading: each is a link that the page follows
// like any Route_Link, and each names two Rooms of the clinic by name.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import type { ControlNode } from "../src/control-dom.js";
import { EXAMPLE_ROUTES, renderExampleRoutes } from "../src/example-routes.js";
import { Game } from "../src/game.js";
import { parseRouteLink } from "../src/link/route-link.js";
import * as voice from "../src/voice.js";

const clinicText = readFileSync(fileURLToPath(new URL("../maps/clinic.map.json", import.meta.url)), "utf8");

class FakeNode {
  textContent: string | null = "";
  hidden = false;
  id = "";
  className = "";
  attributes = new Map<string, string>();
  children: FakeNode[] = [];
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: ControlNode[]): void {
    this.children.push(...(children as unknown as FakeNode[]));
  }
  addEventListener(): void {}
  find(tag: string): FakeNode[] {
    return [...(this.tag === tag ? [this] : []), ...this.children.flatMap((c) => c.find(tag))];
  }
}
const doc = { createElement: (tag: string) => new FakeNode(tag) as unknown as ControlNode };

function render(rooms: readonly { id: string; name: string }[]): FakeNode {
  const container = new FakeNode("nav");
  renderExampleRoutes(doc, container as unknown as ControlNode, rooms);
  return container;
}

describe("example routes", () => {
  const game = new Game({ mapText: clinicText });
  game.start(0);

  it("shows one link per example, named by the two Rooms", () => {
    const links = render(game.getRooms()).find("a");
    expect(links).toHaveLength(EXAMPLE_ROUTES.length);
    expect(links[0]!.textContent).toBe("Entrance to Radiology");
    expect(links.at(-1)!.textContent).toContain("round the closed passage");
  });

  it("names the list for a screen reader", () => {
    const container = render(game.getRooms());
    const title = container.children.find((c) => c.id === "example-routes-title")!;
    expect(title.textContent).toBe(voice.exampleRoutesLabel());
    expect(container.find("ul")[0]!.attributes.get("aria-labelledby")).toBe("example-routes-title");
  });

  it("every link is a Route_Link that gives a route with steps", () => {
    for (const link of render(game.getRooms()).find("a")) {
      const href = link.attributes.get("href")!;
      expect(href.startsWith("#")).toBe(true);
      expect("error" in parseRouteLink(href)).toBe(false);
      const outcome = new Game({ mapText: clinicText });
      outcome.start(0);
      const result = outcome.applyRouteLink(href, 1000);
      expect(result.routeFound).toBe(true);
      expect(result.steps.length).toBeGreaterThan(0);
    }
  });

  it("the last example really goes round the closed passage", () => {
    const example = EXAMPLE_ROUTES.find((e) => e.roundClosedPassage === true)!;
    const g = new Game({ mapText: clinicText });
    g.start(0);
    const result = g.applyRouteLink(`#from=${example.from}&to=${example.to}`, 1000);
    // Straight down the east corridor would be one turn; round the wall it takes two.
    expect(result.steps.filter((step) => step.turn !== undefined).length).toBeGreaterThanOrEqual(2);
  });

  it("leaves out an example whose Room is not on the floor", () => {
    expect(render([{ id: "entrance", name: "Entrance" }]).find("a")).toHaveLength(0);
  });
});

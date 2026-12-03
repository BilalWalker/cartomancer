// Example routes: a short list of links under the heading, so a first
// visitor gets a route with one press. Each one is a plain Route_Link
// (`#from=<id>&to=<id>`), so the page follows it like any other link in the
// address. Pure of globals: the document and the Rooms are passed in.
import type { ControlDocument, ControlNode } from "./control-dom.js";
import { buildRouteLink } from "./link/route-link.js";
import { exampleRouteText, exampleRoutesLabel } from "./voice.js";

export interface ExampleRoute {
  from: string;
  to: string;
  /** True when the way goes round the closed passage. */
  roundClosedPassage?: boolean;
}

/** The examples: a short one, one across the floor, and one round the closed passage. */
export const EXAMPLE_ROUTES: readonly ExampleRoute[] = [
  { from: "entrance", to: "radiology" },
  { from: "exam-1", to: "pharmacy" },
  { from: "radiology", to: "pharmacy", roundClosedPassage: true },
];

export function renderExampleRoutes(
  doc: ControlDocument,
  container: ControlNode,
  rooms: readonly { id: string; name: string }[],
): void {
  const nameOf = (id: string): string | undefined => rooms.find((room) => room.id === id)?.name;
  const title = doc.createElement("span");
  title.id = "example-routes-title";
  title.textContent = exampleRoutesLabel();
  const list = doc.createElement("ul");
  list.setAttribute("aria-labelledby", "example-routes-title");
  for (const example of EXAMPLE_ROUTES) {
    const from = nameOf(example.from);
    const to = nameOf(example.to);
    // An example that names a Room not on this floor is left out.
    if (from === undefined || to === undefined) continue;
    const item = doc.createElement("li");
    const link = doc.createElement("a");
    link.setAttribute("href", buildRouteLink("", example.from, example.to));
    link.textContent = exampleRouteText(from, to, example.roundClosedPassage === true);
    item.append(link);
    list.append(item);
  }
  container.append(title, list);
}

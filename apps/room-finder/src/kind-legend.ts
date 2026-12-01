// The Kind_Legend: a small list under the floor plan with one row per Room
// kind. Each row is a colour swatch and the kind name as text, so colour is
// never the only sign. The swatch is decoration (aria-hidden); its colour
// comes from the CSS custom property `--kind-<kind>` set from the palette.
import { ROOM_KINDS } from "./palette.js";
import { kindLabel, kindLegendTitle } from "./voice.js";

export interface LegendNode {
  textContent: string | null;
  className: string;
  id: string;
  setAttribute(name: string, value: string): void;
  append(...children: LegendNode[]): void;
  replaceChildren(...children: LegendNode[]): void;
}

export interface LegendDocument {
  createElement(tag: string): LegendNode;
}

/** The custom property that holds the fill of a kind. */
export function kindVariableName(kind: string): string {
  return `--kind-${kind}`;
}

export function renderKindLegend(doc: LegendDocument, container: LegendNode): void {
  const title = doc.createElement("p");
  title.id = "kind-legend-title";
  title.textContent = kindLegendTitle();

  const list = doc.createElement("ul");
  list.setAttribute("aria-labelledby", "kind-legend-title");
  for (const kind of ROOM_KINDS) {
    const item = doc.createElement("li");
    item.setAttribute("data-kind", kind);
    const swatch = doc.createElement("span");
    swatch.className = "kind-swatch";
    swatch.setAttribute("aria-hidden", "true");
    swatch.setAttribute("style", `background: var(${kindVariableName(kind)})`);
    const name = doc.createElement("span");
    name.textContent = kindLabel(kind);
    item.append(swatch, name);
    list.append(item);
  }
  container.replaceChildren(title, list);
}

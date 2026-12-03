// The panels docked beside the map fold and unfold by their header, as an
// editor's panels do. The header's text becomes a button (so the keyboard
// reaches it) that says whether the panel is open; a folded panel shows
// only its header. Folding hides nothing from the page's own logic: the
// panel's parts stay where they are.

/** The parts of the page this module uses. */
export interface DockPanel {
  /** The panel's section. */
  section: HTMLElement;
  /** Its header, whose text the page has already written. */
  header: HTMLElement;
}

/** Makes each panel's header a button that folds the panel. */
export function mountDock(page: Document, panels: readonly DockPanel[]): void {
  for (const { section, header } of panels) {
    const button = page.createElement("button");
    button.type = "button";
    button.className = "dock-toggle";
    button.textContent = header.textContent;
    button.setAttribute("aria-expanded", "true");
    if (section.id !== "") button.setAttribute("aria-controls", section.id);
    header.textContent = "";
    header.appendChild(button);
    button.addEventListener("click", () => {
      const open = section.classList.toggle("folded") === false;
      button.setAttribute("aria-expanded", String(open));
    });
  }
}

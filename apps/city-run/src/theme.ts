// Sets the palette's page colours as CSS custom properties. Pure: the
// caller (main.ts) passes the element, so this file reads no globals.
import { palette as defaultPalette, type Palette } from "./palette.js";

export interface StyleTarget {
  style: { setProperty(name: string, value: string): void };
}

function kebab(key: string): string {
  return key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
}

/** CSS variable names and values for the HUD colours and touch buttons. */
export function themeVariables(palette: Palette = defaultPalette): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const [key, value] of Object.entries(palette.hud)) {
    variables[`--hud-${kebab(key)}`] = value;
  }
  variables["--touch-button"] = palette.hud.button!;
  variables["--touch-button-text"] = palette.hud.buttonText!;
  return variables;
}

export function applyTheme(root: StyleTarget, palette: Palette = defaultPalette): void {
  for (const [name, value] of Object.entries(themeVariables(palette))) {
    root.style.setProperty(name, value);
  }
}

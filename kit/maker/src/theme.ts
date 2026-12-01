// Writes the palette into CSS custom properties. `styles.css` uses only
// these, so colours live in `palette.ts` and nowhere else.

import { palette } from "./palette.js";

/** `canvasGround` becomes `--maker-canvas-ground`. */
export function cssVariableName(key: string): string {
  return `--maker-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** Every palette colour under its custom property name. */
export function themeVariables(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(palette)) vars[cssVariableName(key)] = value;
  return vars;
}

/** Anything with `style.setProperty`, such as `document.documentElement`. */
export interface ThemeTarget {
  style: { setProperty(name: string, value: string): void };
}

export function applyTheme(target: ThemeTarget): void {
  for (const [name, value] of Object.entries(themeVariables())) target.style.setProperty(name, value);
}

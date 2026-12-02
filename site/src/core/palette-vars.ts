import { palette } from "./palette.js";

/** CSS custom properties that carry every palette colour to styles.css. */
export function paletteVariables(): Record<string, string> {
  return {
    "--band-bg": palette.band.background,
    "--band-text": palette.band.text,
    "--band-button": palette.band.button,
    "--band-button-text": palette.band.buttonText,
    "--band-focus": palette.band.focusRing,
    "--page-bg": palette.page.background,
    "--page-panel": palette.page.panel,
    "--page-text": palette.page.text,
    "--page-text-muted": palette.page.textMuted,
    "--page-button": palette.page.button,
    "--page-button-text": palette.page.buttonText,
    "--page-error-text": palette.page.errorText,
    "--page-error-bg": palette.page.errorBackground,
    "--page-focus": palette.page.focusRing,
    "--page-rule": palette.page.rule,
  };
}

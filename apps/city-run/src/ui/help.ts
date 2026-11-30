// The short driving help. index.html shows the same words in its #help
// section; tests/help.test.ts fails when the two differ.

export const HELP_TITLE = "How to play";

export const HELP_TEXT =
  "Steer with the arrow keys or W A S D. Space brakes. M opens the map. " +
  "Escape closes it. Enter starts the next run.";

export function helpText(): string {
  return HELP_TEXT;
}

// The short driving help. The words come from the voice layer. index.html
// shows the keyboard wording in its #help section; tests/help.test.ts fails
// when the two differ.
import { helpKeyboard, helpTitle } from "../voice.js";

export const HELP_TITLE = helpTitle();

export const HELP_TEXT = helpKeyboard();

export function helpText(): string {
  return HELP_TEXT;
}

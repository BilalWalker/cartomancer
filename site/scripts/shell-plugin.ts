import type { Plugin } from "vite";
import { pageVoice } from "../src/core/page-voice.js";
import { renderShell } from "../src/core/shell.js";

export const SHELL_MARKER = "<!--shell-->";

/** Writes the Page_Voice shell into index.html at the marker. */
export function injectShell(html: string): string {
  return html.replace(SHELL_MARKER, renderShell(pageVoice));
}

export function shellPlugin(): Plugin {
  return {
    name: "site-shell",
    transformIndexHtml: { order: "pre", handler: injectShell },
  };
}

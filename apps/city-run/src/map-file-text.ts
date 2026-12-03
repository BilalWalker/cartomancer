// The text of a map file, written tightly. A map of a few thousand roads,
// buildings and ground shapes is mostly numbers; with two spaces of
// indentation and one number per line the file is three times as long as it
// needs to be. Here every item of a list is one line without spaces, and
// each list has its own block, so the file is small and a change still
// shows up line by line. Any JSON reader reads it as before.
import type { MapFile } from "@kit/index.js";

/** The text of a map file: one line per item of each list, ending with one newline. */
export function mapFileText(map: MapFile): string {
  const lines: string[] = ["{"];
  const entries = Object.entries(map as unknown as Record<string, unknown>).filter(([, value]) => value !== undefined);
  entries.forEach(([key, value], index) => {
    const comma = index === entries.length - 1 ? "" : ",";
    if (Array.isArray(value) && value.length > 0) {
      lines.push(`${JSON.stringify(key)}:[`);
      value.forEach((item, k) => lines.push(JSON.stringify(item) + (k === value.length - 1 ? "" : ",")));
      lines.push(`]${comma}`);
    } else {
      lines.push(`${JSON.stringify(key)}:${JSON.stringify(value)}${comma}`);
    }
  });
  lines.push("}");
  return lines.join("\n") + "\n";
}

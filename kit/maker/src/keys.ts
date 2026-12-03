// The one key table of the Map_Maker. The tool machine reads it, and the
// help text (voice file, later) is built from it. Rows hold key names and
// action ids only; words for the help come from the voice file.
// Only the Select, Road, Place, Area and Block Tools are wired so far; the other Tools have a
// key here already so that the table is complete.

export type ToolId = "select" | "road" | "place" | "area" | "block" | "building" | "picture";

export interface ToolKey {
  tool: ToolId;
  key: string;
}

export const TOOL_KEYS: readonly ToolKey[] = [
  { tool: "select", key: "V" },
  { tool: "road", key: "R" },
  { tool: "place", key: "P" },
  { tool: "area", key: "A" },
  { tool: "block", key: "B" },
  { tool: "building", key: "G" },
  { tool: "picture", key: "I" },
];

/** Tools the tool machine handles at present. */
export const WIRED_TOOLS: readonly ToolId[] = ["select", "road", "place", "area", "block", "building"];

export type KeyAction =
  | { type: "tool"; tool: ToolId }
  | { type: "point" }
  | { type: "finish" }
  | { type: "cancel" }
  | { type: "arrow"; dx: -1 | 0 | 1; dy: -1 | 0 | 1; steps: 1 | 10 }
  | { type: "next"; backwards: boolean }
  | { type: "delete" }
  | { type: "insert" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "zoom"; dir: "in" | "out" | "fit" }
  | { type: "help" };

export interface KeyRow {
  /** Normalised key combination, as `comboOf` writes it. */
  combo: string;
  action: KeyAction;
}

const arrows: Array<[string, -1 | 0 | 1, -1 | 0 | 1]> = [
  ["ArrowLeft", -1, 0],
  ["ArrowRight", 1, 0],
  ["ArrowUp", 0, -1],
  ["ArrowDown", 0, 1],
];

export const KEY_TABLE: readonly KeyRow[] = [
  ...TOOL_KEYS.map((t): KeyRow => ({ combo: t.key, action: { type: "tool", tool: t.tool } })),
  { combo: "Space", action: { type: "point" } },
  { combo: "Enter", action: { type: "finish" } },
  { combo: "Escape", action: { type: "cancel" } },
  ...arrows.map(([name, dx, dy]): KeyRow => ({ combo: name, action: { type: "arrow", dx, dy, steps: 1 } })),
  ...arrows.map(([name, dx, dy]): KeyRow => ({ combo: `Shift+${name}`, action: { type: "arrow", dx, dy, steps: 10 } })),
  { combo: "Tab", action: { type: "next", backwards: false } },
  { combo: "Shift+Tab", action: { type: "next", backwards: true } },
  { combo: "Delete", action: { type: "delete" } },
  { combo: "Backspace", action: { type: "delete" } },
  { combo: "Insert", action: { type: "insert" } },
  { combo: "Ctrl+Z", action: { type: "undo" } },
  { combo: "Ctrl+Y", action: { type: "redo" } },
  { combo: "Ctrl+Shift+Z", action: { type: "redo" } },
  { combo: "+", action: { type: "zoom", dir: "in" } },
  { combo: "-", action: { type: "zoom", dir: "out" } },
  { combo: "0", action: { type: "zoom", dir: "fit" } },
  { combo: "?", action: { type: "help" } },
];

export interface KeyInput {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  meta?: boolean;
}

/** The normalised combination for a key event: `Ctrl+Shift+Z`, `Shift+ArrowLeft`, `V`, `Space`. */
export function comboOf(input: KeyInput): string {
  const ctrl = input.ctrl === true || input.meta === true;
  let key = input.key;
  if (key === " ") key = "Space";
  else if (key === "=") key = "+";
  else if (key.length === 1) key = key.toUpperCase();
  const shift = input.shift === true && (key.length > 1 || ctrl);
  return `${ctrl ? "Ctrl+" : ""}${shift ? "Shift+" : ""}${key}`;
}

/** The action for a key event, or null when the table has none. */
export function actionFor(input: KeyInput): KeyAction | null {
  const combo = comboOf(input);
  const row = KEY_TABLE.find((r) => r.combo === combo);
  return row ? row.action : null;
}

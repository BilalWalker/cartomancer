// Keyboard use of every Tool: the key table, the help words, the keyboard
// path of each wired Tool, Tab over items and area corners, the tab order.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KEY_TABLE, TOOL_KEYS, WIRED_TOOLS } from "../src/keys.js";
import type { ToolId } from "../src/keys.js";
import { createToolState, step, tabIndexOf, tabList } from "../src/model/tool-machine.js";
import type { ToolEvent, ToolState } from "../src/model/tool-machine.js";
import { helpRows } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

const key = (k: string, extra: { shift?: boolean; ctrl?: boolean } = {}): ToolEvent => ({ type: "key", key: k, ...extra });

function play(start: ToolState, events: ToolEvent[]): { state: ToolState; commands: string[]; hints: string[] } {
  let state = start;
  const commands: string[] = [];
  const hints: string[] = [];
  for (const e of events) {
    const r = step(state, e);
    state = r.state;
    commands.push(...r.commands.map((c) => (c.type === "commit" ? `commit:${c.label}` : c.type)));
    hints.push(...r.hints.map((h) => h.code));
  }
  return { state, commands, hints };
}

const tool = (id: ToolId): ToolState => {
  const key0 = TOOL_KEYS.find((t) => t.tool === id)!.key;
  return step(createToolState(emptyDocument()), key(key0)).state;
};

describe("key table and help words", () => {
  it("every KEY_TABLE row has a help line that names its combination", () => {
    const listed = new Set(helpRows.flatMap((r) => r.keys));
    for (const row of KEY_TABLE) expect(listed.has(row.combo), row.combo).toBe(true);
    for (const row of helpRows) expect(row.does.length, row.keys.join()).toBeGreaterThan(0);
  });

  it("every help line names only combinations of the table", () => {
    const table = new Set(KEY_TABLE.map((r) => r.combo));
    for (const row of helpRows) for (const k of row.keys) expect(table.has(k), k).toBe(true);
  });

  it("every wired Tool has a key that chooses it", () => {
    for (const id of WIRED_TOOLS) {
      const row = TOOL_KEYS.find((t) => t.tool === id);
      expect(row, id).toBeDefined();
      expect(tool(id).tool).toBe(id);
    }
  });
});

describe("keyboard path of each Tool", () => {
  it("Road: arrows, Space, Space, Enter make a road; Shift moves ten steps", () => {
    const start = tool("road");
    const x0 = start.cursor.x;
    const r = play(start, [key("ArrowRight", { shift: true }), key(" "), key("ArrowRight", { shift: true }), key(" "), key("Enter")]);
    expect(r.state.cursor.x - x0).toBe(200);
    expect(r.commands).toContain("commit:road");
    expect(r.state.doc.roads).toHaveLength(1);
  });

  it("Place: arrows then Space asks for a place at the cursor", () => {
    const start = tool("place");
    const r = play(start, [key("ArrowDown"), key(" ")]);
    expect(r.commands).toContain("askPlace");
    const asked = step(step(start, key("ArrowDown")).state, key(" ")).commands[0]!;
    expect(asked).toMatchObject({ type: "askPlace", at: { x: start.cursor.x, y: start.cursor.y + 10 } });
  });

  it("Area: Space three times and Enter make a blocked area; Escape cancels", () => {
    const r = play(tool("area"), [
      key(" "),
      key("ArrowRight", { shift: true }),
      key(" "),
      key("ArrowDown", { shift: true }),
      key(" "),
      key("Enter"),
    ]);
    expect(r.commands).toContain("commit:area");
    expect(r.state.doc.blockedAreas).toHaveLength(1);
    const c = play(tool("area"), [key(" "), key("ArrowRight"), key(" "), key("Escape")]);
    expect(c.state.drawing).toEqual([]);
    expect(c.state.doc.blockedAreas).toHaveLength(0);
  });

  it("Block: Space drops a block at the cursor", () => {
    const r = play(tool("block"), [key("ArrowLeft", { shift: true }), key(" ")]);
    expect(r.commands).toContain("commit:block");
    expect(r.state.doc.props).toHaveLength(1);
  });

  it("Select: Tab selects, arrows move the selection, Delete removes it", () => {
    const made = play(tool("road"), [key(" "), key("ArrowRight", { shift: true }), key(" "), key("Enter")]).state;
    const sel = play({ ...made, tool: "select" }, [key("Tab"), key("ArrowRight"), key("Delete")]);
    expect(sel.commands).toEqual(["commit:move", "commit:delete"]);
  });
});

describe("Tab over items and area corners", () => {
  function withArea(): ToolState {
    return play(tool("area"), [
      key(" "),
      key("ArrowRight", { shift: true }),
      key(" "),
      key("ArrowDown", { shift: true }),
      key(" "),
      key("Enter"),
      key("Escape"),
    ]).state;
  }

  it("lists the corners after the selected area only", () => {
    const s = withArea();
    expect(tabList(s.doc, null).every((r) => r.vertex === undefined)).toBe(true);
    const area = tabList(s.doc, null).find((r) => r.type === "area")!;
    const list = tabList(s.doc, area);
    expect(list.filter((r) => r.vertex !== undefined)).toHaveLength(3);
    expect(tabIndexOf(list, { ...area, vertex: 1 })).toBe(tabIndexOf(list, area) + 2);
  });

  it("Tab walks the area, then each corner, then leaves; Shift+Tab walks back", () => {
    const s: ToolState = { ...withArea(), tool: "select", selection: null };
    const seen: Array<number | undefined> = [];
    let state: ToolState = s;
    for (let i = 0; i < 4; i += 1) {
      state = step(state, key("Tab")).state;
      seen.push(state.selection?.vertex);
    }
    expect(seen).toEqual([undefined, 0, 1, 2]);
    const moved = step(state, key("ArrowRight"));
    expect(moved.commands.map((c) => c.type)).toEqual(["commit"]);
    const back = step(state, key("Tab", { shift: true })).state;
    expect(back.selection?.vertex).toBe(1);
  });
});

describe("focus and tab order of the page", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

  it("uses no positive tabindex, so the order is the page order", () => {
    expect(html).not.toMatch(/tabindex="[1-9]/);
  });

  it("the editor canvas can take focus and every control shows a focus mark", () => {
    expect(html).toMatch(/<canvas id="editor-canvas" tabindex="0"/);
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px solid/);
  });
});

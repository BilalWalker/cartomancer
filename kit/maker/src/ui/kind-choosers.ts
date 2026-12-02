// The two kind lists beside the tool hint: one for the Blocked area tool, one
// for the Block tool. Each is shown only while its tool is active. A change
// is sent to the tool machine as a choice; nothing else is rebuilt.

import type { BlockedAreaKind } from "@kit/index.js";
import { AREA_KINDS } from "../model/areas.js";
import { BLOCK_KINDS } from "../model/props.js";
import type { BlockKind } from "../model/props.js";
import type { Choice, ToolState } from "../model/tool-machine.js";
import { areaKindNames, blockKindNames, chooserLabels } from "../voice.js";
import type { BoxLike, FieldLike, TextLike } from "./dom-like.js";

export interface KindChooserElements {
  /** The label with its list, shown only while the tool is active. */
  row: BoxLike;
  labelText: TextLike;
  list: FieldLike & { appendChild(child: unknown): unknown };
}

export interface KindChoosersDeps {
  area: KindChooserElements;
  block: KindChooserElements;
  createOption: (value: string, label: string) => unknown;
  choose: (choice: Choice) => void;
  focusCanvas: () => void;
}

export interface KindChoosers {
  /** Shows the list of the active tool, with the kind the machine holds. */
  sync(state: Pick<ToolState, "tool" | "areaKind" | "blockKind">): void;
}

interface KeyLike {
  key: string;
  preventDefault?(): void;
}

export function mountKindChoosers(deps: KindChoosersDeps): KindChoosers {
  const fill = (el: KindChooserElements, label: string, kinds: readonly string[], names: Record<string, string>): void => {
    el.labelText.textContent = label;
    for (const kind of kinds) el.list.appendChild(deps.createOption(kind, names[kind] ?? kind));
  };
  fill(deps.area, chooserLabels.area, AREA_KINDS, areaKindNames);
  fill(deps.block, chooserLabels.block, BLOCK_KINDS, blockKindNames);
  deps.area.row.hidden = true;
  deps.block.row.hidden = true;

  deps.area.list.addEventListener("change", () => {
    deps.choose({ areaKind: deps.area.list.value as BlockedAreaKind });
  });
  deps.block.list.addEventListener("change", () => {
    deps.choose({ blockKind: deps.block.list.value as BlockKind });
  });
  for (const el of [deps.area, deps.block]) {
    el.list.addEventListener("keydown", ((event: KeyLike) => {
      if (event.key !== "Escape") return;
      event.preventDefault?.();
      deps.focusCanvas();
    }) as (event: never) => void);
  }

  return {
    sync(state): void {
      const area = state.tool === "area";
      const block = state.tool === "block";
      if (deps.area.row.hidden === area) deps.area.row.hidden = !area;
      if (deps.block.row.hidden === block) deps.block.row.hidden = !block;
      if (deps.area.list.value !== state.areaKind) deps.area.list.value = state.areaKind;
      if (deps.block.list.value !== state.blockKind) deps.block.list.value = state.blockKind;
    },
  };
}

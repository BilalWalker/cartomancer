// The two kind lists beside the tool hint: one for the Blocked area tool, one
// for the Block tool. The Block tool's list ends with the ready-made
// landmarks: choosing one makes the next click drop that landmark. Each is shown only while its tool is active. A change
// is sent to the tool machine as a choice; nothing else is rebuilt.

import type { BlockedAreaKind } from "@kit/index.js";
import { AREA_KINDS } from "../model/areas.js";
import { isLandmarkKind, LANDMARK_KINDS } from "../model/landmarks.js";
import type { LandmarkKind } from "../model/landmarks.js";
import { BLOCK_KINDS } from "../model/props.js";
import type { BlockKind } from "../model/props.js";
import type { Choice, ToolState } from "../model/tool-machine.js";
import { areaKindNames, blockKindNames, chooserLabels, landmarkNames } from "../voice.js";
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
  sync(state: Pick<ToolState, "tool" | "areaKind" | "blockKind" | "blockLandmark">): void;
}

/** The value of a landmark in the Block tool's list; a kind of block is its own value. */
export function landmarkValue(kind: LandmarkKind): string {
  return ["landmark", kind].join(":");
}

/** The landmark a value of the Block tool's list names, or null for a kind of block. */
export function landmarkOfValue(value: string): LandmarkKind | null {
  const kind = value.startsWith(landmarkValue("" as LandmarkKind)) ? value.slice(landmarkValue("" as LandmarkKind).length) : "";
  return isLandmarkKind(kind) ? kind : null;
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
  for (const kind of LANDMARK_KINDS) deps.block.list.appendChild(deps.createOption(landmarkValue(kind), landmarkNames[kind]));
  deps.area.row.hidden = true;
  deps.block.row.hidden = true;

  deps.area.list.addEventListener("change", () => {
    deps.choose({ areaKind: deps.area.list.value as BlockedAreaKind });
  });
  deps.block.list.addEventListener("change", () => {
    const landmark = landmarkOfValue(deps.block.list.value);
    if (landmark !== null) deps.choose({ blockLandmark: landmark });
    else deps.choose({ blockKind: deps.block.list.value as BlockKind });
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
      const blockValue = state.blockLandmark !== null ? landmarkValue(state.blockLandmark) : state.blockKind;
      if (deps.block.list.value !== blockValue) deps.block.list.value = blockValue;
    },
  };
}

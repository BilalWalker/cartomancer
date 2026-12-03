// The building designer: a panel beside the map where the user shapes a
// building from a ready-made design or one of their own (footprint, base
// height, tiers, roof, colours), sees it turn in a small tilted view drawn
// by the graphics card, saves it to "My buildings", and hands it to the
// Building tool. The Building tool's row gets a list of the same designs.

import { Engine, isViewError, MAX_BUILDING_TIERS, saveMap } from "@kit/index.js";
import type { EngineMap, FullMapHandle, FullMapMountOptions, ViewError } from "@kit/index.js";
import { checkDesign, DESIGN_KINDS, designHeight, PRESET_IDS, PRESETS, ROOFS, shapeOf } from "../model/designs.js";
import type { BuildingDesign, PresetId } from "../model/designs.js";
import type { AutosaveStorage } from "../model/autosave.js";
import { loadMyBuildings, saveMyBuildings, withDesign } from "../model/my-buildings.js";
import type { Choice } from "../model/tool-machine.js";
import { designer as say, designKindNames, presetNames, roofNames, viewError } from "../voice.js";
import { TRY_BLOCK_DETAIL } from "./try-panel.js";

export interface DesignerDeps {
  page: Document;
  /** The Building tool's row: the list of designs and the button that opens the designer. */
  row: HTMLElement;
  list: HTMLSelectElement;
  openButton: HTMLButtonElement;
  panel: HTMLElement;
  canvas: HTMLCanvasElement;
  turnLeft: HTMLButtonElement;
  turnRight: HTMLButtonElement;
  start: HTMLSelectElement;
  name: HTMLInputElement;
  kind: HTMLSelectElement;
  width: HTMLInputElement;
  depth: HTMLInputElement;
  height: HTMLInputElement;
  tiers: HTMLElement;
  addTier: HTMLButtonElement;
  roof: HTMLSelectElement;
  spire: HTMLInputElement;
  roofColour: HTMLInputElement;
  wallColour: HTMLInputElement;
  message: HTMLElement;
  use: HTMLButtonElement;
  save: HTMLButtonElement;
  remove: HTMLButtonElement;
  close: HTMLButtonElement;
  storage: AutosaveStorage;
  /** Tells the tool machine (the Building tool and its design). */
  choose: (choice: Choice) => void;
  /** `mountFullMap`, so tests can stand in for it. */
  mount: (canvas: HTMLCanvasElement, engine: Engine, options: FullMapMountOptions) => FullMapHandle | ViewError;
}

export interface Designer {
  /** Shows the Building tool's row while that tool is active. */
  syncTool(tool: string): void;
  readonly isOpen: boolean;
}

/** A colour that draws nothing. */
const CLEAR = "#00000000";

/** The value of a design in the lists: "" for the style of the Buildings list, a preset, or one of My buildings. */
const presetValue = (id: PresetId): string => ["preset", id].join(":");
const mineValue = (index: number): string => ["mine", String(index)].join(":");

export function mountDesigner(deps: DesignerDeps): Designer {
  let mine = loadMyBuildings(deps.storage);
  let current: BuildingDesign = { ...PRESETS.cube, tiers: [] };
  let handle: FullMapHandle | undefined;
  const engine = new Engine();

  const option = (value: string, label: string): HTMLOptionElement => {
    const o = deps.page.createElement("option");
    o.value = value;
    o.textContent = label;
    return o;
  };
  const group = (label: string): HTMLOptGroupElement => {
    const g = deps.page.createElement("optgroup");
    g.label = label;
    return g;
  };

  /** The design a list value names, or undefined for the style of the list. */
  const designOf = (value: string): BuildingDesign | undefined => {
    const [type, rest] = value.split(":");
    if (type === "preset" && (PRESET_IDS as readonly string[]).includes(rest ?? "")) return PRESETS[rest as PresetId];
    if (type === "mine") return mine[Number(rest)];
    return undefined;
  };

  /** Fills a list with the ready-made designs and My buildings; the tool's list starts with the style. */
  const fillList = (list: HTMLSelectElement, withStyle: boolean): void => {
    const kept = list.value;
    list.textContent = "";
    if (withStyle) list.appendChild(option("", say.styleOfList));
    const presets = group(say.presetGroup);
    for (const id of PRESET_IDS) presets.appendChild(option(presetValue(id), presetNames[id]));
    list.appendChild(presets);
    if (mine.length > 0) {
      const own = group(say.mineGroup);
      mine.forEach((d, i) => own.appendChild(option(mineValue(i), d.name)));
      list.appendChild(own);
    }
    if (Array.from(list.options).some((o) => o.value === kept)) list.value = kept;
  };
  const fillLists = (): void => {
    fillList(deps.list, true);
    fillList(deps.start, false);
  };

  for (const kind of DESIGN_KINDS) deps.kind.appendChild(option(kind, designKindNames[kind]));
  for (const roof of ROOFS) deps.roof.appendChild(option(roof, roofNames[roof]));
  fillLists();

  const tell = (text: string): void => {
    deps.message.textContent = text;
  };

  /** A tier's row: its step-in and its height, and a button that removes it. */
  const tierRow = (index: number, inset: number, height: number): HTMLElement => {
    const row = deps.page.createElement("div");
    row.className = "designer-tier";
    const field = (label: string, value: number, min: number): HTMLInputElement => {
      const input = deps.page.createElement("input");
      input.type = "number";
      input.min = String(min);
      input.max = "200";
      input.step = "1";
      input.value = String(value);
      input.setAttribute("aria-label", label);
      input.addEventListener("input", changed);
      row.appendChild(input);
      return input;
    };
    field(say.tierInset(index + 1), inset, 0).dataset["part"] = "inset";
    field(say.tierHeight(index + 1), height, 1).dataset["part"] = "height";
    const remove = deps.page.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", say.removeTier(index + 1));
    remove.addEventListener("click", () => {
      const tiers = readTiers();
      tiers.splice(index, 1);
      showTiers(tiers);
      changed();
    });
    row.appendChild(remove);
    return row;
  };
  const showTiers = (tiers: readonly { inset: number; height: number }[]): void => {
    deps.tiers.textContent = "";
    if (tiers.length > 0) {
      // The columns' names, once above the rows.
      const head = deps.page.createElement("div");
      head.className = "designer-tier-head";
      head.setAttribute("aria-hidden", "true");
      for (const text of [say.insetColumn, say.heightColumn]) {
        const cell = deps.page.createElement("span");
        cell.textContent = text;
        head.appendChild(cell);
      }
      deps.tiers.appendChild(head);
    }
    tiers.forEach((t, i) => deps.tiers.appendChild(tierRow(i, t.inset, t.height)));
    deps.addTier.disabled = tiers.length >= MAX_BUILDING_TIERS;
  };
  const readTiers = (): { inset: number; height: number }[] =>
    Array.from(deps.tiers.querySelectorAll<HTMLElement>(".designer-tier")).map((row) => ({
      inset: Number(row.querySelector<HTMLInputElement>('[data-part="inset"]')?.value),
      height: Number(row.querySelector<HTMLInputElement>('[data-part="height"]')?.value),
    }));

  /** Puts a design in the fields. */
  const show = (d: BuildingDesign): void => {
    deps.name.value = d.name;
    deps.kind.value = d.kind;
    deps.width.value = String(d.width);
    deps.depth.value = String(d.depth);
    deps.height.value = String(d.height);
    showTiers(d.tiers);
    deps.roof.value = d.roof;
    deps.spire.value = String(d.spireHeight);
    deps.roofColour.value = d.roofColor;
    deps.wallColour.value = d.wallColor;
  };

  /** The design the fields hold, or undefined when a field is not usable. */
  const read = (): BuildingDesign | undefined =>
    checkDesign({
      name: deps.name.value.trim(),
      kind: deps.kind.value,
      width: Number(deps.width.value),
      depth: Number(deps.depth.value),
      height: Number(deps.height.value),
      tiers: readTiers(),
      roof: deps.roof.value,
      spireHeight: Number(deps.spire.value || 0),
      roofColor: deps.roofColour.value,
      wallColor: deps.wallColour.value,
    });

  /** A map of one building on a patch of ground, for the preview. */
  const previewMap = (d: BuildingDesign): string => {
    // How far the frame reaches: the footprint, and room above it for the height in the tilted view.
    const reach = Math.max(d.width, d.depth) * 0.6 + designHeight(d) * 0.35;
    const map: EngineMap = {
      formatVersion: 1,
      nodes: [],
      roads: [],
      places: [],
      blockedAreas: [],
      props: [
        {
          id: "design",
          kind: d.kind,
          x: 0,
          y: 0,
          width: d.width,
          height: d.depth,
          rotationDegrees: 0,
          blockHeight: d.height,
          color: d.roofColor,
          sideColor: d.wallColor,
          ...(shapeOf(d) !== undefined ? { shape: shapeOf(d) } : {}),
        },
        // Two marks that draw nothing, at the corners of the frame: the view fits them, so the
        // whole height shows above the footprint, also when it fits again after a resize.
        { id: "frame-a", kind: "pad", x: -reach, y: -reach, width: 0.5, height: 0.5, rotationDegrees: 0, color: CLEAR },
        { id: "frame-b", kind: "pad", x: reach, y: reach, width: 0.5, height: 0.5, rotationDegrees: 0, color: CLEAR },
      ],
      // The outline colour is clear too: the marks have none, and the preview has no road.
      style: { colors: { roadOutline: CLEAR }, lineStyles: {} },
      usableRoadIds: new Set<string>(),
      blockedRoads: [],
    };
    return saveMap(map);
  };

  const preview = (d: BuildingDesign): void => {
    if (deps.panel.hidden) return;
    const loaded = engine.loadMap(previewMap(d));
    if ("errors" in loaded) return;
    // A view draws once the engine has a position; this one stands far outside the preview.
    const away = Math.max(d.width, d.depth, designHeight(d)) * 20;
    engine.feedPosition({ x: away, y: away, headingDegrees: 0 }, 0);
    if (handle === undefined) {
      const made = deps.mount(deps.canvas, engine, {
        tilted: true,
        tiltAngleDegrees: 55,
        renderer: "webgl",
        blockDetail: TRY_BLOCK_DETAIL,
        roadLabels: false,
      });
      if (isViewError(made)) {
        tell(viewError(made.message));
        return;
      }
      handle = made;
    }
    // The view takes the map on its next frame, so it is fitted again once it has it.
    const frame = (): void => {
      handle?.resize();
      handle?.fit();
    };
    frame();
    const view = deps.page.defaultView;
    view?.requestAnimationFrame(() => view.requestAnimationFrame(frame));
  };

  function changed(): void {
    const d = read();
    if (d === undefined) {
      tell(say.badField);
      return;
    }
    tell("");
    current = d;
    preview(d);
  }

  const open = (): void => {
    deps.panel.hidden = false;
    // Start from the design the tool's list names, or the cube.
    const from = designOf(deps.list.value) ?? PRESETS.cube;
    current = { ...from, tiers: from.tiers.map((t) => ({ ...t })) };
    show(current);
    preview(current);
    deps.name.focus();
  };

  for (const field of [deps.name, deps.width, deps.depth, deps.height, deps.spire, deps.roofColour, deps.wallColour]) {
    field.addEventListener("input", changed);
  }
  for (const list of [deps.kind, deps.roof]) list.addEventListener("change", changed);
  deps.start.addEventListener("change", () => {
    const from = designOf(deps.start.value);
    if (from === undefined) return;
    current = { ...from, tiers: from.tiers.map((t) => ({ ...t })) };
    show(current);
    changed();
  });
  deps.addTier.addEventListener("click", () => {
    const tiers = readTiers();
    if (tiers.length >= MAX_BUILDING_TIERS) {
      tell(say.tooManyTiers);
      return;
    }
    const last = tiers.at(-1);
    tiers.push({ inset: 3, height: last?.height ?? Math.max(4, Math.round(current.height / 2)) });
    showTiers(tiers);
    changed();
  });
  deps.turnLeft.addEventListener("click", () => handle?.rotateBy(-30));
  deps.turnRight.addEventListener("click", () => handle?.rotateBy(30));
  deps.openButton.addEventListener("click", open);
  deps.close.addEventListener("click", () => {
    deps.panel.hidden = true;
  });

  /** The current design with a name: its own, or the next free "My building n". */
  const named = (): BuildingDesign => {
    if (current.name !== "") return current;
    let n = mine.length + 1;
    while (mine.some((d) => d.name === say.unnamed(n))) n += 1;
    return { ...current, name: say.unnamed(n) };
  };

  deps.use.addEventListener("click", () => {
    const d = read();
    if (d === undefined) {
      tell(say.badField);
      return;
    }
    current = d;
    deps.choose({ buildingDesign: d });
    deps.choose({ tool: "building" });
    tell(say.chosen(d.name !== "" ? d.name : say.unnamed(mine.length + 1)));
  });
  deps.save.addEventListener("click", () => {
    const d = read();
    if (d === undefined) {
      tell(say.badField);
      return;
    }
    current = d;
    const toKeep = named();
    const next = withDesign(mine, toKeep);
    if (!saveMyBuildings(deps.storage, next)) {
      tell(say.notSaved);
      return;
    }
    mine = next;
    deps.name.value = toKeep.name;
    fillLists();
    deps.list.value = mineValue(mine.findIndex((m) => m.name === toKeep.name));
    deps.choose({ buildingDesign: toKeep });
    tell(say.saved(toKeep.name));
  });
  deps.remove.addEventListener("click", () => {
    const name = deps.name.value.trim();
    const next = mine.filter((d) => d.name !== name);
    if (next.length === mine.length || !saveMyBuildings(deps.storage, next)) return;
    mine = next;
    fillLists();
    tell(say.removed(name));
  });

  // The tool's list: a design from it is what the Building tool puts down.
  deps.list.addEventListener("change", () => {
    const d = designOf(deps.list.value);
    deps.choose({ buildingDesign: d ?? null });
  });

  return {
    syncTool(tool: string): void {
      const on = tool === "building";
      if (deps.row.hidden === on) deps.row.hidden = !on;
    },
    get isOpen(): boolean {
      return !deps.panel.hidden;
    },
  };
}

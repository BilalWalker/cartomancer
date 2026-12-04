// The one place of user-facing text of the Map_Maker. Plain, friendly words,
// second person, short sentences. Pure functions and constants; no other
// source file writes a sentence (a test scans for that).

import { MAX_MAP_SIZE, MIN_MAP_SIZE } from "./model/new-map.js";
import type { SizeErrorCode, SizeField, SizeProblem } from "./model/new-map.js";
import { MAX_CATEGORY_LENGTH, MAX_NAME_LENGTH } from "./model/places.js";
import type { PlaceErrorCode } from "./model/places.js";
import { isBlockProp } from "./model/props.js";
import type { PropErrorCode } from "./model/props.js";
import type { ImportNote } from "./model/serialize.js";
import type { HintCode } from "./model/tool-machine.js";
import type { Document, EditErrorCode, ItemRef, ListKind, Problem, ProblemCode } from "./model/types.js";
import type { ToolId } from "./keys.js";

// --- titles and buttons ----------------------------------------------------

export const titles = {
  app: "Map maker",
  site: "Cartomancer",
  tagline: "Draw a map, check it, try it, save it.",
  tools: "Tools",
  draw: "Your map",
  details: "Details",
  problems: "Problems",
  tryIt: "Try it",
  help: "Help",
  newMap: "New map",
  drawView: "Draw view",
  save: "Save and use",
} as const;

export const buttons = {
  newMap: "New",
  open: "Open",
  save: "Save map file",
  undo: "Undo",
  redo: "Redo",
  fillBuildings: "Fill streets with buildings",
  fillBuildingsWithin: "Fill streets inside the shape",
  clearBuildings: "Remove filled buildings",
  deleteGround: "Delete this ground shape",
  deleteGroundAll: "Delete it with what lies on it",
  groundFront: "Bring to front",
  groundBack: "Send to back",
  help: "Help",
  close: "Close",
  cancel: "Cancel",
  create: "Create map",
  discard: "Start a new map",
  startOver: "Start over",
  startOverYes: "Yes, start over",
  ignoreAutosave: "Start with an empty map instead",
  joinCrossings: "Join crossings",
  reverse: "Reverse direction",
  addPlace: "Add place",
  deletePlace: "Delete place",
  deleteArea: "Delete area",
  deleteBlock: "Delete block",
  blockPlainColour: "Use the map's colour",
  gridOn: "Grid on",
  gridOff: "Grid off",
  copySnippet: "Copy snippet",
} as const;

export const toolNames: Record<ToolId, string> = {
  select: "Select",
  road: "Road",
  place: "Place",
  area: "Blocked area",
  block: "Block",
  building: "Building",
  picture: "Picture",
};

export const roadKindNames = {
  main: "Main road",
  side: "Side road",
  footpath: "Footpath",
  corridor: "Corridor",
} as const;

export const placeIconNames = {
  none: "No icon",
  food: "Food and drink",
  shop: "Shop",
  park: "Park",
  civic: "Public building",
  depot: "Depot",
  star: "Star",
} as const;

export const fillStyleNames = {
  plain: "Plain",
  centre: "City centre",
  town: "Town",
  suburb: "Suburb",
  village: "Village",
} as const;

export const groundNames = {
  grass: "Ground: grass",
  park: "Ground: park lawn",
  wood: "Ground: wood",
  sand: "Ground: sand",
  water: "Ground: water (no barrier)",
  paved: "Ground: paving",
  rock: "Ground: rock",
} as const;

export const areaKindNames = {
  mountain: "Mountain",
  water: "Water",
  wall: "Wall",
} as const;

export const blockKindNames = {
  building: "Building",
  house: "House",
  tower: "Tower",
  "wall-block": "Wall block",
} as const;

/** The ready-made landmarks at the end of the Block tool's list. */
export const landmarkNames = {
  stadium: "Landmark: stadium",
  park: "Landmark: park with a pond",
  "car-park": "Landmark: car park",
  "container-yard": "Landmark: container yard",
  "tower-square": "Landmark: tower on a square",
  farm: "Landmark: farm",
} as const;

/** The labels of the kind lists beside the tool hint (not the Details fields). */
export const chooserLabels = {
  area: "Kind for new areas",
  block: "Kind for new blocks",
} as const;

export const fieldLabels = {
  blockKind: "Kind of block",
  blockWidth: "Width",
  blockDepth: "Depth",
  blockHeight: "Height of the block",
  blockRotation: "Rotation in degrees",
  blockColour: "Colour of the block",
  areaKind: "Kind of area",
  roadKind: "Kind of road",
  width: "Width",
  oneWay: "One way",
  nodeHeight: "Height of the road at this point",
  roadBridge: "Height of the street as a bridge",
  roadName: "Name of the street",
  roadSpeed: "How fast the street is",
  roadLine: "Centre line along the whole street",
  roadLineColour: "Colour of the centre line",
  gridStep: "Grid step",
  mapWidth: "Map width",
  mapHeight: "Map height",
  fileName: "File name",
  placeName: "Name of the place",
  placeCategory: "Category",
  groundColour: "Colour of the ground",
  groundCarry: "Move what lies on it with it",
  placeIcon: "Icon on the marker",
  placeColor: "Colour of the marker",
} as const;

// --- tool hints and status ---------------------------------------------------

export const toolHints: Record<ToolId, string> = {
  select: "Click to select. Drag to move. Delete removes.",
  road: "Click to add points. Click the last point again, double click, press Enter or pick another tool to finish. Escape cancels.",
  place: "Click where the place is, then name it. Space uses the cursor.",
  area: "Click each corner. Click the last corner again, double click, press Enter or pick another tool to finish. Escape cancels.",
  block: "Click to drop a block or a landmark. Set a block's size under Details.",
  building: "Click to put down the chosen building. It lines up with a road nearby. Design a building makes your own.",
  picture: "Choose a picture to trace over. It lies under the map, so you can draw over it with the other tools.",
};

export const status = {
  ready: "Ready. Pick a tool and start drawing.",
  nothingSelected: "Nothing is selected.",
  nothingToUndo: "There is nothing to undo.",
  nothingToRedo: "There is nothing to redo.",
  undone: "Undone.",
  redone: "Redone.",
  deleted: "Deleted.",
  moved: "Moved.",
  cornerAdded: "Corner added. Drag it, or move it with the arrow keys.",
  cornerRemoved: "Corner removed.",
  roadAdded: "Road added.",
  crossingsJoined: "Crossings joined.",
  roadChanged: "Road changed.",
  roadReversed: "Road turned around.",
  pointRaised: "Point raised. The roads that meet here slope up to it in the tilted view.",
  pointOnGround: "The point is on the ground again.",
  streetNoInnerPoints: "This street has no point between its two ends, so nothing was raised. Select an end point and give it a height.",
  centreLineOn: "Centre line added along the whole street.",
  streetNamed: "The whole street has this name now. Try it writes it along the street.",
  streetNameRemoved: "The street has no name now.",
  streetSpeedChanged: "The speed of the whole street changed. A route takes a fast street sooner than a slow one.",
  centreLineOff: "Centre line removed from the whole street.",
  centreLineColour: "Centre line colour changed.",
  placeAdded: "Place added.",
  placeRenamed: "Place renamed.",
  placeCategoryChanged: "Place category changed.",
  placeIconChanged: "Place icon changed.",
  buildingsNone: "No free lot along the streets, so no building was added.",
  buildingsNoneWithin: "No free lot along the streets inside the selected ground shape, so no building was added.",
  buildingsNoneToRemove: "The map has no filled buildings to remove.",
  placeColorChanged: "Place colour changed.",
  placeAddCancelled: "No place was added.",
  areaAdded: "Blocked area added.",
  areaChanged: "Blocked area changed.",
  groundChanged: "Ground shape changed.",
  groundCarryOn: "A ground shape you move now takes along the shapes and blocks that lie on it.",
  groundCarryOff: "A ground shape you move now moves alone.",
  groundToFront: "The ground shape now lies on top of the other ground shapes.",
  groundToBack: "The ground shape now lies under the other ground shapes.",
  groundAlreadyFront: "The ground shape already lies on top of the others.",
  groundAlreadyBack: "The ground shape already lies under the others.",
  blockAdded: "Block added.",
  landmarkAdded: "Landmark added. Its parts are ground shapes and blocks: select one to change it. Undo takes all of it away.",
  blockChanged: "Block changed.",
  blockColourChanged: "Block colour changed. The walls are a darker shade of it.",
  blockColourPlain: "The block has the colour of the map again.",
  blockColourAlreadyPlain: "The block already has the colour of the map.",
  nothingToJoin: "No roads cross without a shared point, so nothing was joined.",
  zoomLimitIn: "You can't zoom in any closer.",
  zoomLimitOut: "You can't zoom out any further.",
} as const;

export function statusViewProblem(message: string): string {
  return `The map could not be drawn. ${message}`;
}

export function statusDrawing(points: number): string {
  return points === 1
    ? "1 point so far. Click to add the next one."
    : `${points} points so far. Press Enter to finish.`;
}

export function statusSelected(kind: string, id: string): string {
  return `Selected ${kind} ${id}.`;
}

/** What each kind of item is called in a sentence. */
export const itemKindNames: Record<ListKind | "ground", string> = {
  node: "point",
  road: "road",
  place: "place",
  area: "blocked area",
  prop: "block",
  ground: "ground shape",
};

/**
 * The text a screen reader hears when the selection changes: what the item
 * is and the facts needed to find it. Says nothing is selected when the item
 * is gone.
 */
export function selectionText(doc: Document, ref: ItemRef): string {
  const round = (n: number): number => Math.round(n);
  switch (ref.type) {
    case "node": {
      const node = doc.nodes.find((n) => n.id === ref.id);
      if (!node) return status.nothingSelected;
      const roads = doc.roads.filter((r) => r.fromNodeId === node.id || r.toNodeId === node.id).length;
      const joined = roads === 0 ? "No road meets here." : roads === 1 ? "1 road meets here." : `${roads} roads meet here.`;
      const raised = typeof node.elevation === "number" && node.elevation > 0 ? `, ${round(node.elevation)} above the ground` : "";
      return `Point ${node.id} at ${round(node.x)}, ${round(node.y)}${raised}. ${joined}`;
    }
    case "road": {
      const road = doc.roads.find((r) => r.id === ref.id);
      if (!road) return status.nothingSelected;
      const way = road.oneWay === true ? ", one way" : "";
      const line = typeof road.centerLine === "string" && road.centerLine !== "" ? ", with a centre line" : "";
      const named = typeof road.name === "string" && road.name !== "" ? ` of ${road.name}` : "";
      return `${roadKindNames[road.kind]} ${road.id}${named}, ${round(road.width)} wide${way}${line}, from point ${road.fromNodeId} to point ${road.toNodeId}.`;
    }
    case "place": {
      const place = doc.places.find((p) => p.id === ref.id);
      if (!place) return status.nothingSelected;
      return `Place ${place.id}, "${place.name}", ${place.category}, at ${round(place.x)}, ${round(place.y)}.`;
    }
    case "area": {
      const area = doc.blockedAreas.find((a) => a.id === ref.id);
      if (!area) return status.nothingSelected;
      if (ref.vertex !== undefined) return `Corner ${ref.vertex + 1} of ${area.kind} area ${area.id}.`;
      return `Blocked area ${area.id}, ${area.kind}, ${area.polygon.length} corners.`;
    }
    case "ground": {
      const ground = (doc.groundAreas ?? []).find((g) => g.id === ref.id);
      if (!ground) return status.nothingSelected;
      if (ref.vertex !== undefined) return `Corner ${ref.vertex + 1} of ground shape ${ground.id}.`;
      return `Ground shape ${ground.id}, ${ground.polygon.length} corners. It blocks nothing.`;
    }
    case "prop": {
      const prop = doc.props.find((p) => p.id === ref.id);
      if (!prop) return status.nothingSelected;
      if (!isBlockProp(prop)) {
        return `Item ${prop.id}, ${prop.kind}, at ${round(prop.x)}, ${round(prop.y)}. It came with the file and is kept unchanged.`;
      }
      const tall = prop.blockHeight === undefined ? "" : `, ${round(prop.blockHeight)} high`;
      return `Block ${prop.id}, ${prop.kind}, ${round(prop.width)} by ${round(prop.height)}${tall}, at ${round(prop.x)}, ${round(prop.y)}.`;
    }
  }
}

export function statusTool(tool: ToolId): string {
  return `${toolNames[tool]} tool. ${toolHints[tool]}`;
}

export function statusGrid(on: boolean, step: number): string {
  return on ? `Grid on. Points snap every ${step} units.` : "Grid off.";
}

/** One line of the Problems list: its number, its kind and the sentence. */
export function problemRowText(number: number, kind: string, sentence: string): string {
  return `${number}. ${kind}: ${sentence}`;
}

export function statusSaved(fileName: string, problemCount: number): string {
  return problemCount === 0
    ? `Saved ${fileName}. Your map has no problems.`
    : `Saved ${fileName}. Your map still has ${problemCount} ${problemCount === 1 ? "problem" : "problems"}.`;
}

export const statusCopied = "The snippet is copied.";

export const statusCopyFailed = "The snippet could not be copied. Select the text and copy it yourself.";

export function statusNewMap(width: number, height: number): string {
  return `New map made, ${width} by ${height}.`;
}

export const statusNewMapCancelled = "No new map was made. Your map is unchanged.";

const sizeFieldNames: Record<SizeField, string> = { width: "map width", height: "map height" };

/** The sentence for one wrong field of the New map dialog. It names the field. */
export function newMapError(field: SizeField, code: SizeErrorCode): string {
  const name = sizeFieldNames[field];
  const rule = `Use a whole number from ${MIN_MAP_SIZE} to ${MAX_MAP_SIZE}.`;
  switch (code) {
    case "empty":
      return `The ${name} is empty. ${rule}`;
    case "not-number":
      return `The ${name} is not a number. ${rule}`;
    case "not-whole":
      return `The ${name} is not a whole number. ${rule}`;
    case "out-of-range":
      return `The ${name} is out of range. ${rule}`;
  }
}

/** All wrong fields in one text, with the reassurance that nothing changed. */
export function newMapErrors(problems: readonly SizeProblem[]): string {
  return `${problems.map((p) => newMapError(p.field, p.code)).join(" ")} Your map is unchanged.`;
}

export function statusOpened(name: string): string {
  return `Opened ${name}.`;
}

export const narrowNote = "Editing needs a wider screen. You can look at the map, try it and save it here.";

// --- problems --------------------------------------------------------------

export const noProblems = "No problems. Your map is ready to try.";

/** Shown in the Problems panel while the Check runs. */
export const checking = "Checking...";

export function problemCount(count: number): string {
  if (count === 0) return noProblems;
  return count === 1 ? "1 problem in your map." : `${count} problems in your map.`;
}

function str(problem: Problem, key: string): string {
  const value = problem.params[key];
  return value === undefined ? "" : String(value);
}

function withKitMessage(sentence: string, message: string): string {
  return message === "" ? sentence : `${sentence} ${message}`;
}

/** Where a Problem is on the map, in the same units the selection text uses. */
function whereText(p: Problem): string {
  return `near ${Math.round(p.at.x)}, ${Math.round(p.at.y)}`;
}

const problemWriters: Record<ProblemCode, (p: Problem) => string> = {
  "kit-error": (p) => withKitMessage("The map has an error you need to fix before you save.", str(p, "message")),
  "blocked-road": (p) =>
    `The road ${whereText(p)} (${p.item?.id ?? ""}) goes through a blocked area, so it can't be used. Move the road or the area.`,
  "cut-off-place": (p) =>
    `You can't get from "${str(p, "fromName")}" to "${str(p, "toName")}". Join their roads, or check the one-way roads.`,
  "far-place": (p) =>
    `"${str(p, "name")}" is ${str(p, "distance")} units from the nearest road. Move it closer to a road.`,
  "no-road": () => "Your map has places but no usable road. Draw a road first.",
  "loose-node": (p) => `The point ${whereText(p)} (${p.item?.id ?? ""}) has no road. Delete it, or draw a road to it.`,
  crossing: (p) =>
    `Two roads cross ${whereText(p)} without a shared point (${p.item?.id ?? ""} and ${str(p, "otherRoadId")}). Choose "${buttons.joinCrossings}".`,
  "same-name": (p) => `Two places are called "${str(p, "name")}". That works, but it can be confusing.`,
};

/** The kit's own sentence for a Problem, kept for a detail line. Empty when there is none. */
export function problemDetail(p: Problem): string {
  return p.code === "blocked-road" || p.code === "cut-off-place" ? str(p, "message") : "";
}

/** The sentence for a Problem. Kit messages are kept as the kit wrote them. */
export function problem(p: Problem): string {
  return problemWriters[p.code](p);
}

/** All Problem codes that have a sentence, for the voice test. */
export const problemCodes = Object.keys(problemWriters) as ProblemCode[];

export const problemKindLabels: Record<ProblemCode, string> = {
  "kit-error": "Error",
  "blocked-road": "Blocked road",
  "cut-off-place": "Cut-off place",
  "far-place": "Far place",
  "no-road": "No road",
  "loose-node": "Loose end",
  crossing: "Crossing",
  "same-name": "Same name",
};

// --- errors, hints and notes ---------------------------------------------------

export const editErrors: Record<EditErrorCode, string> = {
  "bad-number": "That number does not work. Use a number above zero.",
};

export function editError(code: EditErrorCode): string {
  return editErrors[code];
}

/** The speeds a street may have, as the Road fields name them. */
export const streetSpeedNames = {
  slow: "Slow (a path)",
  plain: "Ordinary street",
  main: "Main street",
  highway: "Highway",
} as const;

/** What is wrong with the name of a street, in plain words. The old name is kept. */
export const streetErrors = {
  "name-long": "A street name can be 40 characters long at most. The old name is kept.",
} as const;

/** What is wrong with the height of a point, in plain words. The old value is kept. */
export const nodeErrors = {
  "bad-height": "The height must be a number, 0 or more. The old value is kept.",
} as const;

/** What the height of a point does, under its field. */
export const nodeHeightNote =
  "0 is the ground. Raise the points of a bridge and its roads stand above the ground in the tilted view.";

/** What the bridge height of a street does, under its field. */
export const roadBridgeNote =
  "Raises every point between the two ends of the street. The ends stay, so the road slopes up from them.";

/** The status line after a street was raised or put back on the ground. */
export function streetRaised(points: number): string {
  return points === 1 ? "1 point of the street changed height." : `${points} points of the street changed height.`;
}

/** The name of the point fields for a screen reader. */
export const nodeDetailsLabel = "Point";

/** What is wrong with a Place's name or category, in plain words. */
export const placeErrors: Record<PlaceErrorCode, string> = {
  "name-empty": `The name is empty. Type 1 to ${MAX_NAME_LENGTH} characters that are not only spaces.`,
  "name-long": `The name is longer than ${MAX_NAME_LENGTH} characters. Make it shorter.`,
  "category-empty": `The category is empty. Pick one from the list, or type 1 to ${MAX_CATEGORY_LENGTH} characters.`,
  "category-long": `The category is longer than ${MAX_CATEGORY_LENGTH} characters. Make it shorter.`,
  "bad-number": editErrors["bad-number"],
};

/** The error for the add dialog or the Details panel; it says that nothing changed. */
export function placeError(code: PlaceErrorCode, when: "add" | "change"): string {
  return `${placeErrors[code]} ${when === "add" ? status.placeAddCancelled : "The place is unchanged."}`;
}

/** What is wrong with a block's size, height, rotation or colour, in plain words. The old value is kept. */
export const propErrors = {
  "bad-size": "The width and depth must be a number above 0, up to 100000. The old value is kept.",
  "bad-block-height": "The height must be a number from 0 to 100000. The old value is kept.",
  "bad-rotation": "The rotation must be a number of degrees from -360 to 360. The old value is kept.",
  "bad-colour": "That is not a colour. The old colour is kept.",
} as const satisfies Partial<Record<PropErrorCode, string>>;

/** Hints the tool machine gives while you draw. */
export const toolMachineHints: Record<HintCode, string> = {
  "doubled-point": "You clicked the same spot twice, so one click was ignored.",
  overlap: "A road is already there, so no second road was added.",
  "outside-area": "That spot is outside your map. Click inside the border.",
  "road-needs-two-points": "A road needs at least two different points. Keep clicking, or press Escape to stop.",
  "bad-number": editErrors["bad-number"],
  "area-needs-three-points": "An area needs 3 points. Keep clicking, or press Escape to stop.",
  "bad-kind": "That kind is not known. Choose one from the list.",
  ...propErrors,
  "prop-kept": "This item came with the file and is kept unchanged. Only blocks can be changed here.",
  "shape-keeps-three-corners": "A shape needs 3 corners, so this corner stays. Click inside the shape and press Delete to remove all of it.",
  "name-empty": placeErrors["name-empty"],
  "name-long": placeErrors["name-long"],
  "category-empty": placeErrors["category-empty"],
  "category-long": placeErrors["category-long"],
};

export function hint(code: HintCode): string {
  return toolMachineHints[code];
}

export const importErrors = {
  notText: "This is not text, so it cannot be a map file.",
  tooLarge: "This file is larger than 20 MB, which is too large for a map file.",
  unreadable: "The file could not be read as a map.",
  tooFar: "Something in this map lies more than 100000 units from the top left corner, which is too far away for the maker to work on.",
  tooBig: "A block or tree in this map is more than 100000 units wide, deep or high, which is too large for the maker to work on.",
} as const;

export const importNotes = {
  unknownField: (where: string, field: string): string =>
    where === "file"
      ? `The file has a field called "${field}" that the map format does not use. It is left out when you save.`
      : `The ${where} in the file have a field called "${field}" that the map format does not use. It is left out when you save.`,
  sizeRaised: (width: number, height: number): string =>
    `Your map is big, so the drawing area grew to ${width} by ${height}.`,
  large: (items: number): string =>
    `This map is very large (${items} points, roads, blocks and corners), so the maker will be slow with it.`,
};

/** The sentence for a note that opening a file gave. */
export function importNoteText(note: ImportNote): string {
  if (note.code === "unknown-field") return importNotes.unknownField(note.where, note.field);
  if (note.code === "large") return importNotes.large(note.items);
  return importNotes.sizeRaised(note.size.width, note.size.height);
}

export const openErrors = {
  refused: (message: string): string => `That file was not opened. ${message} Your map is unchanged.`,
};

export const saveErrors = {
  kitError: (message: string): string =>
    `Fix this problem before you save: ${message || "see the Problems list."}`,
};

/** The sentences of the Autosave, by code. */
export const autosaveText = {
  refused:
    "Your browser would not keep your work. Nothing is being kept between visits, so save a file to be safe.",
  /** The browser refused a large map; `chars` is the length of what was to be kept. */
  tooLarge: (chars: number): string =>
    `This map is too large for your browser to keep between visits (about ${Math.round(chars / 100_000) / 10} MB). Save a file to keep your work.`,
  unreadable:
    "The work kept from your last visit could not be read, so you start with an empty map. The kept copy is left as it is.",
  unknownVersion:
    "The work kept from your last visit was written by another version of the maker, so you start with an empty map. The kept copy is left as it is.",
  restored: "We found your last map and opened it.",
  /** The "last saved" line; `clock` is the time of day as the person reads it. */
  lastSaved: (clock: string): string => `Last saved in this browser at ${clock}.`,
  /** The dialog title and question of "Start over". */
  startOverTitle: "Start over",
  startOverQuestion: (counts: { roads: number; places: number; areas: number; props: number }): string => {
    const part = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
    const list = [
      part(counts.roads, "road", "roads"),
      part(counts.places, "place", "places"),
      part(counts.areas, "blocked area", "blocked areas"),
      part(counts.props, "prop", "props"),
    ].join(", ");
    return `Start over removes everything on this map (${list}). The map keeps its size. You can still undo this.`;
  },
  startedOver: "The map is empty again. Undo brings your work back.",
  startOverCancelled: "You kept your map as it was.",
  ignored: "You started with an empty map. Undo brings the kept map back.",
} as const;

// --- page shell --------------------------------------------------------------

/**
 * Text of the static page, by key. `index.html` holds no words: an element
 * with `data-text="key"` gets its text, and one with `data-label="key"` gets
 * its `aria-label`, from this table at start-up.
 */
export const pageText = {
  title: titles.app,
  homeLink: titles.site,
  tools: titles.tools,
  draw: titles.draw,
  details: titles.details,
  problems: titles.problems,
  tryIt: titles.tryIt,
  drawView: titles.drawView,
  views: "Views",
  tryStart: "Start",
  tryDestination: "Destination",
  tryFlat: "Flat",
  tryTilted: "Tilted",
  tryFit: "Fit",
  tryViews: "Style of the view",
  narrowNote,
  noProblems,
  checking,
  statusReady: status.ready,
  nothingSelected: status.nothingSelected,
  newMap: buttons.newMap,
  open: buttons.open,
  save: buttons.save,
  undo: buttons.undo,
  fillBuildings: buttons.fillBuildings,
  clearBuildings: buttons.clearBuildings,
  fillStyle: "Buildings",
  stylePlain: fillStyleNames.plain,
  styleCentre: fillStyleNames.centre,
  styleTown: fillStyleNames.town,
  styleSuburb: fillStyleNames.suburb,
  styleVillage: fillStyleNames.village,
  roadCurved: "Curved road (smooth through the points)",
  roadOver: "Bridge (passes over the roads it crosses)",
  redo: buttons.redo,
  help: buttons.help,
  helpTitle: titles.help,
  close: buttons.close,
  toolSelect: toolNames.select,
  toolRoad: toolNames.road,
  toolPlace: toolNames.place,
  toolArea: toolNames.area,
  toolBlock: toolNames.block,
  toolBuilding: toolNames.building,
  toolPicture: toolNames.picture,
  placeDialogTitle: "Add a place",
  placeDetails: "Place",
  placeName: fieldLabels.placeName,
  placeCategory: fieldLabels.placeCategory,
  placeIcon: fieldLabels.placeIcon,
  placeColor: fieldLabels.placeColor,
  iconNone: placeIconNames.none,
  iconFood: placeIconNames.food,
  iconShop: placeIconNames.shop,
  iconPark: placeIconNames.park,
  iconCivic: placeIconNames.civic,
  iconDepot: placeIconNames.depot,
  iconStar: placeIconNames.star,
  addPlace: buttons.addPlace,
  deletePlace: buttons.deletePlace,
  areaDetails: "Blocked area",
  groundDetails: "Ground shape",
  groundColour: fieldLabels.groundColour,
  deleteGround: buttons.deleteGround,
  deleteGroundAll: buttons.deleteGroundAll,
  groundCarry: fieldLabels.groundCarry,
  groundFront: buttons.groundFront,
  groundBack: buttons.groundBack,
  areaDraws: "The tool draws",
  drawsBlocked: "A blocked area",
  drawsGrass: groundNames.grass,
  drawsPark: groundNames.park,
  drawsWood: groundNames.wood,
  drawsSand: groundNames.sand,
  drawsWater: groundNames.water,
  drawsPaved: groundNames.paved,
  drawsRock: groundNames.rock,
  areaKind: fieldLabels.areaKind,
  kindMountain: areaKindNames.mountain,
  kindWater: areaKindNames.water,
  kindWall: areaKindNames.wall,
  deleteArea: buttons.deleteArea,
  blockDetails: "Block",
  blockKind: fieldLabels.blockKind,
  blockWidth: fieldLabels.blockWidth,
  blockDepth: fieldLabels.blockDepth,
  blockHeight: fieldLabels.blockHeight,
  blockRotation: fieldLabels.blockRotation,
  blockColour: fieldLabels.blockColour,
  kindBuilding: blockKindNames.building,
  kindHouse: blockKindNames.house,
  kindTower: blockKindNames.tower,
  kindWallBlock: blockKindNames["wall-block"],
  deleteBlock: buttons.deleteBlock,
  blockPlainColour: buttons.blockPlainColour,
  newMapTitle: titles.newMap,
  newMapConfirm: "You have changes that are not saved. A new map replaces them. You can still undo this.",
  mapWidth: fieldLabels.mapWidth,
  mapHeight: fieldLabels.mapHeight,
  create: buttons.create,
  discard: buttons.discard,
  startOver: buttons.startOver,
  startOverTitle: autosaveText.startOverTitle,
  startOverYes: buttons.startOverYes,
  ignoreAutosave: buttons.ignoreAutosave,
  cancel: buttons.cancel,
  saveTitle: titles.save,
  fileName: fieldLabels.fileName,
  snippetTitle: "Use it in your page",
  snippetIntro: "Put your map file next to your page. Then load it like this:",
  copySnippet: buttons.copySnippet,
  roadKind: fieldLabels.roadKind,
  width: fieldLabels.width,
  oneWay: fieldLabels.oneWay,
  nodeHeight: fieldLabels.nodeHeight,
  nodeHeightNote: nodeHeightNote,
  nodeDetails: nodeDetailsLabel,
  roadBridge: fieldLabels.roadBridge,
  roadName: fieldLabels.roadName,
  roadSpeed: fieldLabels.roadSpeed,
  speedSlow: streetSpeedNames.slow,
  speedPlain: streetSpeedNames.plain,
  speedMain: streetSpeedNames.main,
  speedHighway: streetSpeedNames.highway,
  roadBridgeNote: roadBridgeNote,
  roadLine: fieldLabels.roadLine,
  roadLineColour: fieldLabels.roadLineColour,
  reverse: buttons.reverse,
  kindMain: roadKindNames.main,
  kindSide: roadKindNames.side,
  kindFootpath: roadKindNames.footpath,
  kindCorridor: roadKindNames.corridor,
  joinCrossings: buttons.joinCrossings,
  gridOff: buttons.gridOff,
  gridStep: fieldLabels.gridStep,
  step5: "5",
  step10: "10",
  step20: "20",
  step50: "50",
  buildingToPut: "Building to put down",
  openDesigner: "Design a building",
  designerTitle: "Building designer",
  designerStart: "Start from",
  designerName: "Name",
  designerKind: "Kind",
  designerWidth: "Width",
  designerDepth: "Depth",
  designerHeight: "Height of the base",
  designerTiers: "Tiers on the base, lowest first",
  designerAddTier: "Add a tier",
  designerRoof: "Roof",
  designerSpire: "Height of the spire (0: as wide as the top)",
  designerRoofColour: "Roof colour",
  designerWallColour: "Wall colour",
  designerTurnLeft: "Turn left",
  designerTurnRight: "Turn right",
  designerUse: "Put this building down",
  designerSave: "Save to My buildings",
  designerDelete: "Remove from My buildings",
  designerClose: "Close",
  pictureChoose: "Choose a picture",
  pictureWidth: "Width on the map",
  pictureFade: "Strength",
  pictureRemove: "Remove the picture",
} as const satisfies Record<string, string>;

export type PageTextKey = keyof typeof pageText;

// --- building designer -------------------------------------------------------

/** The names of the ready-made designs, in the lists of the Building tool and the designer. */
/** The tooltip of a tool's icon in the rail: its name and its key. */
export function toolTip(name: string, key: string): string {
  return `${name} (${key})`;
}

export const presetNames = {
  cube: "Cube",
  cuboid: "Cuboid",
  house: "House",
  terrace: "Terrace",
  spireTower: "Tower with a spire",
  stepped: "Stepped skyscraper",
  podium: "Tower on a podium",
} as const;

export const roofNames = {
  flat: "Flat",
  pitched: "Pitched",
  spire: "Spire",
} as const;

export const designKindNames = {
  building: "Building",
  house: "House",
  tower: "Tower",
} as const;

export const designer = {
  /** The first entry of the Building tool's list: a building of the Buildings list's style. */
  styleOfList: "A building in the style of the Buildings list",
  presetGroup: "Ready-made",
  mineGroup: "My buildings",
  insetColumn: "Step in by",
  heightColumn: "Height",
  tierInset: (n: number): string => `Tier ${n}: step in by`,
  tierHeight: (n: number): string => `Tier ${n}: height`,
  removeTier: (n: number): string => `Remove tier ${n}`,
  unnamed: (n: number): string => `My building ${n}`,
  chosen: (name: string): string => `The Building tool now puts down: ${name}. Click on the map.`,
  saved: (name: string): string => `Saved to My buildings as ${name}.`,
  notSaved: "This browser did not keep the building. Your map is not affected.",
  removed: (name: string): string => `${name} is no longer in My buildings.`,
  badField:
    "A size must be from 2 to 200, a step-in 0 or more, and a tier's height above 0. The preview shows the last good building.",
  tooManyTiers: "A building has at most 12 tiers.",
} as const;

// --- background picture ----------------------------------------------------

export const picture = {
  /** Shown while the map has no picture. */
  none: "Choose a floor plan, a sketch or a screenshot. It lies under the map, faded, so you can draw over it.",
  shown: (ref: string): string => `${ref} lies under the map. Draw over it, then remove it or keep it.`,
  /** The map names a picture that this browser does not have: the file holds only its name. */
  missing: (ref: string): string =>
    `This map traces over ${ref}, which is not saved inside the map file. Choose that picture to see it.`,
  notAPicture: "That file is not a picture this page can show. Choose a PNG, JPEG, WebP or GIF file.",
  notRead: "This browser could not read that picture. Try another file.",
  badWidth: "The width on the map must be a number from 0.1 to 100000. The picture keeps its old width.",
  removed: "The picture is gone from under the map.",
} as const;

// --- help ------------------------------------------------------------------

export interface HelpRow {
  /** Key combinations exactly as the key table writes them. */
  keys: readonly string[];
  does: string;
}

export const helpTitle = "Keys";

export const helpIntro = "You can do everything here with the keyboard. These keys work when the map has focus.";

export const helpRows: readonly HelpRow[] = [
  { keys: ["V"], does: "Select tool" },
  { keys: ["R"], does: "Road tool" },
  { keys: ["P"], does: "Place tool" },
  { keys: ["A"], does: "Blocked area tool" },
  { keys: ["B"], does: "Block tool" },
  { keys: ["G"], does: "Building tool" },
  { keys: ["I"], does: "Picture tool" },
  { keys: ["Space"], does: "Place a point at the cursor" },
  { keys: ["Enter"], does: "Finish the road or area" },
  { keys: ["Escape"], does: "Cancel, close a panel, or go back to Select" },
  { keys: ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"], does: "Move the cursor or the selection" },
  {
    keys: ["Shift+ArrowLeft", "Shift+ArrowRight", "Shift+ArrowUp", "Shift+ArrowDown"],
    does: "Move ten steps at a time",
  },
  { keys: ["Tab"], does: "Select the next item" },
  { keys: ["Shift+Tab"], does: "Select the previous item" },
  { keys: ["Delete", "Backspace"], does: "Delete the selection; with a corner selected, only that corner" },
  { keys: ["Insert"], does: "Add a corner after the selected corner" },
  { keys: ["Ctrl+Z"], does: "Undo" },
  { keys: ["Ctrl+Y", "Ctrl+Shift+Z"], does: "Redo" },
  { keys: ["+"], does: "Zoom in" },
  { keys: ["-"], does: "Zoom out" },
  { keys: ["0"], does: "Fit the whole map in view" },
  { keys: ["?"], does: "Open this help" },
];

/** The Tools the help explains, in the order of the Tool bar. */
export const helpToolIds = ["select", "road", "place", "area", "block", "building", "picture"] as const satisfies readonly ToolId[];

/** For each wired Tool: how to draw, finish, cancel and undo. At most 150 words each (a test counts). */
export const helpToolText: Record<(typeof helpToolIds)[number], readonly string[]> = {
  select: [
    "Click an item to select it. Drag it to move it. Press Tab to go to the next item.",
    "Press Delete to remove the selected item. The Details panel shows what you can change.",
    "A selected area or ground shape shows its corners. Drag a corner to move it. Double click a side to add a corner there. Click a corner and press Delete to take it away.",
    "Escape clears the selection. Undo brings back a deleted or moved item.",
  ],
  road: [
    "Click to add points. Ends snap to a point or road that is close. Above the map, tick Curved road to bend the road smoothly through its points, or Bridge to let it pass over the roads it crosses.",
    "Click the last point again, double click, press Enter or pick another tool to finish the road. Press Escape to cancel it.",
    "Roads that cross are joined at the crossing when you choose Join crossings. Undo takes back the last road.",
  ],
  place: [
    "Click where the place is, then type its name and pick a category. With the keyboard, move the cursor and press Space.",
    "Add place finishes it. Escape cancels, and nothing is added.",
    "Undo takes back the last place. Keep a place close to a road, so that you can get to it.",
  ],
  area: [
    "Click each corner of the area. It needs at least three corners.",
    "Click the last corner again, double click, press Enter or pick another tool to finish. Press Escape to cancel.",
    "Choose mountain, water or wall under Details. Roads that go through an area cannot be used, and show in red. Undo takes back the last area.",
  ],
  block: [
    "Click to drop a block. A block is only decoration, and the tilted view raises it into a building.",
    "Set its kind, size, height and rotation under Details. Escape goes back to Select.",
    "Undo takes back the last block or change.",
  ],
  building: [
    "Choose what to put down in Building to put down: a building in the style of the Buildings list, a ready-made design, or one of My buildings. Click on the map, or press Space at the cursor, to put one down. It lines up with a road nearby, when there is one.",
    "Design a building opens the designer. Start from a ready-made design, then set the size, the tiers, the roof and the colours while the 3D preview shows the result. Put this building down makes it the one the tool puts down. Save to My buildings keeps it in this browser.",
    "Undo takes back the last building. Escape goes back to Select.",
  ],
  picture: [
    "Choose a picture to trace over: a floor plan, a sketch or a screenshot (PNG, JPEG, WebP or GIF). It lies under the map from the top left corner, sized to fit the map, at half strength.",
    "Width on the map makes it larger or smaller. Strength makes it fainter or stronger. Draw the roads, places and areas over it with the other tools.",
    "Remove the picture takes it away. Undo takes back the last change to the picture. Escape goes back to Select.",
  ],
};

/** What the maker does not do (Requirement 26), one plain line each. */
export const helpLimits: readonly string[] = [
  "You cannot change the colours and line styles of a map. A map you open keeps its own.",
  "You cannot add pictures as props. Pictures in a map you open are kept as they are.",
  "The picture to trace over always lies from the top left corner of the map. The map format has no place to say where it goes.",
  "The picture itself is not saved inside the map file or kept in this browser, only its name. Choose it again after you open the map.",
  "A curved road is saved as short straight pieces. The map format holds straight roads only.",
  "You cannot select many items at once, copy and paste, or turn a group. Your undo steps are not kept between visits.",
  "In Try it you cannot walk or drive. You choose a start and a destination, and a new start shows how the route changes.",
  "Fields that the map format does not list are left out when you save.",
  "There is no link that carries your map in its address. Save a file to share it.",
  "The maker does not check whether a blocked area crosses itself.",
];

export const helpHeadings = {
  keys: helpTitle,
  limits: "What the maker does not do",
  tools: "Tools",
} as const;

export interface HelpSection {
  heading: string;
  lines: readonly string[];
}

/** The line of the key list for one row: "R: Road tool". */
export function helpKeyLine(row: HelpRow): string {
  return `${row.keys.join(" or ")}: ${row.does}`;
}

/** All sections of the help panel, from the tables above. */
export function helpSections(): HelpSection[] {
  return [
    ...helpToolIds.map((id): HelpSection => ({ heading: `${toolNames[id]} tool`, lines: helpToolText[id] })),
    { heading: helpHeadings.keys, lines: helpRows.map(helpKeyLine) },
    { heading: helpHeadings.limits, lines: helpLimits },
  ];
}

export const helpPanelIntro = "Pick a tool, then click on your map. Everything here also works with the keyboard.";

/** The one-line hint of the first visit. */
export const firstVisitHint = "Start by drawing your first road. Press R, then click two points on the map.";

// --- the "use it in your page" snippet --------------------------------------

export const snippetTitle = pageText.snippetTitle;

export const snippetIntro = pageText.snippetIntro;

/** Where the kit's engine sits next to the page that uses it. */
const snippetEngineEntry = "./kit/engine/src/index.js";

export function snippet(fileName: string): string {
  return [
    `import { Engine } from "${snippetEngineEntry}";`,
    "",
    "const engine = new Engine();",
    `const text = await (await fetch("./${fileName}")).text();`,
    "const loaded = engine.loadMap(text);",
    'if ("errors" in loaded) console.error(loaded.errors[0].message);',
    "",
  ].join("\n");
}


// --- try it ---------------------------------------------------------------------

/** The notes of the Try_It session, by code. */
export const tryNotes = {
  "destination-deleted": "The destination place was deleted, so the destination was cleared.",
  "start-deleted": "The start place was deleted, so the start moved to the default.",
} as const;

export type TryNoteCode = keyof typeof tryNotes;

export const tryItDrawRoadFirst = "Draw a road first.";

export const tryItNoMap = "There is no map to try yet.";

export const tryItNoStart = "Choose a start before you choose a destination.";

export function tryItNoPlace(placeId: string): string {
  return `The map has no place with the id "${placeId}".`;
}

export function tryItKeptOldMap(message: string): string {
  return `The changed map could not be tried, so the last working map is kept. ${message}`;
}

/** The Try_It view could not be mounted or sized. The editor keeps working. */
export function viewError(message: string): string {
  return `Try it could not show the map. You can keep drawing. ${message}`;
}

export const tryChoosePlace = "Choose a place";

export const trySpot = "A spot on the map";

export const tryChooseDestination = "Choose a destination to see the way.";

export const tryFitOffer = "The map size changed. Press Fit to see all of it.";

/** The label of the button that says what the next click on the Try_It map sets. */
export function tryNextClickSets(mode: "destination" | "start"): string {
  return `Next click sets: ${mode === "start" ? pageText.tryStart : pageText.tryDestination}`;
}

/** What the status line says after the streets were filled. */
/**
 * The text of the Fill button. With a ground shape selected only the
 * streets inside it are filled, and the button says so before it is pressed.
 */
export function fillButtonText(selection: { type: string } | null): string {
  return selection?.type === "ground" ? buttons.fillBuildingsWithin : buttons.fillBuildings;
}

/** The status line after a ground shape was deleted with what lay on it. */
export function groundDeletedWith(count: number): string {
  return count === 1 ? "Deleted the ground shape. Nothing lay on it." : `Deleted the ground shape and ${count - 1} of the shapes and blocks on it.`;
}

export function buildingsAdded(count: number): string {
  return count === 1 ? "1 building added along the streets." : `${count} buildings added along the streets.`;
}

/** What the status line says after buildings were filled inside the selected ground shape. */
export function buildingsAddedWithin(count: number): string {
  return count === 1
    ? "1 building added inside the selected ground shape."
    : `${count} buildings added inside the selected ground shape.`;
}

/** What the status line says after the filled buildings were removed. */
export function buildingsRemoved(count: number): string {
  return count === 1 ? "1 filled building removed." : `${count} filled buildings removed.`;
}

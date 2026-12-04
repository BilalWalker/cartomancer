# Design Document

## Overview

The Map_Maker is a static page built with Vite and TypeScript (strict) in `kit/maker/`. It follows the layout of the two applications: a pure core with property tests, a thin DOM layer, one palette file, one voice file, and Playwright checks for what only a browser can show. It imports the kit through `@kit/index.js` only (alias to `kit/engine/src`). The building tool, the generator move into the kit and the background picture are out of scope here (built later by the user on another branch); everything left stays inside `kit/maker/`.

The central idea: the Document is plain immutable data, every edit is a pure function `Document -> Document`, and the kit is used as the judge. Checking, importing and trying all go through `Engine.loadMap(text)` on the text the Map_Maker itself writes. If the Engine accepts what the Map_Maker writes, the kit loads what the Map_Maker saves.

```
          pointer / keys / touch
                  |
        ui/input.ts (DOM) --> model/tool-machine.ts (pure state machine)
                                      |  commands
                                      v
   model/edit, junction, snap, places, areas, props  (pure)
                                      |
                                      v
              model/history.ts  (snapshots: undo, redo)
                  |                         |
      ui/editor-view.ts            model/serialize.ts  --> kit saveMap --> Map_File text
   (kit layers + overlays)                  |
                                            v
            +--------------+---------------+---------------+
            | model/check  | model/autosave| model/try-session
            | Engine.loadMap| storage in   | Engine.loadMap,
            | + setDest.   | (injected)    | feedPosition, ...
            +--------------+---------------+---------------+
                                            |
                                  ui/try-panel.ts: mountFullMap
```

Pure_Code (everything under `src/model/`) reads no clock, no DOM, no storage. The clock enters in `src/main.ts` and `src/ui/scheduler.ts` only; storage and file access enter as parameters.

## Glossary

Terms follow `requirements.md`. Design-only names:

- **Command**: a pure function from a Document and its arguments to a new Document plus a list of plain `notes`.
- **Snap_Result**: `{ kind: "node" | "road" | "grid" | "free", point, nodeId?, roadId? }`.
- **Problem**: `{ code, item?: { type, id }, at: Point, params }`; `voice.problem(problem)` turns it into words.
- **Scheduler**: `{ after(ms, fn): cancel }`, injected; tests use a fake that runs on demand.
- **Probe**: the test-only `window.__mapMaker` (query `?test`).

## Kit support for the maker

Read from `kit/engine/src/index.ts`, `kit/engine/docs/*.md` and the engine source. The task "Kit support log" (0.2) turns each point into a test or a browser check and marks it "confirmed" or "not confirmed" in `kit/maker/docs/kit-support.md`. Anything not confirmed goes to the defect decision (0.4) or to the Template_Notes as a missing feature.

| # | The maker relies on | Where confirmed |
| --- | --- | --- |
| K1 | `loadMap` returns every format error, not only the first, and a blocked-road notice for each left-out Road | Node test |
| K2 | `getMap()` after loading `city.map.json` and `clinic.map.json` holds the same file fields as the files (so import loses only unknown fields) | Node test |
| K3 | `setDestination({ placeId })` after `feedPosition` at a Place's coordinates returns a `Route` or a `NoWayResult` with a message, also when the position is off any road | Node test |
| K4 | `drawBelowGroup` and `drawAboveGroup` draw ground, picture, areas, props, roads, red marks for left-out roads, places and names onto a canvas, with a `Camera` the maker owns (`createCamera`, `panCamera`, `zoomCamera`, `screenToWorld`) | Node test with a recording canvas; pixels in the Early_Look browser check |
| K5 | `mountFullMap` followed by `destroy()` and a second `mountFullMap` on the same canvas works (flat and tilted switch) | browser check, Try it (8.3) |
| K6 | the `onSelect` option receives the clicked place or point, and the click has already set the Engine's destination (so "next click sets the start" can restore the old destination) | browser check, Try it (8.3) |
| K7 | a hidden or zero-size canvas waits without error (documented in `views-api.md`) and draws when shown | browser check, Try it (8.3) |
| K8 | `loadMap` of a changed map keeps the Full_Map camera and `fit()` fits again | browser check, Try it (8.3) |
| K9 | (out of scope here: the `images` option and the background picture) | not applicable |
| K10 | `FullMapHandle` has no camera getter, so the Probe has no camera field and Try_It start-by-click goes through K6 | known, no change |
| K11 | `saveMap(map: EngineMap): string` is exported from `@kit/index.js`, and both shipped maps load and save to the same parsed content | Node test of the export task (0.3) |

Planned for the kit: a `saveMap` export (KS0, task 0.3). The kit's `saveMap` (in `kit/engine/src/map-saver.ts`) takes an `EngineMap` and returns the map file text with the keys in a fixed order, two-space indentation and a final newline; it drops the derived fields and absent optional fields. It is not exported from `index.ts` today, so task 0.3 adds the export as one commit of its own (`Engine: export saveMap from the public API`), with a line in the engine API doc, a line in the kit steering file and a test. The maker uses only the public API, now including `saveMap`, and writes no serializer of its own.

## Architecture

Files of `kit/maker/`, with the layer each belongs to:

```
src/model/      Pure_Code: types, ids, geometry, snap, junction, edit, places, areas, props,
                history, serialize, check, debounce, tool-machine, try-session, autosave
src/ui/         DOM layer: editor-view, input, panels, try-panel, scheduler
src/            main.ts, keys.ts, palette.ts, voice.ts, theme.ts, styles.css, test-probe.ts
tests/          Default_Suite (Vitest, fast-check), generators.ts
e2e/            E2E_Suite (Playwright)
scripts/        timing.ts (Timing_Harness), measure.ts (speed)
docs/           kit-support.md, kit-defects.md, early-look.md, early-look/, hook-log.md, stage-notes.md
```

The dependency rule: `ui/` may import `model/`; `model/` imports only the kit (`@kit/index.js`) and itself. A scan test enforces both (task 0.6).

## Components and Interfaces

The main interfaces, in the order of the sections below: `snapPoint(doc, point, options)`, `addRoadPath(doc, snaps, road)`, the Commands of `edit.ts` and its siblings (each `(doc, ...args) => { doc, notes } | { error }`), `History<T>`, `documentToText(doc)` and `textToDocument(text, engine)`, `runCheck(doc, makeEngine)`, `step(state, event)` of the tool machine, `TrySession`, `save`/`load` of the Autosave, and the view wrappers of the editor and Try_It canvases. Each is described with its rules in the sections that follow.

## Data Models

The Document and its parts are described next. The Map_File types come from the kit and are not redefined.

## Document model (`src/model/types.ts`)

```ts
interface Document {
  size: { width: number; height: number };   // Work_Area_Size, not in the file
  nodes: NodeData[]; roads: RoadData[]; places: PlaceData[];
  blockedAreas: BlockedAreaData[]; props: PropData[];
  backgroundPicture?: BackgroundPictureData;
  style: StyleData;                           // kept as imported
  counters: { node: number; road: number; place: number; area: number; prop: number; building: number };
}
```

All types come from `@kit/index.js`. Documents are never mutated; a Command copies the arrays it changes and shares the rest, so a History step is one reference.

- **Ids**: `n1`, `r1`, `p1`, `a1`, `x1` (props), `bld-<k>-<i>`. `counters` hold the next number; on import each counter starts above the largest number found in an id of that form, so imported ids with other forms never collide (the id check is "unique in its list": `nextId` loops while the id exists).
- **Item references**: `{ type: "node" | "road" | "place" | "area" | "prop", id }`, plus a vertex index for area vertices.
- **Work_Area_Size**: default 800 by 600. On import it is `ceil((max coordinate + 50) / 100) * 100` per axis, but at least 800 by 600, and at most 4000 (items beyond 4000 raise the size to what holds them and a note says so). The size is kept in the Autosave only.
- **Epsilon**: `EPS = 0.01` world units. A point is "on" a Road when its distance to the segment is below `EPS`. Nodes made at crossings are rounded to 0.01.

## Snapping (`model/snap.ts`)

`snapPoint(doc, point, options) -> Snap_Result` where `options = { radiusWorld, gridStep | null, size }`. The screen radius 12 px is converted to world units by the view (`12 / zoom`).

1. The nearest Node within `radiusWorld` wins (ties: lowest id).
2. Else the nearest point on the nearest Road within `radiusWorld` (ties: lowest road id). If that point is within `EPS` of a Road end, the result is the Node instead.
3. Else, with a Grid, the nearest Grid point (clamped inside the Work_Area_Size).
4. Else the point itself (clamped).

A Snap_Result always lies inside `[0,width] x [0,height]`.

## Roads and junctions (`model/junction.ts`, `model/edit.ts`)

`addRoadPath(doc, snaps, { kind, width }) -> { doc, notes }` takes the snapped points of one drawn road.

For each consecutive pair `(a, b)`:

1. Resolve `a` and `b` to Nodes: an existing Node, a new Node on empty ground, or a new Node made by `splitRoadAt` when the snap is on a Road.
2. Collect break points on the open segment `a-b`: existing Nodes within `EPS` of it, and every proper crossing with an existing Road (or an earlier segment of this path). Each crossing makes a Node and splits the crossed Road there.
3. Sort the break points by distance from `a`. For each consecutive pair of nodes, create a Road unless a Road already joins them in either direction; in that case no Road is made and a note `overlap` is returned.

`splitRoadAt(doc, roadId, point) -> { doc, nodeId }` replaces the Road by two: the first keeps the id, `fromNodeId` and the attributes; the second gets a new id, starts at the new Node and ends at the old `toNodeId`, and copies `kind`, `width` and `oneWay`. The direction of a one-way Road is kept, because `from` and `to` stay in the same order along the Road.

`joinCrossings(doc)` applies the same crossing step to every pair of existing Roads (used by "Join crossings"). Moving a Node never creates a Junction; a crossing made by a move shows up in the Check.

Junction invariant (Property 5): after any `addRoadPath`, no two Roads cross except at a shared Node, no Node lies in the interior of a Road, and no two Roads join the same pair of Nodes.

## Editing commands (`model/edit.ts`, `places.ts`, `areas.ts`, `props.ts`)

- `moveNode`, `moveItem` (place, prop, area, vertex), `deleteItem` (a Node deletes its Roads), `setRoad` (kind, width above 0, `oneWay`), `reverseRoad` (swaps `fromNodeId` and `toNodeId`), `renamePlace`, `setPlaceCategory`, `setAreaKind`, `setProp` (width, depth, `blockHeight`, rotation).
- Each command validates its arguments and returns `{ error }` with a plain code (`bad-number`, `name-empty`, `too-few-points`, ...) and the unchanged Document. The Voice_File words the error.
- The building tool (`placeBuilding`) is out of scope here: built later by the user on another branch.
- Props of other kinds, picture props, an imported `backgroundPicture` and unknown fields of the Document are never touched by any command.

## History (`model/history.ts`)

`History<T>`: `{ past: T[], present: T, future: T[] }` with `push(next)`, `undo()`, `redo()`, `canUndo()`, `canRedo()`. `push` clears `future`, drops the oldest entry beyond 300 (the requirement is at least 200), and ignores a `next` that is the same reference as `present`. A drag keeps a working Document outside the History while the pointer is down and pushes once on release; an Escape during a drag restores the start. Because Documents share structure, 300 steps of a 5,000-road map hold references, not copies.

## Export and import (`model/serialize.ts`)

- `serialize.ts` is a thin layer over the kit's public API. `documentToText(doc): string` converts the Document to the kit's `EngineMap` (the file fields, with empty `usableRoadIds` and `blockedRoads`, which the saver ignores) and calls the kit's `saveMap` from `@kit/index.js`. The kit's saver decides the key order, the two-space indentation, the final newline and which optional fields are written; the maker does not repeat the key order. `size` and `counters` are not written.
- `textToDocument(text, engine): { doc, notes } | { error }` loads the text into a given Engine (the Engine is injected, so the function stays pure of globals), reads `engine.getMap()`, copies the file fields into a Document, derives `size` and `counters`, and compares the keys of the raw JSON with the format's field lists to produce a note naming each field that is not kept.
- A text of more than 20 MB is refused before parsing. Engine errors are returned with the first message for the user and the whole list kept for the log.
- The two shipped maps are tested: `textToDocument` then `documentToText` gives a text whose parsed JSON deep-equals the original (Requirement 10.7). The byte-for-byte text is compared as well and reported; the requirement is content, not bytes.

## Check (`model/check.ts`)

`runCheck(doc, makeEngine) -> Problem[]` writes `documentToText(doc)`, loads it into `makeEngine()`, and then:

1. Engine `errors` become `kit-error` Problems (message from the kit). This should not occur for a Document built by the commands; it covers a Document from an odd import path and guards the export.
2. For each blocked Road of the loaded map (`getBlockedRoads()`), a `blocked-road` Problem at the Road's midpoint with the kit's notice message.
3. Cut-off Places: feed the position of the first Place (`feedPosition`, heading 0, timestamp 0) and call `setDestination({ placeId })` for every other Place; a `NoWayResult` becomes a `cut-off-place` Problem naming both Places.
4. `far-place`: a Place more than 20 world units from the nearest usable Road (`snapToRoad`, with `isNoUsableRoad` meaning "no road"), and `no-road` once when Places exist and no usable Road does.
5. `loose-node`: a Node used by no Road. `crossing`: two Roads whose open segments cross without a shared Node (the same geometry as `joinCrossings`). `same-name`: two Places with equal trimmed names (a hint).

Problems are ordered by severity (`kit-error` first), then by code, then by id, so the list is stable. The Check is pure apart from the Engine it is given. A `Debouncer` (Scheduler injected) runs it 250 ms after the last change. Property 11 compares step 3 with a plain breadth-first search on small Documents.

## Canvas view (`ui/editor-view.ts`)

The editor canvas draws with the kit's public layer functions, so the editor shows what the views will show:

1. Load the Document text into a scratch Engine owned by the view (`getMap()` gives the `EngineMap` with `blockedRoads`), after each change that the Debouncer lets through; between loads the last `EngineMap` is drawn, with the in-progress drawing on top.
2. Each frame that is dirty (a flag set by changes; one `requestAnimationFrame` in `main.ts`), call `drawBelowGroup` (ground, background picture, blocked areas, flat props, roads, red marks on left-out Roads), then draw the overlays (Grid dots, Work_Area border), then `drawAboveGroup` (places and names), then the overlays (Node handles, selection, Problem marks, snap marker, keyboard cursor, drawing in progress).
3. The camera is a kit `Camera` with `createCamera`, `panCamera`, `zoomCamera`, `screenToWorld`, `worldToScreen`.
4. A canvas of size 0 is skipped without error (see Hidden and zero-size views).

If K4 is not confirmed in the Early_Look, the fallback is a plain drawing of the same layers by the maker (no kit change); the Template_Notes record it.

Problem marks use shape and a label: a red ring with a number for kit errors and blocked Roads, an amber diamond for hints, and the number matches the list.

## Tool machine (`model/tool-machine.ts`)

A pure state machine, `step(state, event) -> { state, commands, hints }`. State: active Tool, selection, the road or area being drawn (`points: Snap_Result[]`), a drag (`start`, `item`, `working`), the keyboard cursor, the chosen kind and options. Events carry world points already converted by the view: `pointerDown/Move/Up`, `doubleClick`, `key`, `choose`. Commands go to the Document through History. The DOM layer (`ui/input.ts`) only converts mouse, touch and keyboard events to machine events; this keeps the tool logic testable in Node with fake events (a table test per Tool and a property test that any event sequence leaves the Document valid).

Key table (`src/keys.ts`, the one list; the help text is built from it and a test checks both ways, Requirement 18.7):

| Key | Action |
| --- | --- |
| V R P A B | Select, Road, Place, Area, Block (G and I, for the out-of-scope Building and Picture Tools, are not offered or tested here) |
| Space | place a point (drawing Tools), hold for pan |
| Enter, double click | finish the road or area |
| Escape | cancel the drawing, close a panel, back to Select |
| Arrows | move the keyboard cursor (drawing Tools), move the selection by a Grid_Step, or pan |
| Shift + arrows | ten steps |
| Tab on the canvas | next item |
| Delete, Backspace | delete the selection |
| Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z | undo, redo |
| + - 0 | zoom in, out, fit |
| ? | help |

## Try it (`model/try-session.ts`, `ui/try-panel.ts`)

`TrySession` wraps an Engine it is given.

- `load(text)`: calls `engine.loadMap(text)`. On success it keeps `start` and `destination` when they still exist (a Place by id; a point as it is), re-feeds the position, re-sets the destination, and returns `{ ok: true, notes }`; the notes include "the destination place was deleted" when the Place is gone and the destination is cleared. On errors it returns `{ ok: false, message }` and the Engine keeps the previous map.
- `setStart({ placeId } | { point })`, `setDestination({ placeId } | { point })`, `snapshot()` returns `{ start, destination, route, noWay, guidanceSentence, rerouteCount, mapVersion }`.
- Default start: the first Place, else the middle of the first Road, else none (the panel says "Draw a road first").
- `feedPosition` needs a timestamp: the panel passes the frame time; the session reads no clock.

The panel mounts `mountFullMap(canvas, engine, { onSelect, onNotice, liveRegion, tilted })`. The Flat/Tilted switch calls `destroy()` and mounts again on the same canvas (K5); if K5 fails the panel uses two stacked canvases and shows one. "Next click sets: Destination | Start" works through `onSelect` (K6): in start mode the selected point or Place becomes the start and the previous destination is set again. Without K6 the panel uses the two Place lists and "Use clicked spot as start" buttons only, and says so in the Template_Notes.

Updating on edits: the panel subscribes to the History's present through the same Debouncer (250 ms) as the Check, calls `session.load(documentToText(doc))` and, when the map size changed, offers "Fit". The guidance line shows `getGuidanceSentence()` and the live region gets the same text on change. A refused load keeps the last working map and shows `voice.tryItKeptOldMap(message)`.

## Autosave (`model/autosave.ts`)

`save(storage, doc, nowMs)` and `load(storage)`; `storage` is `{ getItem, setItem, removeItem }` (the browser's `localStorage` in `main.ts`, a fake in tests). One key, `cartomancer-maker.autosave.v1`, holds JSON: `{ kind: "cartomancer-maker-autosave", version: 1, savedAtMs, size, mapText }`. `load` returns `{ doc, savedAtMs }`, `{ none: true }` or `{ error }` (unreadable, unknown `kind` or `version`); in the error case the stored value is left alone (Requirement 17.3). A `setItem` that throws returns `{ error: "storage-refused" }` and the page shows the not-kept note.

"Start over" asks in a dialog that names what will be lost, then pushes an empty Document of the same size as one History step. The write is the same debounced Autosave (1000 ms).

## Background picture (out of scope here)

Out of scope here (Requirement 15): built later by the user on another branch. An imported `backgroundPicture` field is kept unchanged and written back unchanged.

## Look, palette and voice

- `src/palette.ts` exports `palette` (page, panel, tool, text, overlay and mark colours) and `textPairs` and `linePairs` for the contrast test. Family: warm paper (`#f6f2e7` page, `#ece6d6` panels, the kit's own paper tones), slate ink (`#23303a` text, `#3d5566` secondary), teal for the active Tool and primary buttons (`#1f6f6b`, white text), amber for hints (`#8a4b00` on paper), red for Problems (`#a02a20`), blue for the selection (`#0b4fb3`). The exact values are checked by the contrast test (4.5 to 1 for text, 3 to 1 for outlines) and adjusted there if a pair fails.
- `src/voice.ts` is pure functions returning text: titles, button labels, hints, every Problem sentence, errors, notes, the help text, the key list, the snippet text. Voice: plain, friendly, second person, short sentences, "Your map", "Try it". A test scans `src/` for string literals that look like sentences outside `voice.ts`, `keys.ts` (key names) and `palette.ts` (colours).
- `src/theme.ts` writes the palette into CSS custom properties; `src/styles.css` uses only those.

## Layout and small screens

- At least 1100 px: editor canvas left, a right column with Try_It on top and the Details, Problems and Save panels below. The page does not scroll: the editor and the right column each fill the viewport height, the Try_It canvas keeps a fixed share of the column, and the rest of the right column scrolls by itself (`overflow-y: auto`), so both canvases are always visible and a change in the map shows in Try_It after the 250 ms pause (Requirement 16.7, 16.12). The rule sits in one `@media (min-width: 1100px)` block of `styles.css`; a unit test reads the CSS text and checks the breakpoints (1100 side by side, below it stacked, tabs under 720).
- Below 1100 px Try_It stays under the editor (Requirement 16.13).
- 720 to 1099 px: editor, then Try_It, then Details and Problems, stacked.
- Under 720 px (`Editing_Width`): a plain note "Editing needs a wider screen. You can look at the map, try it and save it here.", two tabs (Draw view, Try it), pan and zoom by touch, the Check list, Save and Open. No Tool buttons.
- The layout is chosen by one `matchMedia("(min-width: 720px)")` listener in `main.ts`, passed to the rest as a boolean. Controls are at least 44 px high where touch is the input.
- One `ResizeObserver` per canvas calls `resize()` of the kit view and resizes the editor canvas; a size of 0 is waited out.

## Hidden and zero-size views

Applying the lesson from Room Finder (its own resize wrapper broke where the kit view did not): the editor canvas and the Try_It canvas each have a wrapper that (a) skips drawing and resizing while the container has no size, (b) clears its own error note when a size returns, (c) never treats a zero size as a start error. A browser check hides and shows both panels (tab switch at 375 px, `display: none` at 1280 px) and expects non-empty pixels after the show.

## Test probe

`window.__mapMaker`, present only with `?test`. Fields that the kit's public API and the maker's own state can fill: `getDocumentCounts()`, `getSelection()`, `getTool()`, `getProblems()`, `getHistoryDepth()`, `getAutosaveStatus()`, `getTry()` (start, destination, route length from `getRoute()`, reroute count, map version). No camera field (K10). The test that checks each field can be filled runs in the Default_Suite (Requirement 27.7).

## Correctness Properties

*A property is a characteristic that should hold across all valid executions. Each runs with fast-check, 100 runs or more, on small generated Documents (at most 12 roads, 8 places, 4 areas), and alone in under 1 second.*

### Property 1: Document round trip
For any Document built by commands, `textToDocument(documentToText(doc))` gives a Document equal to `doc` in every file field and in `size`-independent content.
**Validates: Requirements 9.2, 10.2, 10.3**

### Property 2: Shipped maps keep their content (example check)
For `city.map.json` and `clinic.map.json`, import then export gives text whose parsed content deep-equals the original.
**Validates: Requirements 10.7**

### Property 3: What the maker writes loads
For any Document built by any sequence of commands, `Engine.loadMap(documentToText(doc))` returns no errors.
**Validates: Requirements 9.1, 9.2, 8.2**

### Property 4: Snap priority and range
For any Document and pointer, a `node` result is the nearest Node within the radius; a `road` result lies on a Road, within the radius, and no Node lies within the radius; a `grid` result has both coordinates multiples of the step and no Node or Road lies within the radius; every result lies inside the Work_Area_Size.
**Validates: Requirements 4.1, 4.2, 4.3, 2.6**

### Property 5: Junction invariant after drawing
After any sequence of `addRoadPath` calls, no two Roads cross except at a shared Node, no Node lies inside a Road, and no two Roads join the same pair of Nodes.
**Validates: Requirements 4.4, 4.5, 4.6**

### Property 6: Splitting keeps geometry and attributes
For any Road and a point on it, the two halves have lengths that sum to the original length (within 1e-6), share the new Node, and carry the original kind, width and one-way direction.
**Validates: Requirements 4.4**

### Property 7: Deleting leaves nothing dangling
After deleting any item, no Road refers to a missing Node, every id is unique in its list, and deleting a Node removes exactly the Roads that used it.
**Validates: Requirements 5.4, 5.5**

### Property 8: Moving keeps the structure
Moving any Node leaves every id, every Road's Node ids and every count unchanged, and changes only that Node's coordinates.
**Validates: Requirements 5.3**

### Property 9: Undo and redo
After any sequence of k steps, k undos give the first Document, k redos give the last, and a new step after an undo leaves nothing to redo.
**Validates: Requirements 7.1, 7.2, 7.3**

### Property 10: Ids stay unique
For any imported Document (ids of any form) and any sequence of commands, every id is unique in its list.
**Validates: Requirements 4.8**

### Property 11: Cut-off Places agree with a plain search
On small Documents, the Places that the Check reports as cut off from the first Place are exactly those that a breadth-first search over usable Roads (honouring one-way Roads and leaving out Roads crossing a Blocked_Area) cannot reach.
**Validates: Requirements 8.4**

### Property 12: Problems name real items
For any Document, every Problem that names an item names one that exists, every Road in the Engine's blocked-road list has a `blocked-road` Problem, and no Problem is listed twice.
**Validates: Requirements 8.3, 8.7**

### Property 13: Autosave round trip and bad text
`load(save(doc))` equals `doc` and its size; for any text that is not a valid Autosave, `load` returns an error, never throws, and changes no stored value.
**Validates: Requirements 17.1, 17.2, 17.3**

### Property 14: Try_It stays consistent after edits
For any Document, any Start_Point and Destination Place, and any sequence of edits followed by `load`, the Engine's map version rises once per accepted load; when a route exists it begins at the start and ends at the destination; when the destination Place is gone the destination is cleared; when no way exists no route is returned.
**Validates: Requirements 16.4, 16.6, 16.7, 16.8**

### Property 15: Not used here
For any placement the building tool makes, the placement is one step. This property belongs to the building tool, which the user builds later on another branch; the number is kept so that the other numbers do not change.

**Validates: Requirements 14.1**

### Property 16: Imported items fit the Work_Area_Size
For any Document, after `textToDocument` every item lies inside the Work_Area_Size, and the size is a multiple of 100 not above 4000 unless the items need more.
**Validates: Requirements 10.5**

### Property 17: Opening zoom covers the canvas (City Run)
For any canvas size, city extent and player position inside it, the opening zoom is at least the fit zoom and at most 16 times it, and at that zoom the projected extent, seen from the player, reaches all four canvas edges, unless no zoom up to that cap can (a player at the edge of the extent); for an extent made by projecting the canvas corners back to the ground from the player at a zoom z, the covering zoom equals z. (Amended: the earlier clause "with an extent of the same shape as the canvas it equals the fit zoom" cannot hold together with covering the canvas, because the kit's fit leaves a 5 percent margin; Requirement 24.1 asks for the canvas to be covered.)
**Validates: Requirements 24.1, 24.4**

## Review of redundancy

Property 6 is part of Property 5's setting but checks attribute copying, which Property 5 does not. Property 12 overlaps Property 11 only on the shared Document generator. Property 3 subsumes the format part of Property 1's loader check, but Property 1 compares content and stays. Property 7 and Property 10 share a generator and stay separate because their failures point to different code.

## Error handling

- Every Command returns `{ error: code }` and the unchanged Document; the Voice_File words it. The UI shows it in a status line (`role="status"`) and the hint area.
- Import: a refused file (not JSON, wrong version, a format error, over 20 MB) shows the first message and keeps the Document (Requirement 10.1, 10.8).
- Try_It: a refused load keeps the last map (Requirement 16.9); a `ViewError` from a mount shows `voice.viewError(message)` in the panel and the editor keeps working.
- Autosave: unreadable or unknown version, or a refused write, shows a note and never blocks drawing (Requirement 17.3, 17.4).
- A picture that does not decode: note, picture unchanged (Requirement 15.4).
- No error is silent: every `ViewError` and every notice from `onNotice` reaches a visible note.

## Early real-browser look

Task 3.1 runs after the Stage 1 code (groups 1 and 2) is complete and before any Stage 2 code. It builds the page and looks at it in real Chromium at 1280 by 800, 820 by 1180 and 375 by 667, with a real mouse, the keyboard and touch. It saves screenshots to `kit/maker/docs/early-look/` and writes `docs/early-look.md`: drawing feel, snap markers, Problem marks, readability of the palette, the canvas after hide and show, target sizes, K4 pixels, and the 375 px note. Fixing is not part of the look: each finding goes to task 3.2 ("fixes from the look") as a sub-task or is listed as open, at once. Data or earlier tasks may be reopened by a finding; the reopening is named in 3.2.

## Kit changes

| Id | Change | Kind | Commit |
| --- | --- | --- | --- |
| KS0 | Export `saveMap` from `kit/engine/src/index.ts`, with a line in `kit/engine/docs/api.md`, a line in the kit steering file in `kit/.kiro/steering/` (and its facts test) and a test of the export and of both shipped maps | planned, own commit `Engine: export saveMap from the public API` (Requirement 23.2) | task 0.3 |
| KS1 | The move of the building generator into the kit | out of scope here: built later by the user on another branch | none |
| KD | A kit defect found while building | conditional, one reserved, own commit with test and doc line | task 0.4 |
| KX | Another missing kit export found while building | conditional, own commit with test and doc line | task 0.4 |

KS1 (the generator move, task 6.1 of the earlier plan) is cut from this spec: the user builds the generator move, the building tool and the background picture in parallel on another branch, because credits are short. From here on, no task changes `apps/`, `kit/engine/` or `kit/starter/`. If a fault needs such a change, the work stops at once and reports it.

## City Run opening zoom (rider)

Files (all in `apps/city-run/`): `src/open-zoom.ts` (pure), `src/views.ts`, `src/ui/map-overlay.ts`, `src/page.ts`, `index.html`, `src/ui/ids.ts`, `src/voice.ts`, `e2e/fit-overlay.spec.ts`.

- `openingZoomFactor({ viewportWidth, viewportHeight, extent, centre, tiltAngleDegrees })` returns the factor by which to zoom in after the kit's fit so the extent covers the viewport, centred on the player. The kit does not export its tilted fit zoom and `FullMapHandle` has no camera getter (K10), so the function finds two zooms by bisection with the exported `createCamera` and `projectTilted`: the zoom at which the projected extent fits inside the viewport with `FIT_MARGIN_FRACTION`, and the zoom at which the projected extent, centred on the player, reaches all four edges of the viewport. The factor is the ratio, at least 1 and at most 16. The fit search repeats the kit's rule (the extent raised by the tallest block, centred with equal space above and below). Because the kit fits a tilted map again on every resize, City Run passes the kit's public `services.createResizeObserver` mount option and puts the opening zoom back after each resize, starting from `fit()` so it never applies twice.
- `views.ts`: after `mountFullMap`, `zoomAt(viewportCentre, factor)` then `follow()`. If a call returns a `ViewError`, the overlay stays on the kit's fit and shows the note; nothing breaks.
- A second mode flag `"follow" | "whole"` in the overlay. Key `F` and the button (id `map-whole`, label from the voice file: "Show whole city" / "Follow me") switch: `fit()` for whole, `zoomAt` + `follow()` for follow. The overlay's Tab trap includes the new button. `M` and the map button still open and `Escape` still closes.
- The pure function is covered by Property 17. The browser check `fit-overlay.spec.ts` is rewritten: after opening, the drawn content reaches within the slack of all four canvas edges (the existing `measure` helper), after F the whole city is inside the margin, after F again the content reaches the edges again. The old assertion (city inside a 5 percent margin with bands) describes the behaviour being replaced; the commit body names the change and why.
- Residual risk, said plainly: the opening zoom is computed from the projection and may differ from the kit's internal fit by a small amount; the browser check measures the result, and if it cannot be met the task reports that.

## Testing strategy

- Default_Suite (`npm test` in `kit/maker/`, Vitest with fast-check): the properties above, tool machine tables, voice scans, palette contrast, import path scan, clock-isolation scan, key table scan, serialize (through the kit's `saveMap`) and import of the shipped maps, the engine test of the `saveMap` export (0.3), probe fields, build check (static, relative paths, no absolute URL).
- Property tests use `numRuns` of 100 or more with small generators in `tests/generators.ts`; every one is timed alone by the Timing_Harness, and the alone time is written in its commit body.
- Timing_Harness (`scripts/timing.ts`, `npm run test:timing`): runs `vitest --run --reporter=json` once alone and then three processes at once, reads each test's duration from the JSON, and exits non-zero when any single test took 1000 ms or more. It changes no limit and skips nothing. It is run before every commit that adds a property test and at every Stage stop.
- E2E_Suite (`npm run test:e2e`, Playwright, Chromium, `vite preview`): real mouse, keyboard and touch (`hasTouch`, `touchscreen.tap`); drawing with a junction, select, move, delete, undo, redo; export (download captured) and import of both shipped maps through the file chooser; Try_It; Autosave after reload; hide and show; 375 px; no network; no console error.
- Speed (Requirement 22.7): `scripts/measure.ts` generates a map of 5,000 roads (a grid), then reports the time of `runCheck`, of `documentToText`, of `textToDocument`, and the frame time of the editor view in the browser (`e2e/frame-time.spec.ts`). The numbers go in the final report (after part D) with the machine they ran on; there is no pass or fail threshold, and the Debouncer keeps the Check off the pointer path.
- No test is skipped, no time limit is raised, no threshold is loosened. A test that cannot be made to pass is reported.

## Kit hooks

As in the two applications, the hooks in `kit/.kiro/hooks/` fire when `kit/` is the workspace folder. Here the workspace root is the repository root, so the hook check (task 10.8) most likely runs both by hand and records them as manual in `kit/maker/docs/hook-log.md`.

## Decisions taken on the user's behalf

Recorded here and in the final report so the user can overrule them.

1. **Work_Area_Size is not in the file.** The format has no size field and the maker writes only what the format allows. The size lives in the Autosave and is derived on import.
2. **Export the kit's `saveMap`.** The maker has no serializer of its own; the kit's `saveMap` is exported from the public index as its own commit (KS0, task 0.3) and `documentToText` calls it.
3. **Editing starts at 720 px.** Below it the page is view and Try_It only.
4. **Road widths per kind** (12, 8, 3, 6) and Grid choices (5, 10, 20, 50; default 10) are the maker's defaults; width and one-way are editable per Road.
5. **Building ids** use the pattern `bld-<k>-<i>` and the group is derived from the id, not a new field.
6. **Cut-off check** measures from the first Place in the list.
7. **Try_It has no walking.** Start and Destination are chosen; the kit views and rerouting still show.
8. **Try_It start by click** goes through `onSelect`, with a fallback to Place lists.
9. **Moving a Node does not create Junctions;** the Check flags crossings and "Join crossings" repairs them.
10. **The City Run rider** was placed at the end of Stage 1, before the Stage 1 stop, and was reported there (finished).
11. **The generator move, the building tool and the background picture are cut** from this spec (credits are short); the user builds them in parallel on another branch.
12. **Order after Stage 1:** review fixes, places (A), try it (B, stop and report), blocked areas and block props (C), comfort (D, final stop and report).
13. **No list of real product or game names is kept anywhere**, test files included; the old name scan test is removed (task 6.1).
14. **Only the four raised kinds** (`building`, `house`, `tower`, `wall-block`) are offered for Block_Props; there is no tree or other decoration kind.
15. **Credits:** the aim of 600 and stop at 700 appear in `tasks.md` as a working rule only; no figure appears in reports, commits or other files.

## What would be cut first

In this order, each cut leaving the rest usable:

1. The Flat/Tilted switch in Try_It (flat only).
2. One-way and Reverse editing (import and export still keep the flag).
3. "Join crossings" and the crossing and same-name hints.
4. The help panel's per-Tool text (the key list stays).

(The background picture, the building tool and the generator move are already cut from this spec.) Try_It and the keyboard and small-screen parts are not cut: they are what the request calls the proof that the kit is a starter. The City Run rider is a separate request and is cut only on the user's word.

## Not covered by the maker

From Requirement 26: editing `style`; creating picture Props; placing the picture anywhere but the origin; storing picture bytes in the file; curved Roads; select-many, copy and paste, group rotation; History between visits; walking in Try_It; keeping unlisted fields; a link carrying the map; checking self-crossing Blocked_Areas. In addition, the Work_Area_Size is not part of the file.

## Last round (inside `kit/maker/` only, Requirement 28)

- **Start heading (11.1).** `TrySession` takes the heading of the Start_Point from the first stretch of the Route, as Room Finder does: it calls the kit's `headingOfSegment(first.start, first.end)` on the first Route part with length and feeds the position again with that heading (Room Finder: `apps/room-finder/src/game.ts`, read only). Before the Route exists the default heading stays. A Route without a stretch with length keeps the old heading. Tests: a Route going east, north, west and south gives a first guidance line that is not a turn-back; a property over small generated Documents is added only if cheap.
- **Kind choosers (11.2).** The tool machine already accepts `choose {areaKind}` and `choose {blockKind}`. The page adds one `<select>` with a `<label>` next to the tool hint, shown only while its tool is active, filled from the kinds the model lists (area: mountain, water, wall; block: building, house, tower, wall-block). A change sends `choose` to the machine and does not rebuild the canvas. Escape or Tab on the select returns focus to the canvas. Words in `voice.ts`.
- **Focus after New map (11.3).** The New map panel calls a `onClosed` callback on create and on cancel; `main.ts` focuses the editor canvas there. The keyboard-only check in `e2e/comfort.spec.ts` no longer focuses the canvas by hand.
- **Check pause (11.4).** Size rule: `checkWaitMs(doc) = roads.length >= 1000 ? 600 : 250`, a pure function in `src/model/debounce.ts`, chosen at each change so the Debouncer (injected Scheduler) restarts with the wait that fits the current map. The Problems panel shows `voice.checking` with `role="status"`, then the page yields one frame through the Scheduler and runs `runCheck`, so the text can paint. `runCheck` is unchanged. Measured cost on 5,000 Roads is about 0.75 s per run (see `docs/speed.md`), the reason for the longer quiet period.

## Redesign round (task group 12, 2026-12-04)

**Reverted (task 12.2).** What this section describes was built in task 12.1 and taken back in task 12.2: the owner was asked to reword criterion 21.1, approved, and then withdrew the approval (owner decision 1 of `requirements.md`). The maker's page is as it was before the round. The text below is kept as the record of what was tried.

The owner asked for a redesign of how the pages look: the page round the maps, not the maps. The
look is written down once for the four pages in `docs/look.md`. This section says how the maker's
page joins it. Only the page changes: `index.html` (one link), `src/styles.css`, the page colours
of `src/palette.ts`, one word in `src/voice.ts`, and the page icon. No tool, no model file and no
canvas drawing changes; the colours drawn on the map (`canvasGround`, `gridDot`, `workBorder`,
`snapMarker`, `nodeHandle`, `drawing`, `blue`, `red`, `amber`) keep their values.

Said plainly, because the documents and the page have differed since before this round: the
maker has been a dark editor since the commits "Maker: a dark editor layout, like 3D and game
editors" and "Maker: neutral greys and dense controls, the map as a sheet on a grey desk". The
palette line of this document ("Family: warm paper ...") and criterion 21.1 still describe the
first, light page. This round does not change that difference in either direction: the page
stays a dark editor. The question of rewording 21.1 is put to the owner; until the owner answers,
21.1 is not edited.

- **Page colours.** The neutral greys become the ink of the landing page (a slate with a little
  blue in it): `page`, `field`, `panel`, `viewport`, `panelHeader`, `widget`, `widgetHover`,
  `outsideMap`. Text is bone (`ink`), quiet text and disabled text are steps of the same slate.
  The accent, for the active Tool and pressed buttons, is the amber of the other pages with dark
  text on it (`accent`, `onAccent`); the focus ring is a light step of the route blue. Every pair
  stays in `textPairs` or `linePairs` (21.2).
- **Name row.** The link back to the landing page (`../`, its text "Cartomancer" from the
  Voice_File) stands first, with the mark of the site drawn by the style sheet, in the serif of
  the names; the name of the page follows as a label in the accent. The link comes before the
  heading in the page, so no CSS `order` is needed and the Tab order is the reading order (18.3).
- **Labels.** The titles of the docked panels and of the dialogs are small spaced capitals.
- **Dialogs.** A line in the page colour round a floating dialog and a bar in the accent along
  its top, in place of a blurred shadow.
- **Motion.** None is added (21.5).

Limits, named: on a narrow screen the name row wraps as it did; the look of the fields, the tool
rail and the status bar is the dense look of before in the new colours. Tried in Chromium at 1440
by 900, 1280 by 800 and 375 by 812 (touch emulated).

## Template feedback

### Template_Notes

Written at task 10.9, after the build, from the git log on `wip/build`, `kit/maker/docs/kit-support.md`, `early-look.md`, `hook-log.md`, `template-notes.md`, `stage-notes.md` and `speed.md`, and from the checks. Each lesson of Requirement 27 is answered in turn (27.8): what helped, what was done, and whether the template still lacks it. The proposals go to the kit maintainer. No file under `kit/.kiro/templates/` is changed.

1. **The six-task count (27.1).**
   - Helped: naming each part as its own task or sub-task. This spec has groups 0 to 13 and the plan did not need to be squeezed.
   - Done: Kit changes, Early_Look, fixes from the look, hidden views, slow properties, hook scope, the probe and the stop marks each have a task (0.x, 3.1, 3.2, 8.3, 0.5, 10.8, 2.6, 10.10).
   - Still lacking: yes. The template's count of six top-level tasks does not fit a tool with this many parts. Proposal: say "one task per named part, no cap" in the template.
2. **A slot for a kit change found during a build (27.2).**
   - Helped: group 0 with a planned list, a defect decision and a late-gap line. The check is repeated in `docs/kit-defects.md`.
   - Done: one kit change was planned and made, the `saveMap` export (KS0, commit 06a087d). The building generator move (KS1) was cut with the building tool. The defect decision is "not needed". No kit defect turned up later, and no late line was written.
   - Still lacking: the group 0 shape is not in the template. Proposal: add it, with the line "a feature found missing late gets a line in the defect file".
3. **An early real-browser look and a slot for repairs (27.3).**
   - Helped: a lot. The look (task 3.1, `docs/early-look.md`) found 13 things that unit tests could not: a 6 px page scroll at 1280 by 800, 36 px fields on touch, a selected road hiding its red mark, a small snap marker, a loose-end mark offset from its point, wrapped Tool bar, long Problem text.
   - Done: task 3.2 fixed 8 of them, one commit each, with a test. F2 (stale selection after Open) could not be reproduced, so it was closed with tests that pin the behaviour and no code change. F7, F10 and F11 went to later tasks. F12 and F13 stay open (real touch device, panel length).
   - Still lacking: the template has no look task and no empty "fixes from the look" task. Proposal: add both, with the rule that each finding becomes a task or an open line at once, and that a finished data task may be reopened.
4. **Views mounted in hidden or zero-size areas (27.4).**
   - Helped: the rule to test it in a real browser. The checks in `e2e/try-it.spec.ts` found two faults that no Node test could see: `#try-it[hidden]` did nothing because `display: flex` won (e820d13), and a blank map that later got content stayed unframed (a99fbf8). A third fault, a map opened over another one keeping the old camera, was found in the same checks (1962f8e).
   - Done: all three fixed, each with a test; see `docs/stage-notes.md`. The kit waits by itself for a canvas of size 0 (K7 confirmed).
   - Still lacking: the template names the hide-and-show check but not the `[hidden]` rule. Proposal: add "a CSS rule that sets `display` must also set `[hidden]`" and "a view mounted on an empty map is not framed when the map fills".
5. **Slow property tests (27.5).**
   - Helped: the Timing_Harness (`npm run test:timing`, task 0.5) with small generated sizes. The default suite stays near 3 seconds (472 tests, 2.8 s on the last run).
   - Done: the harness was built first (e9ccc4a) and the property tests use small generated sizes. I did not re-check at this task that every commit body carries the alone time.
   - Still lacking: the harness is the maker's own. Proposal: move a copy of it into the template so each application does not rebuild it.
6. **The hook scope (27.6).**
   - Helped: task 10.8 expected the answer to be "manual".
   - Done: `docs/hook-log.md` records that the two kit hooks fire only when `kit/` is the workspace folder, which it is not here, so both were run by hand and are marked manual. The check-map hook printed that the map loads, and the tests hook printed that two checks ran. The second one tests the kit, not the maker. Whether either hook would fire was not observed.
   - Still lacking: yes. A kit hook cannot see a nested application, and the tests hook does not run an application's own suite. Proposal: let the template say where an application's hooks live, or add a hook per application folder.
7. **A test-only probe (27.7).**
   - Helped: checking each field against the public API first (task 2.6). Every field was filled from the maker's own state; none needed the kit. The one field that could not be filled, a camera read-out, was left out (K10) instead of promised.
   - Done: `window.__mapMaker` exists only with `?test`; `tests/test-probe.test.ts` checks it. `getAutosaveStatus` (10.2) and `getTry` (8.2) were added later.
   - Still lacking: the template has no probe rule. Proposal: add "check each field is fillable before promising it, and leave the field out when it is not".
8. **Other gaps from Room Finder.**
   - Status marks are committed at stops only, as `tasks.md` says. This kept the commit list clean.
   - A task whose finished work needs a fix after the look gets a reopening line (3.2). It was used (the Try it camera, 1962f8e).
   - Still lacking: both rules are in this spec, not the template. Proposal: copy them.

Honest facts from the build:

- **Keyboard focus after the New map dialog** does not return to the canvas. It was found in task 10.6 and is not fixed.
- **Check speed.** `runCheck` takes about 0.77 s (median 766 ms) on a map of 5,000 roads, because it tests every pair of roads for a crossing. It runs after 250 ms of quiet and blocks the page while it runs (`docs/speed.md`).
- **Editor frame rate.** The editor draws about 10 frames a second (median 100 ms) while zooming on that map. The flat Try it view mostly keeps 60 Hz. The tilted Try it view varied between runs. A real mouse, a touch screen and a slower machine were not measured.
- **Cut parts.** The background picture and the building tool were cut from this plan and are built elsewhere. K9 (the kit's `images` option for the picture) was never checked in a browser.
- **Hooks** were run by hand, not observed firing (lesson 6).

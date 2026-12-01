# Implementation Plan: Map Maker

## Overview

Block F builds the Map_Maker in `kit/maker/`, from the kit's spec template adapted to a tool (Requirement 27). The plan has 14 task groups (0 to 13) in four Stages, each ending with a stop task that gives a short Stage_Report and waits for the user's answer "go":

1. Group 0, setup: scaffold, kit support log, the planned `saveMap` export (KS0), kit change decision, Timing_Harness, scans.
2. Stage 1, core (groups 1 to 5): pure core, page with roads, select, move, delete, pan, zoom, undo, redo, live check, export, import; then the Early_Look (3.1), the "fixes from the look" slot (3.2), the City Run rider (4) and the Stage 1 stop (5).
3. Stage 2, things on the map (groups 6 to 9): the generator moves into the kit (6), places, blocked areas, block props, the building tool, the background picture (7), browser checks and fixes (8), the Stage 2 stop (9).
4. Stage 3, try it (groups 10 and 11): Try_It session and panel, browser checks and fixes (10), the Stage 3 stop (11).
5. Stage 4, comfort (groups 12 and 13): autosave and start over, keyboard, help, small screen, speed measurement, hook check, docs, Template_Notes (12), the final stop (13).

The design refers to tasks by the ids of this file: kit support log 0.2, `saveMap` export 0.3, defect decision 0.4, Timing_Harness 0.5, test probe 2.6, Early_Look 3.1, fixes from the look 3.2, generator move 6.1, hide and show checks 8.1 and 10.3, hook check 12.7, Template_Notes 12.9.

## Working rules

- Each task ends with its own commit that holds the code and its tests. A task with several sub-tasks of the same parent may commit them together; sub-tasks of different parents never share a commit. Every commit builds and passes the Default_Suite.
- Before each commit run, each as its own command: `npm test` in `kit/maker/`; also `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit` before a commit that touches `kit/`; `npm test` in `apps/city-run/` before a commit that touches City Run. Before a commit that adds a property test, run `npm run test:timing` in `kit/maker/` and write the alone time of each new property test in the commit body.
- Commit subject `Area: what changed` (`Maker:`, `City Run:`, `Starter:`, `Specs:`), at most 72 characters, body wrapped at 72 characters saying why and how it was verified. Branch `wip/build` only; never switch branches and never touch `main`. Stage by path (`git add <path>`), never `git add -A` or `git add .`. Never use `git reset`; fix staging with `git restore --staged <path>`. No attribution lines. Never push.
- Only these may change files outside `kit/maker/`: the `saveMap` export (0.3: `kit/engine/src/index.ts`, the engine API doc, the kit steering file `kit/.kiro/steering/` and its facts test, one commit of its own), the generator move (6.1: `kit/starter/`, City Run imports, kit docs), the City Run rider (4: `apps/city-run/`), a kit defect or missing export fix (0.4: `kit/engine/`, own commit, own test, doc line), and the spec files. No other task touches `kit/` or `apps/`. No file under `kit/.kiro/templates/` is changed.
- The Map_Maker imports the kit through `@kit/index.js` (and `@starter/...` after 6.1) only. Pure_Code under `src/model/` reads no clock, no DOM, no storage.
- Every property test uses `numRuns` of at least 100, small generated Documents, and runs alone in under 1 second and also in the three-at-once run of the Timing_Harness. No test is skipped, no time limit is raised, no threshold is loosened. A test that cannot be made to pass is reported, not changed.
- Status marks in this file and in `tasks.meta.json` are committed only at the Stage stops (5, 9, 11, 13), in one commit. A spec amendment is one commit for requirements, design and tasks together.
- Shell: one command per call, no chains with `;` or `&&`, no pipes. Files are created and edited with file tools. Long-running servers (`vite`, `vite preview`) are started as background processes, never as foreground commands.
- A finding of an Early_Look or of a browser check is turned into a task or listed as open at once; it is never left only in a log.
- Effort: aim for 600 credits and stop and report at 700, wherever the work is. This line is the only place a figure appears; no credit figure goes into a report, a commit or any other file.
- At each Stage stop give: the real `git status` output, the commits of the Stage, test results with times (Default_Suite, Timing_Harness, E2E_Suite), what works, what is not done or not verified, said plainly. Then wait for "go".

## Tasks

- [x] 0. Setup, kit support, kit changes, harness
  - [x] 0.1 Scaffold `kit/maker/`: `package.json` (scripts `dev`, `build`, `test`, `test:timing`, `test:e2e`, `typecheck`, `measure`), `tsconfig.json` (strict, paths `@kit/*` to `../engine/src/*`), `vite.config.ts` (relative base, alias `@kit`), `vitest.config.ts`, `playwright.config.ts` (Chromium, `vite preview`), `index.html` (title and an empty `main` only), `src/main.ts` (empty), `README.md` stub, and a smoke test that imports `Engine` from `@kit/index.js` and loads an empty map text. Run `npm install` in `kit/maker/` (installs dev tools only). Commit: `Maker: add project scaffold with kit alias`.
    - _Requirements: 1.1, 1.2, 25.7_
  - [x] 0.2 Kit support log. Write `tests/kit-support.test.ts` and `docs/kit-support.md` for design points K1 to K3 (Node tests: `loadMap` lists every error and a blocked-road notice per left-out Road; `getMap()` of `city.map.json` and `clinic.map.json` keeps the file fields; `setDestination({ placeId })` after `feedPosition` from a Place gives a Route or a NoWayResult with a message, also from off-road). K4 to K9 are written into the log as "pending browser check" with the task that will confirm them (2.7, 3.1, 8.1, 10.3); K10 is recorded as known, and K11 (`saveMap` exported from `@kit/index.js`) as "confirmed by 0.3". Send anything not confirmed to 0.4. Commit: `Maker: confirm kit support for the check and import`.
    - _Requirements: 1.2, 23.3, 23.4, 27.7_
  - [x] 0.3 Export `saveMap` from the kit's public API (planned kit change KS0). The kit's `saveMap(map: EngineMap): string` (in `kit/engine/src/map-saver.ts`) writes the map file text with the keys in a fixed order, two-space indentation and a final newline, and leaves out the derived fields (`usableRoadIds`, `blockedRoads`) and absent optional fields; it is not yet exported from `kit/engine/src/index.ts`. In one commit: add `export { saveMap } from "./map-saver.js";` to `kit/engine/src/index.ts`; add a line for `saveMap` to the engine API doc (`kit/engine/docs/api.md`); add a line to the kit steering file in `kit/.kiro/steering/` that holds the engine API rules (the maker and applications write map text with `saveMap`, not with their own serializer), and update the steering facts test where it checks that text; add `kit/engine/tests/save-map-export.test.ts` that checks `saveMap` is exported from `src/index.ts` as a function, and that `apps/city-run/maps/city.map.json` and `apps/room-finder/maps/clinic.map.json` each load with `Engine.loadMap`, are saved with `saveMap(engine.getMap())`, and give text whose parsed JSON deep-equals the parsed original. Run `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit` first. This task comes before 1.5. List it as KS0 in the Stage 1 report. Commit: `Engine: export saveMap from the public API`.
    - _Requirements: 23.1, 23.2, 9.2, 10.7_
  - [x] 0.4 Kit change decision (conditional, for defects and other missing exports; KS0 is already planned in 0.3). Review `docs/kit-support.md` and anything found so far. If no defect or other missing export is found, write "not needed" with the date of the check in `docs/kit-defects.md` and make no further kit change. If one is found, decide it before the tasks that depend on it: fix it in its own commit with its own test and a line in the matching kit doc, run `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit` first, and list it as KD1 in the Stage_Report. A missing feature that is neither a defect nor an export is recorded in the Template_Notes and changes no kit file. Run again at the start of any later task that finds a defect, and add a line for kit features found missing late. A second defect is reported to the user before any further kit change. Commit: `Maker: record kit change decision` when the log changes, plus one `Engine: ...` commit for a defect or a missing export.
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 27.2_
  - [x] 0.5 Timing_Harness. Add `scripts/timing.ts` (run by `npm run test:timing`): runs `vitest --run --reporter=json` once alone, then three processes at once, reads each test's duration from the JSON output, prints the slowest ten and exits non-zero when any single test took 1000 ms or more in any of the four runs. Test: a unit test of the pure part (parse the JSON, find the slowest, decide pass or fail) with fixed sample data. Commit: `Maker: add timing harness for three suites at once`.
    - _Requirements: 22.2, 22.3, 27.5_
  - [x] 0.6 Scans. Add `tests/scans.test.ts`: no source file imports a kit path other than `@kit/index.js` or `@starter/*`; no Pure_Code file uses `Date.now`, `new Date`, `performance.now`, `setTimeout` or `localStorage`; no file under `kit/maker/` names an existing product or game (a short word list kept in this test file only, nothing in the UI). Commit: `Maker: add import, clock and name scans`.
    - _Requirements: 1.2, 1.5, 1.6_

- [x] 1. Stage 1: pure core
  - [x] 1.1 Add `src/model/types.ts` (Document, item references, Snap_Result, Problem), `src/model/ids.ts` (`nextId` with counters, loops while the id exists), `src/model/geometry.ts` (point to segment projection, segment crossing, distance, on-segment with `EPS` 0.01) and `src/model/snap.ts` (`snapPoint` as in the design). Add `tests/generators.ts` (small Documents and pointer positions). Unit tests: node beats road beats grid, tie by lowest id, clamping, a road point within `EPS` of an end gives the Node. Properties: Property 4 (snap priority and range) and the id half of Property 10 (`nextId` never returns an existing id, also after an import with odd ids). Commit: `Maker: add geometry, ids and snapping with properties`.
    - **Property 4: Snap priority and range**
    - **Property 10: Ids stay unique (ids)**
    - _Requirements: 4.1, 4.2, 4.3, 4.8, 2.6_
  - [x] 1.2 Add `src/model/junction.ts` (`splitRoadAt`, `addRoadPath`, `joinCrossings`) and the Road constructors in `src/model/edit.ts` (default widths 12, 8, 3, 6). Unit tests: a road ending on a road gives a T junction, two crossing roads give four roads and one new Node, an overlap gives a note and no second Road, a one-way Road keeps its direction in both halves, a doubled point is ignored with a note. Properties: Property 5 (junction invariant), Property 6 (splitting keeps geometry and attributes). Commit: `Maker: add road drawing with junction splitting and properties`.
    - **Property 5: Junction invariant after drawing**
    - **Property 6: Splitting keeps geometry and attributes**
    - _Requirements: 3.2, 3.4, 3.5, 3.7, 4.4, 4.5, 4.6_
  - [x] 1.3 Add to `src/model/edit.ts`: `moveNode`, `deleteItem` (a Node deletes its Roads), `setRoad` (kind, width above 0, `oneWay`), `reverseRoad`, and the error codes for bad numbers. Unit tests: moving keeps attachments and ids, deleting a Road keeps its Nodes, a Node left alone is a loose end, bad width gives an error and the same Document. Properties: Property 7 (nothing dangling), Property 8 (moving keeps structure), the command half of Property 10. Commit: `Maker: add move, delete and road settings with properties`.
    - **Property 7: Deleting leaves nothing dangling**
    - **Property 8: Moving keeps the structure**
    - **Property 10: Ids stay unique (commands)**
    - _Requirements: 3.6, 5.3, 5.4, 5.5, 5.6, 5.7, 4.8_
  - [x] 1.4 Add `src/model/history.ts` (past, present, future; push, undo, redo; keeps at least 200 steps; same reference ignored). Unit tests: limits, redo cleared by a new step, empty stack. Property: Property 9 (undo and redo) over random command sequences from 1.2 and 1.3. Commit: `Maker: add history with undo and redo properties`.
    - **Property 9: Undo and redo**
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_
  - [x] 1.5 Add a thin `src/model/serialize.ts` that depends on 0.3. `documentToText(doc)` converts the Document to the kit's map type (`EngineMap`: the file fields, with empty `usableRoadIds` and `blockedRoads`, which `saveMap` ignores) and calls the kit's `saveMap`; the maker writes no key order or indentation of its own. `textToDocument(text, engine)` reads through the Engine (`loadMap`, then `getMap()`), with the Engine injected, unknown-field notes, size derivation, the 20 MB limit and counters from imported ids. Unit tests: both shipped maps (read from `apps/city-run/maps/city.map.json` and `apps/room-finder/maps/clinic.map.json`) import and export with the same parsed content, the byte comparison is reported in the test output, broken texts (not JSON, version 2, missing field, over the size limit) give a plain error and no Document, an unknown field gives a note, a `style` is kept as it was. Properties: Property 1 (round trip), Property 2 (shipped maps), Property 3 (what the maker writes loads), Property 16 (imported items fit the size). Commit: `Maker: add map file export and import with round-trip properties`.
    - **Property 1: Document round trip**
    - **Property 2: Shipped maps keep their content**
    - **Property 3: What the maker writes loads**
    - **Property 16: Imported items fit the Work_Area_Size**
    - _Requirements: 9.1, 9.2, 9.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.7, 10.8, 2.5_
  - [x] 1.6 Add `src/model/check.ts` (`runCheck(doc, makeEngine)` as in the design, steps 1 to 5; `Debouncer` with an injected Scheduler in `src/model/debounce.ts`). Unit tests: each Problem code with one small Document, a stable order, the Debouncer with a fake Scheduler (runs once after 250 ms of quiet, restarts on change). Properties: Property 11 (cut-off Places against a plain search), Property 12 (Problems name real items). Commit: `Maker: add live check and debouncer with properties`.
    - **Property 11: Cut-off Places agree with a plain search**
    - **Property 12: Problems name real items**
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.8_
  - [x] 1.7 Add `src/model/tool-machine.ts` for the Select and Road Tools (events, state, commands, hints as in the design) and `src/keys.ts` (the key table for all Tools, only Select and Road wired). Table tests: click, click, Enter makes one History step; Escape cancels; double click finishes; drag moves one Node as one step; Delete removes the selection; arrows move by a Grid_Step; an out-of-area click is ignored. Property: any event sequence leaves a Document that the Engine loads without errors. Commit: `Maker: add tool state machine for roads and selection`.
    - _Requirements: 3.1, 3.2, 3.3, 3.8, 5.1, 5.2, 5.7, 18.1, 18.4_

- [x] 2. Stage 1: page
  - [x] 2.1 Add `src/palette.ts` (palette family as in the design, `textPairs`, `linePairs`), `src/voice.ts` (Stage 1 words: titles, buttons, hints, status, every Problem sentence, errors, notes, the snippet), `src/theme.ts` (palette to CSS custom properties). Tests: every colour is valid hex, text pairs at least 4.5 to 1 and outline pairs at least 3 to 1 with the kit's `contrastRatio`, every Problem code has a sentence, a source scan that no other file hard-codes a sentence. Commit: `Maker: add palette and voice files with contrast and voice scans`.
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 8.10_
  - [x] 2.2 Page shell: `index.html` landmarks (header with New, Open, Save, Undo, Redo, Help; Tool bar; main with the editor canvas, the Details panel and the Problems panel; a status line with `role="status"`; a hidden Try_It region left empty for Stage 3), `src/styles.css` (uses custom properties only; layouts at 1100 px, 720 px and below; targets 44 px on touch), the narrow-screen note, `main.ts` wiring of `matchMedia`. Tests: landmarks and `lang`, theme sets every custom property, page text comes from the voice file, build check (static, relative paths, no absolute URL). Commit: `Maker: add page shell and layout`.
    - _Requirements: 1.1, 20.1, 20.2, 20.3, 20.5, 21.3_
  - [x] 2.3 Editor view `src/ui/editor-view.ts` and `src/ui/scheduler.ts`: the kit `Camera` and its functions, dirty-flag redraw in one `requestAnimationFrame`, `drawBelowGroup` and `drawAboveGroup` from the scratch Engine map, the overlays (Grid dots, Work_Area border, Node handles, selection, snap marker, Problem marks with numbers), wheel zoom, drag and Space pan, pinch, `+ - 0`, a wrapper that waits for a size and clears its own note (design: hidden and zero-size views). Pure parts (camera glue, overlay shapes, Problem mark placement) get unit tests with fake canvas calls. If a kit layer cannot be used, record it in `docs/kit-support.md` and draw the layers in the maker, with no kit change. Commit: `Maker: add editor canvas view with pan and zoom`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 8.3, 8.9, 5.8_
  - [x] 2.4 Input wiring `src/ui/input.ts`: convert mouse, touch (pointer events) and keyboard events into tool-machine events, the keyboard cursor, the status line text, the screen-reader text for the selection. Tests: with stub elements and fake events, mouse, touch and keyboard each draw a road with a junction and select, move and delete. Commit: `Maker: wire mouse, touch and keyboard to the tools`.
    - _Requirements: 3.1, 3.2, 3.3, 5.1, 5.2, 5.4, 5.8, 18.2, 18.3_
  - [x] 2.5 Panels: New map dialog (size fields, plain errors, confirmation when there are changes), Save (download, snippet, refusal on a kit error, Problem count), Open (file chooser, notes), Undo and Redo buttons with disabled states, the Details panel for a Road (kind, width, one-way, Reverse), the Problems panel (list, click selects and shows the item, "Join crossings", the "no Problem" line), Grid on or off and step. Tests with stub elements: each panel's wording, errors and enabled states. Commit: `Maker: add new map, save, open, details and problems panels`.
    - _Requirements: 2.2, 2.3, 2.4, 3.6, 4.7, 7.6, 8.6, 8.7, 8.8, 9.1, 9.3, 9.4, 9.5, 10.1, 10.4, 10.8_
  - [x] 2.6 Test probe `src/test-probe.ts` (query `?test`): fields as in the design, each checked first against the kit's public API and the maker's own state; any field that cannot be filled is not promised and is recorded in the Template_Notes. Test: each probe field is filled in a Node test with a stub page. Commit: `Maker: add test probe`.
    - _Requirements: 27.7_
  - [x] 2.7 Browser checks for Stage 1 (`e2e/`): real mouse draws three roads with a junction, selects, moves, deletes, undo and redo; keyboard-only drawing of a road; touch tap drawing at 820 by 1180; save downloads a file that `Engine.loadMap` accepts; opening `city.map.json` and `clinic.map.json` through the file chooser and saving again gives the same content; red marks on a road through a Blocked_Area imported in a test file; no network request; no console or page error. K4 pixel check: the editor canvas shows road pixels and a red mark. Confirm K4 in `docs/kit-support.md`. Commit: `Maker: add browser checks for stage 1`.
    - _Requirements: 22.4, 1.3, 10.7, 8.3_

- [x] 3. Early real-browser look
  - [x] 3.1 Early_Look. Build the page and open it in real Chromium at 1280 by 800, 820 by 1180 and 375 by 667. Draw a small map with the mouse, then with touch at 820, and look at it. Save screenshots to `kit/maker/docs/early-look/` and write `kit/maker/docs/early-look.md`: drawing feel, snap marker visibility, Problem marks and their numbers, readability of palette and text, the canvas after hide and show, target sizes, the 375 px note, K4 pixels, anything that looks wrong. Fix nothing here beyond what blocks the look. List each finding with the task that handles it (3.2 or later). This task comes before any Stage 2 code. Commit: `Maker: record early browser look with screenshots`.
    - _Requirements: 22.5, 27.3_
  - [x] 3.2 Fixes from the look (reserved, empty at first). For each finding of 3.1 that is in scope: add a sub-task here with its fix and its test, one commit each (`Maker: fix <what>`). A finding that needs a finished task to be reopened names that task. A finding that is not fixed is listed as open in `docs/early-look.md` and in the Stage 1 report. If the look finds nothing to fix, write "nothing to fix" in `docs/early-look.md` and make no commit here.
    - _Requirements: 22.5, 27.3_

- [x] 4. City Run rider
  - [x] 4.1 Add `apps/city-run/src/open-zoom.ts` (`openingZoomFactor`, pure, as in the design) and its tests (Property 17: factor from 1 to 16, at that zoom the extent reaches all four canvas edges, an extent made from the canvas corners gives back the zoom it was made at; unit cases for wide, tall and tilted viewports). In `src/views.ts` call `zoomAt` then `follow()` after mounting the full map; add the key `F` and the button `map-whole` ("Show whole city" and "Follow me", words in `src/voice.ts`) to the overlay and its Tab trap, ids in `src/ui/ids.ts`, markup in `index.html`. Rewrite `e2e/fit-overlay.spec.ts` for the new behaviour (content reaches all four edges on open; F shows the whole city inside the margin; F again returns) and name it and the reason in the commit body. Run `npm test` and `npm run test:e2e` in `apps/city-run/`. No file under `kit/` changes. One commit: `City Run: open the full map on the player with a whole-city key`.
    - **Property 17: Opening zoom covers the canvas**
    - _Requirements: 24.1, 24.2, 24.3, 24.4, 24.5, 24.6_

- [x] 5. Stage 1 stop
  - [x] 5.1 Run the Default_Suite, `npm run test:timing` (alone and three at once), the E2E_Suite of the maker and of City Run, `npm --prefix kit/engine run test` and `npm run test:kit` in `kit/`. Mark the finished tasks of groups 0 to 4 in `tasks.md` and `tasks.meta.json` and commit them: `Specs: mark map-maker stage 1 tasks done`. Give the Stage_Report: what works (new map, roads with junctions, select, move, delete, pan, zoom, undo, redo, live check, export, import of both shipped maps, the rider), the kit change KS0 (the `saveMap` export) with its commit, the Early_Look findings and what was fixed or left open, the commits, the test results with times, and anything not done or not verified. Then stop and wait for "go".
    - _Requirements: 25.1, 25.2, 25.5_

- [ ] 6. Stage 2: generator into the kit
  - [~] 6.1 Move the Building_Generator (kit change KS1). Create `kit/starter/` (`package.json`, `tsconfig.json`, `vitest.config.ts`, `README.md`); move `apps/city-run/src/building-generator.ts` and `apps/city-run/src/run/rng.ts` to `kit/starter/src/` with the move tool; make `apps/city-run/src/run/rng.ts` a one-line re-export of `@starter/rng.js`; add the alias `@starter` to City Run's `vite.config.ts`, `vitest.config.ts` and `tsconfig.json` and to the maker's; change the imports in City Run's `src/city-layout.ts` and in the three City Run tests that import the generator. Add `kit/starter/tests/` (determinism by seed, parts inside the 48 envelope, simple share between 25 and 40 percent, `PlacementContext` rejection). Add a line to `kit/README.md` and a run line to `kit/.kiro/steering/application-rules.md`, and update the steering facts test where it checks that text. Run `npm install` in `kit/starter/`, then `npm --prefix kit/starter run test`, `npm --prefix kit/engine run test`, `npm run test:kit` in `kit/`, `npm test` and `npm run test:e2e` in `apps/city-run/`. The City Run city map must be byte-identical afterwards (the existing `city-buildings-map` test covers it). One commit: `Starter: move building generator into the kit`.
    - _Requirements: 14.1, 23.1, 23.2, 23.5_

- [ ] 7. Stage 2: things on the map
  - [~] 7.1 Places. Commands in `src/model/places.ts` (add, rename, category, move, delete; name 1 to 60 characters not only spaces; category list and free text of 1 to 30 characters), the Place Tool in the tool machine (key P), the add-Place dialog (name, category), the Details panel for a Place, the `same-name` hint, the voice words. Unit tests and the tool-machine table for the Place Tool; property: any sequence of Place commands leaves a Document that the Engine loads. Commit: `Maker: add places`.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 18.1_
  - [~] 7.2 Blocked areas. Commands in `src/model/areas.ts` (add with at least 3 points, kind, move vertex, move whole, delete), the Area Tool (key A, finish with Enter or double click, plain message for fewer than 3 points), vertex handles and a whole-area drag, the Details panel, the kinds `mountain`, `water`, `wall`. Unit tests and the tool-machine table; a test that a Road through an area is listed by the Check and marked red (kit notice); property: area commands leave a loadable Document. Commit: `Maker: add blocked areas`.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 8.3_
  - [~] 7.3 Block props. Commands in `src/model/props.ts` (add with the kind defaults of Requirement 13.2, set width, depth, `blockHeight`, rotation, move, delete; bad numbers keep the old value), the Block Tool (key B), the Details panel fields, imported Props of other kinds kept and listed as unchanged. Unit tests; property: Prop commands leave a loadable Document and never touch Props of other kinds. Commit: `Maker: add block props with a height`.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_
  - [~] 7.4 Building tool. `placeBuilding` and `buildingGroupOf` in `src/model/building.ts` using `@starter/building-generator.js`, the Building Tool (key G, preview of the footprint, "Another shape" next seed, the "no room" message), group select and group delete as one History step. Unit tests (no room next to a Road or an area, group pattern, import keeps the parts as ordinary Props). Property: Property 15 (a Building is one step). Commit: `Maker: add building tool using the kit generator`.
    - **Property 15: A Building is one step**
    - _Requirements: 14.2, 14.3, 14.4, 14.5, 14.6, 14.7_
  - [~] 7.5 Background picture. `src/ui/picture.ts` (read, decode, `asImageHandle`, types and the 20 MB limit, plain errors), the Picture Tool and panel (key I; scale, opacity from 0.1 to 1, Remove), `setBackground` and `removeBackground` commands, the `images` lookup passed to the editor layers, the missing-picture note and chooser on import, the "no position in the format" line. Unit tests for the commands and the lookup; K9 is confirmed in 8.1. Commit: `Maker: add background picture`.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 10.6, 9.6_

- [ ] 8. Stage 2: browser checks and fixes
  - [~] 8.1 Browser checks for Stage 2: a Place added by mouse and named, a Blocked_Area drawn by keyboard, a Block_Prop and a Building dropped by touch at 820, group delete and undo of a Building, a picture chosen through the file chooser and traced over (K9 pixel check), the editor canvas hidden and shown (`display: none` at 1280, tab switch at 375) with pixels after the show and no leftover error note (design: hidden and zero-size views), export of the whole map loaded by `Engine.loadMap` with a route from one Place to another. Confirm K9 in `docs/kit-support.md`. Commit: `Maker: add browser checks for stage 2`.
    - _Requirements: 22.4, 27.4, 15.3_
  - [~] 8.2 Fixes from the Stage 2 browser checks (reserved, empty at first). Same rule as 3.2: each finding becomes a sub-task with its fix and test in one commit, or is listed as open at once. If there is nothing to fix, write "nothing to fix" in `docs/stage-notes.md` and make no commit here.
    - _Requirements: 27.3_

- [ ] 9. Stage 2 stop
  - [~] 9.1 Run all suites as in 5.1. Mark the finished tasks of groups 6 to 8 and commit the status files: `Specs: mark map-maker stage 2 tasks done`. Give the Stage_Report (what works: places, blocked areas, block props, building tool, background picture; the kit change KS1 with its commit; findings fixed or open; test results with times; not done or not verified). Stop and wait for "go".
    - _Requirements: 25.1, 25.2, 25.5_

- [ ] 10. Stage 3: Try it
  - [~] 10.1 Add `src/model/try-session.ts` (`TrySession` as in the design: `load`, `setStart`, `setDestination`, `snapshot`, default start). Unit tests: first load, a changed map keeps start and destination, a deleted destination Place clears with a note, a refused load keeps the old map and gives the message, no route when there is no way with the Engine's message. Property: Property 14 (Try_It stays consistent after edits). Commit: `Maker: add try-it session with consistency property`.
    - **Property 14: Try_It stays consistent after edits**
    - _Requirements: 16.3, 16.4, 16.6, 16.7, 16.8, 16.9_
  - [~] 10.2 Try_It panel `src/ui/try-panel.ts`: `mountFullMap` on its canvas with `onSelect`, `onNotice`, `liveRegion` and `images`; the Flat or Tilted switch (destroy then mount again, or two canvases if K5 fails); Start and Destination Place lists; "Next click sets Destination or Start" through `onSelect` (or the list-only fallback if K6 fails); the guidance line and the live region; the no-way message; the 250 ms update from the Document through the Debouncer; "Fit"; the wrapper that waits for a size. Unit tests with fake mounts: options passed, switch, update, no-way, `ViewError` shown while the editor goes on. Commit: `Maker: add try-it panel with flat and tilted views`.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.9, 16.10, 16.11_
  - [~] 10.3 Browser checks for Stage 3: draw two roads and two Places, press Try it, pick start and destination, see the route line (pixels) and the guidance text; delete a road and see the route change or the no-way message within a second; switch to tilted with a Building on the map and see raised blocks (pixels); hide and show the Try_It region at 1280 and at 375 (tab switch) and see it draw again with no error note (design: hidden and zero-size views); start by click works or the fallback is used; Try_It at 375 by 667 has no horizontal scroll. Confirm K5 to K8 in `docs/kit-support.md`. Commit: `Maker: add browser checks for try it`.
    - _Requirements: 22.4, 27.4, 16.2, 16.7, 16.10, 16.11_
  - [~] 10.4 Fixes from the Stage 3 browser checks (reserved, empty at first). Same rule as 3.2. If there is nothing to fix, write "nothing to fix" in `docs/stage-notes.md` and make no commit here.
    - _Requirements: 27.3_

- [ ] 11. Stage 3 stop
  - [~] 11.1 Run all suites as in 5.1. Mark the finished tasks of groups 10 and 11 and commit the status files: `Specs: mark map-maker stage 3 tasks done`. Give the Stage_Report (what works in Try_It, which K points were confirmed or not, findings, test results with times, not done or not verified). Stop and wait for "go".
    - _Requirements: 25.1, 25.2, 25.5_

- [ ] 12. Stage 4: comfort, measurement and documents
  - [~] 12.1 Add `src/model/autosave.ts` (`save`, `load`, versioned JSON, storage injected, bad text and refused write handled, picture only up to 1,000,000 characters) and `startOver` as an undoable command. Unit tests with a fake storage: first run, unknown version kept in storage, refused write, 1 MB picture limit. Property: Property 13 (round trip and bad text). Commit: `Maker: add autosave and start over with properties`.
    - **Property 13: Autosave round trip and bad text**
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.7, 17.8_
  - [~] 12.2 Wire the Autosave to the page: write 1000 ms after the last change through the Scheduler, load on open with the plain note, the "last saved" line, the "Start over" button and its confirmation dialog, the not-kept notes. Tests with stub elements and a fake storage and Scheduler. Commit: `Maker: wire autosave and start over to the page`.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.8_
  - [~] 12.3 Keyboard for every Tool: the keyboard cursor in the Area, Place, Block, Building and Picture Tools, Tab to the next item on the canvas, Shift for ten steps, the focus mark and tab order of all controls. Tests: a test that every Tool in the key table has a key and a keyboard way to its main action, and that each key of the table is listed in the help text; tool-machine tables for the keyboard path of each Tool. Commit: `Maker: finish keyboard use for every tool`.
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.6, 18.7_
  - [~] 12.4 Help panel: `?` and the Help button open it; Escape and Close close it and return focus; at most 150 words per Tool; the key list built from `src/keys.ts`; the limits of the maker from Requirement 26; the first-visit hint. Tests: word counts, focus return, every limit line present, every key listed. Commit: `Maker: add help panel`.
    - _Requirements: 18.5, 19.1, 19.2, 19.3, 19.4, 26.1, 26.2, 26.3, 26.4, 26.5, 26.6, 26.7, 26.8, 26.9, 26.10_
  - [~] 12.5 Small screen: below the Editing_Width the page shows the plain note, the Draw view and Try_It as two tabs, pan and zoom by touch, the Check list, Save and Open, and no Tool buttons; at or above it every Tool is offered. Tests: the layout choice as a pure function of the width, the tab wiring with stubs. Commit: `Maker: add small-screen mode with tabs`.
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5_
  - [~] 12.6 Speed measurement. Add `scripts/measure.ts` (`npm run measure`): generate a map of 5,000 roads, report the time of `runCheck`, `documentToText` and `textToDocument`; add `e2e/frame-time.spec.ts` that loads the same map into the page and reports the editor frame time and the Try_It frame time. Report the numbers and the machine; set no pass or fail threshold. Test: the generator makes exactly 5,000 roads and a loadable map. Commit: `Maker: measure check, export and frame times on 5,000 roads`.
    - _Requirements: 22.7_
  - [~] 12.7 Hook check. Save a map file in the editor and finish one spec task, then record for each kit hook (`check-map-file`, `kit-tests-after-task`) whether it fired, the workspace folder and the output in `kit/maker/docs/hook-log.md`; if a hook did not fire, run its command by hand as in `kit/README.md` and record it as manual, with the line that the hooks fire when `kit/` is the workspace folder. Test: the log has an entry for each hook. Commit: `Maker: record kit hook check`.
    - _Requirements: 27.6_
  - [~] 12.8 Documents. Write `kit/maker/README.md` (what it is, run, build, test, test:timing, test:e2e, measure, the stages, the limits of Requirement 26, how the shipped maps open in it, where the logs and screenshots are; no existing product named) and add a line about `maker/` to `kit/README.md`. Test: the README mentions every script in `package.json`. Commit: `Maker: add README and kit README line`.
    - _Requirements: 1.5, 26.1_
  - [~] 12.9 Browser checks for Stage 4 and Template_Notes. Browser checks: draw, reload, find the map again with the plain note; Start over and undo it; the whole page at 375 by 667 (no horizontal scroll, tabs, targets 44 px, view, Try_It, Save, Open); a full keyboard-only session from a new map to a saved file. Then write the Template_Notes in `design.md` from the git log, `docs/kit-support.md`, `docs/early-look.md`, `docs/hook-log.md` and the checks: for each lesson of Requirement 27 say what helped, what was done and whether the template still lacks it, with proposals, and change no template file. Commit: `Maker: add browser checks for stage 4` and `Specs: record template notes for the map maker` (one commit each).
    - _Requirements: 22.4, 27.1, 27.8, 20.1, 17.2, 18.4_

- [ ] 13. Stage 4 stop and final report
  - [~] 13.1 Run all suites as in 5.1, and `npm run measure`. Mark the finished tasks of groups 12 and 13 and commit the status files: `Specs: mark map-maker stage 4 tasks done`. Give the final report: real `git status`; the commit list of all four Stages; test results with times (Default_Suite, Timing_Harness alone and three at once, E2E_Suite of the maker and City Run, engine tests, `test:kit`, starter tests); the measured speeds with the machine; every change under `kit/` and `apps/` with its commit; which map-format features the maker does not cover (Requirement 26); every decision made on the user's behalf (design, "Decisions taken on the user's behalf"); what would be cut first; anything not done or not verified. Then stop.
    - _Requirements: 25.1, 25.2, 23.5_

## Notes

- Property tests are written inside the task of the code they test and share its commit, each annotated with its property number. Property 2 is an example check on the two shipped maps. Property 17 belongs to the City Run rider (task 4.1).
- Tasks 0.2, 0.4 and 3.2, 8.2, 10.4 are the places where a finding can turn into a kit change or a fix. A kit defect found anywhere else sends the work back to 0.4 before any task that depends on the fix.
- The planned kit changes are KS0 (task 0.3, the `saveMap` export, before 1.5) and KS1 (task 6.1, the generator move); neither is a defect. The only planned change outside `kit/maker/` besides KS1 is the City Run rider (task 4.1).
- Tasks 3.2, 8.2 and 10.4 are empty slots by design. They produce a commit only when a finding exists; otherwise they write one line in a notes file.
- The Stage stops (5.1, 9.1, 11.1, 13.1) give a report and wait for "go". No later task starts before the answer.
- Cut order, if effort runs short (design, "What would be cut first"): the Flat or Tilted switch (part of 10.2), the background picture (7.5), the building tool (7.4) with the generator move (6.1), one-way editing (part of 1.3 and 2.5), "Join crossings" (part of 1.2 and 2.5), the per-Tool help text (part of 12.4).
- Commit plan: about 45 commits for the four Stages (group 0: 5 to 6, group 1: 7, group 2: 7, group 3: 1 plus fixes, group 4: 1, group 6: 1, group 7: 5, group 8: 1 plus fixes, group 10: 3 plus fixes, group 12: 10, and 4 status and report commits at the stops).
- Aim for 600 credits and stop and report at 700; no credit figure goes into the repository.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["0.1"] },
    { "id": 1, "tasks": ["0.2"] },
    { "id": 2, "tasks": ["0.3"] },
    { "id": 3, "tasks": ["0.4"] },
    { "id": 4, "tasks": ["0.5"] },
    { "id": 5, "tasks": ["0.6"] },
    { "id": 6, "tasks": ["1.1"] },
    { "id": 7, "tasks": ["1.2"] },
    { "id": 8, "tasks": ["1.3"] },
    { "id": 9, "tasks": ["1.4"] },
    { "id": 10, "tasks": ["1.5"] },
    { "id": 11, "tasks": ["1.6"] },
    { "id": 12, "tasks": ["1.7"] },
    { "id": 13, "tasks": ["2.1"] },
    { "id": 14, "tasks": ["2.2"] },
    { "id": 15, "tasks": ["2.3"] },
    { "id": 16, "tasks": ["2.4"] },
    { "id": 17, "tasks": ["2.5"] },
    { "id": 18, "tasks": ["2.6"] },
    { "id": 19, "tasks": ["2.7"] },
    { "id": 20, "tasks": ["3.1"] },
    { "id": 21, "tasks": ["3.2"] },
    { "id": 22, "tasks": ["4.1"] },
    { "id": 23, "tasks": ["5.1"] },
    { "id": 24, "tasks": ["6.1"] },
    { "id": 25, "tasks": ["7.1"] },
    { "id": 26, "tasks": ["7.2"] },
    { "id": 27, "tasks": ["7.3"] },
    { "id": 28, "tasks": ["7.4"] },
    { "id": 29, "tasks": ["7.5"] },
    { "id": 30, "tasks": ["8.1"] },
    { "id": 31, "tasks": ["8.2"] },
    { "id": 32, "tasks": ["9.1"] },
    { "id": 33, "tasks": ["10.1"] },
    { "id": 34, "tasks": ["10.2"] },
    { "id": 35, "tasks": ["10.3"] },
    { "id": 36, "tasks": ["10.4"] },
    { "id": 37, "tasks": ["11.1"] },
    { "id": 38, "tasks": ["12.1"] },
    { "id": 39, "tasks": ["12.2"] },
    { "id": 40, "tasks": ["12.3"] },
    { "id": 41, "tasks": ["12.4"] },
    { "id": 42, "tasks": ["12.5"] },
    { "id": 43, "tasks": ["12.6"] },
    { "id": 44, "tasks": ["12.7"] },
    { "id": 45, "tasks": ["12.8"] },
    { "id": 46, "tasks": ["12.9"] },
    { "id": 47, "tasks": ["13.1"] }
  ]
}
```

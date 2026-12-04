# Implementation Plan: Map Maker

## Overview

Block F builds the Map_Maker in `kit/maker/`, from the kit's spec template adapted to a tool (Requirement 27). Stage 1 (groups 0 to 5) is finished. The remaining work is in this order, and everything in it stays inside `kit/maker/`:

1. Group 6, review fixes: no list of product names anywhere (6.1), a cheap build test (6.2), a one-line hint for the active tool (6.3).
2. Group 7, part A: the Place tool.
3. Group 8, part B: the Try it panel in full, followed by a stop task (8.5): short report, wait for "go".
4. Group 9, part C: the blocked area tool and the block prop tool, with browser checks.
5. Group 10, part D: autosave and start over, keyboard use for every tool, help panel, small-screen layout, then speed measurement, hook check, docs and Template_Notes, followed by the final stop task (10.10): short report, wait for "go".
6. Group 11, last round: Try it start heading, kind choosers, focus after New map, check pause, followed by a stop task (11.5): short report, wait for "go".

Out of scope here: built later by the user on another branch (credits are short): the move of the building generator into the kit (KS1), the building tool and the background picture. They are removed from this plan and from the requirements and design. No remaining task touches `apps/`, `kit/engine/` or `kit/starter/`.

The design refers to tasks by the ids of this file: kit support log 0.2, `saveMap` export 0.3, defect decision 0.4, Timing_Harness 0.5, test probe 2.6, Early_Look 3.1, fixes from the look 3.2, hide and show checks 9.3 and 8.3, hook check 10.8, Template_Notes 10.9.

## Working rules

- Each task ends with its own commit that holds the code and its tests. A task with several sub-tasks of the same parent may commit them together; sub-tasks of different parents never share a commit. Every commit builds and passes the Default_Suite.
- Before each commit run, each as its own command: `npm test` in `kit/maker/`. Before a commit that adds a property test, run `npm run test:timing` in `kit/maker/` and write the alone time of each new property test in the commit body.
- Commit subject `Area: what changed` (`Maker:`, `Specs:`), at most 72 characters, body wrapped at 72 characters saying why and how it was verified. Branch `wip/build` only; never switch branches and never touch `main`. Stage by path (`git add <path>`), never `git add -A` or `git add .`. Never use `git reset`; fix staging with `git restore --staged <path>`. No attribution lines. Never push.
- Files outside `kit/maker/` may change only in these cases: the spec files, and the one line of the root steering file in 6.1. History, finished and not to be repeated: the `saveMap` export (0.3) and the City Run rider (4.1) changed files outside `kit/maker/`. No remaining task touches `apps/`, `kit/engine/`, `kit/starter/` or `kit/.kiro/templates/`.
- Stop at once and report if a fault needs a change outside `kit/maker/`. Make no such change.
- The Map_Maker imports the kit through `@kit/index.js` only. Pure_Code under `src/model/` reads no clock, no DOM, no storage.
- Every property test uses `numRuns` of at least 100, small generated Documents, and runs alone in under 1 second and also in the three-at-once run of the Timing_Harness. No test is skipped, no time limit is raised, no threshold is loosened. A test that cannot be made to pass is reported, not changed.
- Status marks in this file and in `tasks.meta.json` are committed only at the stops (8.5, 10.10 and 11.5), in one commit. A spec amendment is one commit for requirements, design and tasks together.
- Shell: one command per call, no chains with `;` or `&&`, no pipes. Files are created and edited with file tools. Long-running servers (`vite`, `vite preview`) are started as background processes, never as foreground commands.
- A finding of an Early_Look or of a browser check is turned into a task or listed as open at once; it is never left only in a log.
- Effort: aim for 600 credits and stop and report at 700, wherever the work is. This line is the only place a figure appears; no credit figure goes into a report, a commit or any other file.
- At each stop give: the real `git status` output, the commits since the last stop, test results with times (Default_Suite, Timing_Harness, E2E_Suite), what works, what is not done or not verified, said plainly. Then wait for "go".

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

- [x] 6. Review fixes (inside `kit/maker/` only)
  - [x] 6.1 Remove the real product and game name list. In `kit/maker/tests/scans.test.ts` delete the name word list and the product-name scan test; keep the import scan and the clock scan. Search `kit/maker/` (source, tests, docs, scripts, README) for any real product or game name and remove each one found, so the repository holds no such name anywhere, test files and docs included; the search term list is typed once into the search call and is not saved in any file. Add one line to the root steering file `.kiro/steering/project-rules.md` (it exists): no list of real product or game names may be kept anywhere in the repository, including tests. Requirement 1.5 is already reworded in the spec (names simply do not appear; no scan). Run `npm test` in `kit/maker/`. Commit: `Maker: remove product name list and its scan`.
    - _Requirements: 1.2, 1.5, 1.6_
  - [x] 6.2 Make the build-output test cheap. In `tests/page.test.ts`, the test "makes static files with relative paths and no absolute URL" runs a full build inside the test body and is slow when three suites run at once. Build once outside the test body (at module level, at collection time, or in a Vitest `globalSetup`), or move the build-output check into the browser-check run (`npm run test:e2e`); the test must pass in the three-at-once run of `npm run test:timing`. No time limit is raised and no assertion is loosened or skipped. Run `npm test` and `npm run test:timing`. Commit: `Maker: make the build output test cheap`.
    - _Requirements: 1.1, 22.2, 22.3_
  - [x] 6.3 One-line hint for the active tool. While drawing, show a one-line hint near the canvas for the active tool; for the Road tool: "Click to add points. Enter finishes. Escape cancels." The words live in `src/voice.ts` (a hint for every tool that is wired now: Select and Road; each later tool task adds its own hint with its own test). A unit test checks that every wired tool has a hint, that the hint changes with the tool, and that the Road hint reads as above; an e2e check chooses the Road tool and sees the hint near the canvas. Run `npm test` and `npm run test:e2e`. Commit: `Maker: show a one-line hint for the active tool`.
    - _Requirements: 19.5, 3.8, 21.3_

- [x] 7. Part A: places
  - [x] 7.1 Places. Commands in `src/model/places.ts` (add, rename, category, move, delete; name 1 to 60 characters not only spaces; category list and free text of 1 to 30 characters), the Place Tool in the tool machine (key P), the add-Place dialog (name, category), the Details panel for a Place, the `same-name` hint, the voice words, and the Place Tool's one-line hint (6.3). Unit tests and the tool-machine table for the Place Tool; property: any sequence of Place commands leaves a Document that the Engine loads. Commit: `Maker: add places`.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 18.1, 19.5_

- [x] 8. Part B: Try it
  - [x] 8.1 Add `src/model/try-session.ts` (`TrySession` as in the design: `load`, `setStart`, `setDestination`, `snapshot`, default start). Unit tests: first load, a changed map keeps start and destination, a deleted destination Place clears with a note, a refused load keeps the old map and gives the message, no route when there is no way with the Engine's message. Property: Property 14 (Try_It stays consistent after edits). Commit: `Maker: add try-it session with consistency property`.
    - **Property 14: Try_It stays consistent after edits**
    - _Requirements: 16.3, 16.4, 16.6, 16.7, 16.8, 16.9_
  - [x] 8.2 Try_It panel `src/ui/try-panel.ts`: `mountFullMap` on its canvas with `onSelect`, `onNotice` and `liveRegion`; the Flat or Tilted switch (destroy then mount again, or two canvases if K5 fails); Start and Destination Place lists; "Next click sets Destination or Start" through `onSelect` (or the list-only fallback if K6 fails); the guidance line and the live region; the no-way message; the 250 ms update from the Document through the Debouncer; "Fit"; the wrapper that waits for a size. Unit tests with fake mounts: options passed, switch, update, no-way, `ViewError` shown while the editor goes on. Commit: `Maker: add try-it panel with flat and tilted views`.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.9, 16.10, 16.11_
  - [x] 8.3 Browser checks for Try it: draw two roads and two Places, press Try it, pick start and destination, see the route line (pixels) and the guidance text; delete a road and see the route change or the no-way message within a second; switch to tilted with block props on the map (an imported test map holds them) and see raised blocks (pixels); hide and show the Try_It region at 1280 and at 375 (tab switch) and see it draw again with no error note (design: hidden and zero-size views); start by click works or the fallback is used; Try_It at 375 by 667 has no horizontal scroll. Confirm K5 to K8 in `docs/kit-support.md`. Commit: `Maker: add browser checks for try it`.
    - _Requirements: 22.4, 27.4, 16.2, 16.7, 16.10, 16.11_
  - [x] 8.4 Fixes from the Try it browser checks (reserved, empty at first). Same rule as 3.2: each finding becomes a sub-task with its fix and test in one commit, or is listed as open at once. If there is nothing to fix, write "nothing to fix" in `docs/stage-notes.md` and make no commit here.
    - _Requirements: 27.3_
  - [x] 8.5 Stop after part B. Run the Default_Suite, `npm run test:timing` (alone and three at once) and the E2E_Suite of the maker. Mark the finished tasks of groups 6 to 8 in `tasks.md` and `tasks.meta.json` and commit them: `Specs: mark map-maker tasks done after try it`. Give a short report: the real `git status`, the commits since the last stop, test results with times, what works in Try_It, which K points were confirmed or not, findings, what is not done or not verified. Then stop and wait for "go".
    - _Requirements: 25.1, 25.2, 25.5_

- [x] 9. Part C: blocked areas and block props
  - [x] 9.1 Blocked areas. Commands in `src/model/areas.ts` (add with at least 3 points, kind, move vertex, move whole, delete), the Area Tool (key A, finish with Enter or double click, plain message for fewer than 3 points), vertex handles and a whole-area drag, the Details panel, the kinds `mountain`, `water`, `wall`, and the Area Tool's one-line hint (6.3). Unit tests and the tool-machine table; a test that a Road through an area is listed by the Check and marked red (kit notice); property: area commands leave a loadable Document. Commit: `Maker: add blocked areas`.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 8.3, 19.5_
  - [x] 9.2 Block props. Commands in `src/model/props.ts` (add with the kind defaults of Requirement 13.2, set width, depth, `blockHeight`, rotation, move, delete; bad numbers keep the old value), the Block Tool (key B), the Details panel fields, imported Props of other kinds kept and listed as unchanged, and the Block Tool's one-line hint (6.3). Unit tests; property: Prop commands leave a loadable Document and never touch Props of other kinds. Commit: `Maker: add block props with a height`.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 19.5_
  - [x] 9.3 Browser checks for part C: a Place added by mouse and named, a Blocked_Area drawn by keyboard, a Block_Prop dropped by touch at 820, the editor canvas hidden and shown (`display: none` at 1280, tab switch at 375) with pixels after the show and no leftover error note (design: hidden and zero-size views), export of the whole map loaded by `Engine.loadMap` with a route from one Place to another. Commit: `Maker: add browser checks for areas and block props`.
    - _Requirements: 22.4, 27.4, 11.1, 12.2, 13.1_
  - [x] 9.4 Fixes from the part C browser checks (reserved, empty at first). Same rule as 3.2. If there is nothing to fix, write "nothing to fix" in `docs/stage-notes.md` and make no commit here.
    - _Requirements: 27.3_

- [x] 10. Part D: comfort, measurement and documents
  - [x] 10.1 Add `src/model/autosave.ts` (`save`, `load`, versioned JSON, storage injected, bad text and refused write handled) and `startOver` as an undoable command. Unit tests with a fake storage: first run, unknown version kept in storage, refused write. Property: Property 13 (round trip and bad text). Commit: `Maker: add autosave and start over with properties`.
    - **Property 13: Autosave round trip and bad text**
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5_
  - [x] 10.2 Wire the Autosave to the page: write 1000 ms after the last change through the Scheduler, load on open with the plain note, the "last saved" line, the "Start over" button and its confirmation dialog, the not-kept note. Tests with stub elements and a fake storage and Scheduler. Commit: `Maker: wire autosave and start over to the page`.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6_
  - [x] 10.3 Keyboard for every tool: the keyboard cursor in the Area, Place and Block Tools, Tab to the next item on the canvas, Shift for ten steps, the focus mark and tab order of all controls. Tests: every wired Tool in the key table has a key and a keyboard way to its main action, and each key of the table is listed in the help text; tool-machine tables for the keyboard path of each Tool. Commit: `Maker: finish keyboard use for every tool`.
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.6, 18.7_
  - [x] 10.4 Help panel: `?` and the Help button open it; Escape and Close close it and return focus; at most 150 words per Tool; the key list built from `src/keys.ts`; the limits of the maker from Requirement 26; the first-visit hint. Tests: word counts, focus return, every limit line present, every key listed. Commit: `Maker: add help panel`.
    - _Requirements: 18.5, 19.1, 19.2, 19.3, 19.4, 26.1, 26.2, 26.3, 26.4, 26.5, 26.6, 26.7, 26.8, 26.9, 26.10_
  - [x] 10.5 Small screen: below the Editing_Width the page shows the plain note, the Draw view and Try_It as two tabs, pan and zoom by touch, the Check list, Save and Open, and no Tool buttons; at or above it every Tool is offered. Tests: the layout choice as a pure function of the width, the tab wiring with stubs. Commit: `Maker: add small-screen mode with tabs`.
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5_
  - [x] 10.5a Side-by-side layout: on screens 1100 px wide and up, Try it sits beside the editor (editor left, Try it right, both visible without scrolling), so a change in the map shows in Try it at once; below 1100 px Try it stays under the editor (and at narrow widths the tab behaviour stays). The Details, Problems and Save panels stay reachable (the right column scrolls by itself or they move under). Unit test of the layout rules (CSS and media query contents). E2e check at 1280 by 800 and 1100 by 700: editor canvas and Try it canvas both inside the viewport, no page scroll, a road drawn in the editor shows in Try it within a second; at 1099 and 820 Try it is under the editor. Commit: `Maker: put Try it beside the editor on wide screens`.
    - _Requirements: 16.12, 16.13, 20.1_
  - [x] 10.6 Browser checks for part D: draw, reload, find the map again with the plain note; Start over and undo it; the whole page at 375 by 667 (no horizontal scroll, tabs, targets 44 px, view, Try_It, Save, Open); the side-by-side layout of 10.5a at 1280 by 800, 1100 by 700, 1099 and 820; a full keyboard-only session from a new map to a saved file. Commit: `Maker: add browser checks for comfort`.
    - _Requirements: 22.4, 20.1, 17.2, 18.4, 16.12, 16.13_
  - [x] 10.7 Speed measurement. Add `scripts/measure.ts` (`npm run measure`): generate a map of 5,000 roads, report the time of `runCheck`, `documentToText` and `textToDocument`; add `e2e/frame-time.spec.ts` that loads the same map into the page and reports the editor frame time and the Try_It frame time. Report the numbers and the machine; set no pass or fail threshold. Test: the generator makes exactly 5,000 roads and a loadable map. Commit: `Maker: measure check, export and frame times on 5,000 roads`.
    - _Requirements: 22.7_
  - [x] 10.8 Hook check. Save a map file in the editor and finish one spec task, then record for each kit hook (`check-map-file`, `kit-tests-after-task`) whether it fired, the workspace folder and the output in `kit/maker/docs/hook-log.md`; if a hook did not fire, run its command by hand as in `kit/README.md` and record it as manual, with the line that the hooks fire when `kit/` is the workspace folder. Test: the log has an entry for each hook. Commit: `Maker: record kit hook check`.
    - _Requirements: 27.6_
  - [x] 10.9 Documents and Template_Notes. Write `kit/maker/README.md` (what it is, run, build, test, test:timing, test:e2e, measure, the parts built, the limits of Requirement 26, how the shipped maps open in it, where the logs and screenshots are; no existing product named; a line that the building tool and the background picture are built elsewhere). Do not edit `kit/README.md` (outside `kit/maker/`). Test: the README mentions every script in `package.json`. Then write the Template_Notes in `design.md` from the git log, `docs/kit-support.md`, `docs/early-look.md`, `docs/hook-log.md` and the checks: for each lesson of Requirement 27 say what helped, what was done and whether the template still lacks it, with proposals, and change no template file. Commits: `Maker: add README` and `Specs: record template notes for the map maker` (one commit each).
    - _Requirements: 1.5, 26.1, 27.1, 27.8_
  - [x] 10.10 Final stop after part D. Run all suites as in 8.5, and `npm run measure`. Mark the finished tasks of groups 9 and 10 and commit the status files: `Specs: mark map-maker tasks done after comfort`. Give the final report: real `git status`; the commit list since the last stop; test results with times (Default_Suite, Timing_Harness alone and three at once, E2E_Suite); the measured speeds with the machine; which map-format features the maker does not cover (Requirement 26, and the three parts built elsewhere); every decision made on the user's behalf (design, "Decisions taken on the user's behalf"); anything not done or not verified. Then stop and wait for "go".
    - _Requirements: 25.1, 25.2, 23.5_

- [x] 11. Last round (inside `kit/maker/` only)
  - [x] 11.1 Try it starts facing along the first stretch of the route. With a start and a destination set, the first guidance line must not read "Turn back in 0" or any turn before moving. In `TrySession` (`src/model/try-session.ts`, `feedPosition` heading) take the heading from the first stretch of the Route (first Route point to the next), as Room Finder does (read `apps/room-finder/src/game.ts` only; edit nothing outside `kit/maker/`). Unit test: Routes going east, north, west and south give a first line that is not a turn-back; a property over generated small maps if cheap. Update the e2e check if needed. Commit: `Maker: start Try it facing along the first stretch of the route`.
    - _Requirements: 28.1, 28.2, 28.11_
  - [x] 11.2 Kind choosers. While the Blocked area tool or the Block tool is active, show a labelled `<select>` for the kind next to the tool hint (area: mountain, water, wall; block: building, house, tower, wall-block); the new item gets that kind (the tool machine already has `choose {areaKind}` and `choose {blockKind}`). Keyboard reachable (tab order, label, native keys; changing it keeps the canvas state; Escape or Tab returns focus to the canvas). Words in `src/voice.ts`. Unit tests with stubs and one browser check each (area, block) that the saved file holds the chosen kind. Commit: `Maker: add kind choosers for blocked areas and blocks` (may be two commits, one per tool).
    - _Requirements: 28.3, 28.4, 28.5, 28.6, 28.11_
  - [x] 11.3 Focus after New map. When the New map dialog closes (create or cancel) focus returns to the editor canvas. Remove the direct `page.focus("#editor-canvas")` from the keyboard-only session check in `e2e/comfort.spec.ts` so it relies on this. Unit test with stubs. Commit: `Maker: return focus to the canvas after New map`.
    - _Requirements: 28.7, 28.11_
  - [x] 11.4 Check pause. Run the Check after a quiet period: 250 ms for maps under 1,000 Roads, 600 ms for 1,000 Roads or more (`checkWaitMs`, documented in the design), through the existing `Debouncer`, and show "Checking..." (word in `voice.ts`, Problems panel, `role="status"`) while it runs: set the text, yield one frame with the Scheduler, then run. `runCheck` and its tests stay unchanged and green. Unit test with a fake Scheduler (text shown, then problems; the quiet period restarts on change; a small map uses the short wait). E2e check on a map of 5,000 roads (`generateDocument` in `src/model/generate.ts`): "Checking..." appears and then the Problems panel settles. Add a note to `docs/speed.md`. Commit: `Maker: run the check after a pause and say Checking`.
    - _Requirements: 28.8, 28.9, 28.10, 28.11, 8.1_
  - [x] 11.5 Stop. Run all suites in `kit/maker/` (`npm test`, `npm run typecheck`, `npm run build`, `npm run test:timing`, `npm run test:e2e`, `npm run measure`), mark group 11 done in `tasks.md` and `tasks.meta.json`, commit the status files: `Specs: mark map-maker last round done`. Give a short report (real `git status`, commits, test results with times, speeds, what is not done or not verified) and wait for "go".
    - _Requirements: 25.1, 25.2_

- [x] 12. Redesign round (2026-12-04, branch `redesign`)

  The owner asked for a redesign of how the pages look (the page round the maps, not the maps). The look is in `docs/look.md`; design.md, "Redesign round", says how the maker's page joins it. No requirement changes. The sub-task is one commit with its code, its tests and its tick here; its entry is filled in then: what the user saw, the cause, what changed, what was verified with numbers, and what was not.

  - [x] 12.1 Page colours in the ink of the landing page with one amber accent, the name row with the link back and the mark, panel titles as labels, a line round a dialog. What the visitor saw (live page at 1440 by 900, 1280 by 800 and 375 by 812): an editor in neutral greys with a blue accent that shared no colour, type or mark with the landing page that links to it, and had no way back to that page; the titles of the panels were plain small text; a dialog was told from the editor by a wide blurred shadow, the only shadow of the four pages. Cause: the page was built before there was a look for the family (`docs/look.md` now says what the pages share; design.md, "Redesign round", says how this page joins it). What changed: `src/palette.ts`, page colours only: `page` `#12181c`, `field` `#0e1418`, `panel` `#1b242a`, `viewport` and `outsideMap` `#243038`, `panelHeader` `#222d34`, `widget` `#34424b`, `widgetHover` `#415059`, `ink` `#efe9dc`, `inkSoft` `#a9b2b5`, `disabledText` `#8d9aa0`, `outline` `#74828a`, `accent` `#f2b655` with `onAccent` `#1a1408`, `focus` `#8fb6ee`; every colour drawn on the map keeps its value. `index.html`: one link `<a id="home-link" href="../" data-text="homeLink">` before the `h1`, so no CSS `order` is needed. `src/voice.ts`: `titles.site` ("Cartomancer") and `pageText.homeLink`. `src/styles.css`: `#home-link` in the serif stack with the mark of the site before it; `#page-header h1` and every `h2` as labels in small spaced capitals (0.75 rem, 700); a dialog has a 3 px line in the page colour and a 4 px bar in the accent along its top, and the blurred shadow is gone; a pressed file action has the dark text of the accent. `public/favicon.svg`: the card with a route. No tool, model file or canvas drawing changes. Verified: `npm test` 769 passed (763 before, 6 new), `tsc --noEmit` clean, 52 browser checks passed without a change to any of them, `npm run test:timing` OK (every test under 1000 ms in all four runs); every pair of `textPairs` at 4.5 to 1 and of `linePairs` at 3 to 1 by `tests/palette.test.ts`. Looked at in Chromium at 1440 by 900. Not verified: the page at 375 px by eye after this change (the browser checks of that size pass); a screen reader; a real touch screen; the link was not followed, because the maker is served alone in the checks. Existing tests changed: none. Open, for the owner: criterion 21.1 and the palette line of the design describe a light page with teal tool colours; the page has been a dark editor since before this round and now has an amber accent. 21.1 is not edited here. If the owner does not want the amber, this commit can be reverted alone. Commits: this commit. Tests: `tests/page.test.ts` ("the look the four pages share", 6 new).
    - _Requirements: 18.3, 20.1, 20.3, 21.2, 21.3, 21.4, 21.5_
  - [x] 12.2 The restyle of 12.1 is taken back: the owner did not approve the rule it leaned on. What happened: 12.1 gave the maker's page the ink and amber of the first look of the redesign round and a link back to the landing page, and left criterion 21.1 as an open question for the owner. The owner then rejected that first look for all pages. For the new look the owner was asked to reword 21.1, first said "Yes, approve 21.1" and then withdrew it with "DONT APPROVE THIS AS WELL" (owner decision 1 of `requirements.md`). So the maker's page gets no new colours and no new fonts in this round. What changed: `git revert` of the commit of 12.1 for every file of `kit/maker/`: `src/palette.ts` (the neutral greys and the blue accent are back), `src/styles.css` (panel titles, name row, dialog shadow as before), `index.html` and `src/voice.ts` (the link back to the landing page and its word are gone again), `public/favicon.svg`, `tests/page.test.ts` (the 6 tests of the look are gone with the look). The folder `kit/maker/` is now the same, file for file, as before 12.1. This file keeps the entry of 12.1 as it was written: it records work that was done and is now reverted. The section "Redesign round" of `design.md` describes the reverted look and is marked so. Not done here, and for the owner to decide: the link back to the landing page was part of the reverted commit and is not added again. Verified: `git diff` of `kit/maker/` against the commit before 12.1 is empty; `npm test` 763 passed (769 with the 6 removed tests before), `tsc --noEmit` clean, 52 browser checks passed. Not verified: nothing was looked at by eye; the page is the one of branch `ui-polish`. Commits: this commit.
    - _Requirements: 21.1_

## Notes

- Property tests are written inside the task of the code they test and share its commit, each annotated with its property number. Property 2 is an example check on the two shipped maps. Property 17 belongs to the City Run rider (task 4.1). Property 15 (the building tool) is out of scope here.
- Out of scope here: built later by the user on another branch: the generator move (KS1), the building tool, the background picture. They are not in this plan.
- Tasks 3.2, 8.4 and 9.4 are empty slots by design. They produce a commit only when a finding exists; otherwise they write one line in a notes file. A fault that needs a change outside `kit/maker/` stops the work and is reported.
- The stops (8.5, 10.10 and 11.5) give a report and wait for "go". No later task starts before the answer.
- Cut order, if effort runs short (design, "What would be cut first"): the Flat or Tilted switch (part of 8.2), one-way editing (part of 1.3 and 2.5), "Join crossings" (part of 1.2 and 2.5), the per-Tool help text (part of 10.4).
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
    { "id": 25, "tasks": ["6.2"] },
    { "id": 26, "tasks": ["6.3"] },
    { "id": 27, "tasks": ["7.1"] },
    { "id": 28, "tasks": ["8.1"] },
    { "id": 29, "tasks": ["8.2"] },
    { "id": 30, "tasks": ["8.3"] },
    { "id": 31, "tasks": ["8.4"] },
    { "id": 32, "tasks": ["8.5"] },
    { "id": 33, "tasks": ["9.1"] },
    { "id": 34, "tasks": ["9.2"] },
    { "id": 35, "tasks": ["9.3"] },
    { "id": 36, "tasks": ["9.4"] },
    { "id": 37, "tasks": ["10.1"] },
    { "id": 38, "tasks": ["10.2"] },
    { "id": 39, "tasks": ["10.3"] },
    { "id": 40, "tasks": ["10.4"] },
    { "id": 41, "tasks": ["10.5"] },
    { "id": 42, "tasks": ["10.6"] },
    { "id": 43, "tasks": ["10.7"] },
    { "id": 44, "tasks": ["10.8"] },
    { "id": 45, "tasks": ["10.9"] },
    { "id": 46, "tasks": ["10.10"] },
    { "id": 47, "tasks": ["11.1"] },
    { "id": 48, "tasks": ["11.2"] },
    { "id": 49, "tasks": ["11.3"] },
    { "id": 50, "tasks": ["11.4"] },
    { "id": 51, "tasks": ["11.5"] }
  ]
}
```

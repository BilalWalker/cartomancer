# Implementation Plan: Room Finder

## Overview

Block E builds Room Finder in `apps/room-finder/` from the kit's spec template. The plan has 8 task groups and 35 planned commits, with 1 more reserved for a Kit_Defect fix (36 at most, under the limit of 40). Two kit commits are reserved in all: KE1 (task 1.5, the planned engine export of the turn helpers, already counted in the 35) and one Kit_Defect fix. The order is:

1. Scaffold, palette, clock test, the Kit_Defect decision and the planned engine export KE1.
2. The City Run voice fix, as its own group and commit.
3. Map and floor plan, with the first engine-support confirmation tests and the hook check.
4. Voice layer, game core, page shell and Full_Map mount, build and hosting, then the early real-browser look. This is the first build that draws the floor plan, and the look comes right after it and before any polish.
5. Choosers, Step_Builder, Position_Step, Route_Link and their wiring into `Game`.
6. Guidance and Step_List display, goal and result, error handling, keyboard and small-screen work, Test_Probe. This is the polish group.
7. Playwright checks and speed measurement.
8. Template_Notes, README and the checkpoint report.

The design refers to tasks by the ids of this file (early look 4.8, hook check 3.6, voice fix 2.1, Kit_Defect decision 1.4, engine export KE1 1.5, engine confirmations 3.5, 4.6 and 7.3).

## Working rules

- Each commit holds code and its tests together. Sub-tasks that say "same commit as" share one commit, made when the last of them passes. Sub-tasks of different parent groups never share a commit.
- Before each commit run the Default_Suite with `npm test` in `apps/room-finder/`. Before a commit that touches `kit/`, also run `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit`. Run each as its own command.
- Only three things may change files outside `apps/room-finder/`: the City Run voice fix (group 2, `apps/city-run/` only), the planned engine export KE1 (task 1.5, `kit/` only), and one Kit_Defect fix (task 1.4, `kit/`). No other task touches `kit/`. Kit template files are not changed in this block.
- Every property test runs alone in under 1 second with `numRuns` of at least 100, uses small generated maps and short step sequences, and has its alone-time written in the commit body and in the checkpoint report. No test is skipped, no time limit raised, no threshold loosened.
- Logic reads no system clock. Only `src/frame-loop.ts` and `src/main.ts` may.
- Commit subject `Area: what changed`, at most 72 characters. Body wrapped at 72 characters, saying why and how it was verified. Branch `wip/build` only. Stage by path. No attribution lines. Never push.
- Status marks in this file and in `tasks.meta.json` are committed only at the checkpoint (task 8.3). A spec amendment is one commit for all three documents.
- Shell: one command per call, no chains, no pipes. Files are created and edited with file tools.
- No task in this plan is optional. Tests belong to the commit of the code they test.

## Tasks

- [ ] 1. Scaffold, palette, clock test, Kit_Defect decision and engine export KE1
  - [ ] 1.1 Create `apps/room-finder/` with `package.json` (scripts `dev`, `build`, `test`, `test:e2e`, `typecheck`, `make-map`), `tsconfig.json` (strict, alias `@kit`), `vite.config.ts` (relative base, alias), `vitest.config.ts`, `index.html` (title only), `docs/kit-defects.md` (empty log with the heading "No Kit_Defect found so far") and a smoke test that imports `Engine` through `@kit/index.js` and loads a tiny map. Commit: `Room Finder: add project scaffold with engine alias`.
    - _Requirements: 11.10, 6.9_
  - [ ] 1.2 Add `src/palette.ts` (map colours by kit style key, line styles including `road.corridor`, `routeLine`, `blockedRoad` with a dash, page colours, `textPairs` and `linePairs`) and `tests/palette.test.ts`: every colour is a valid hex, every map key is a kit style key, every text pair is at least 4.5 to 1 using the engine's `contrastRatio`, every line pair is at least 3 to 1, route line width is more than 1.5 times the corridor width, and blocked road has a non-empty dash. Also create the Compare_Test `tests/compare-with-city-run.test.ts` with the palette half: page background, route line, text and `road.corridor` values differ from City Run's palette. The file starts with a comment saying that a City Run change to its voice or palette can break it, and that the fix is to update the Room Finder side to stay different and never to loosen the test. Task 4.1 adds the voice half to the same file. Commit: `Room Finder: add palette file with contrast tests`.
    - _Requirements: 9.1, 9.5, 10.1, 10.2, 10.3_
  - [ ] 1.3 Add `tests/clock-isolation.test.ts`: reads every file under `src/` and fails when a file other than `frame-loop.ts` and `main.ts` uses `Date.now`, `new Date`, `performance.now` or `setTimeout`. Add a second test that no file under `src/` names an existing game or product (a short word list kept in the test, nothing in the UI). Commit: `Room Finder: add clock isolation test`.
    - _Requirements: 13.14, 4.9, 7.10, 9.6_
  - [ ] 1.4 Kit_Defect decision (conditional). Review `docs/kit-defects.md` and anything found so far. If no Kit_Defect is reported, write "not needed" with the date of the check in `docs/kit-defects.md` and make no kit change. If one is reported, decide it before the tasks that depend on it: fix it in its own commit with its own test, an entry in the matching kit doc and the steering facts test where API text changes, run `npm --prefix kit/engine run test` and `npm run test:kit` first, and list it as KD1, KD2 in the report. A missing feature is not a defect: record it in the Template_Notes and change no kit file. This task is run again at the start of any later task that finds a defect. Commit: `Room Finder: record kit defect decision` when the log changes, plus one `Engine: ...` commit for a defect (1 reserved; a second defect is reported to the user before any further kit change).
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
  - [ ] 1.5 Export classifyTurn and headingOfSegment from the engine (kit change KE1, planned, not a defect). In `kit/engine/src/index.ts` add `export { headingOfSegment, classifyTurn } from "./geometry.js"` (signatures as in `geometry.ts`: `headingOfSegment(a: Point, b: Point): number`, `classifyTurn(delta: number): Turn`; no behaviour change, `signedAngleDifference` is not exported). Add one line for each in `kit/engine/docs/api.md` and in `kit/.kiro/steering/engine-api.md`, and update the steering facts test where it checks the API text. Add `kit/engine/tests/turn-helpers-export.test.ts`: both names are exported from the index, `headingOfSegment` gives 0, 90, 180 and -90 for the four axis directions, and `classifyTurn` gives the same result as today at 0, 30, 31, 150, 151, 180 and the negatives. Run `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit` as separate commands first. Uses one of the two reserved kit commits and comes before the Step_Builder task (5.3). Commit: `Engine: export turn helpers`.
    - _Requirements: 7.1, 15.1, 15.2, 15.3_

- [ ] 2. City Run voice fix
  - [ ] 2.1 In `apps/city-run/` add `src/no-way-cause.ts` with `classifyNoWayCause(reason, blockedRoads, blockedAreas, roads)` returning `"lake"` only when the reason is `blocked-roads-cut-the-way` and every road left out is crossed by an area of kind `water` only. Change `noWay` in `src/voice.ts` to take the cause and the engine message: the lake line only for `"lake"`, otherwise a neutral line that keeps the engine message and does not name the lake. Add the neutral line to `VOICE_PHRASES`. Add the reason to `FrameSummary` in `src/game.ts` and pass the cause from `src/ui/hud.ts`. Change no file under `kit/`. Tests: one per `NoWayReason` value, and left-out roads by a lake, by a mountain, by both, and by a wall; the lake sentence must not appear except in the lake-only case. Change only tests that asserted the old text and name each in the commit body. Run `npm test` in `apps/city-run/`. Commit: `City Run: say lake only when the lake blocks the way`.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_

- [ ] 3. Map and floor plan
  - [ ] 3.1 Add `src/map/clinic-layout.ts` (one floor of about 800 by 600 world units; corridors of kind `corridor` only, width 6; at least one loop; at least 16 Rooms in at least 4 categories; an `entrance` Room; one `wall` area crossing one corridor of the loop; a `backgroundPicture` reference) and `src/map/map-builder.ts` with `buildMap(layout, palette)` writing `style.colors` and `style.lineStyles` from the palette with kit keys only. Tests: counts, unique ids, every corridor joins existing nodes, every Room within a small distance of a corridor by `snapToRoad`, `loadMap` accepts the result. Same commit as 3.2. Commit: `Room Finder: add clinic layout and map builder`.
    - _Requirements: 1.3, 1.4, 1.5, 1.8_
  - [ ] 3.2 Write property test for the map round trip.
    - **Property 1: Map round trip**
    - **Validates: Requirements 1.10**
  - [ ] 3.3 Add `scripts/draw-floor-plan.ts` that builds the SVG text from the Layout_Data (room outlines, door gaps, room names anchored at room centres, colours from the palette) as a pure function `drawFloorPlan(layout, palette): string`, with tests that it is deterministic, contains every Room name once, contains no script or external reference, and that its size matches the map bounds. Commit: `Room Finder: add floor plan drawer`.
    - _Requirements: 1.6, 9.3, 9.7_
  - [ ] 3.4 Add `scripts/make-map.ts` (run by `npm run make-map`) that writes `maps/clinic.map.json` and `assets/clinic-floor-plan.svg`, and `tests/make-map.test.ts` that fails when either file differs from the builder or drawer output. Run the script and commit the generated files with it. Commit: `Room Finder: write clinic map and floor plan from layout`.
    - _Requirements: 1.1, 1.5, 1.9, 1.11_
  - [ ] 3.5 Engine-support confirmation tests, first part (design table points 1 to 3), in `tests/engine-support.test.ts` against the real `clinic.map.json`: the written style carries `road.corridor`; `setDestination` from `entrance` returns a route to every Room (the Property 2 example check); a Room made unreachable in a test copy gives a `NoWayResult` with a reason and a plain message; `getBlockedRoads()` lists the corridor crossed by the wall and the route goes around it. Mark each point "confirmed" or "not confirmed" in `docs/engine-support.md`, and send anything not confirmed to task 1.4. Commit: `Room Finder: confirm engine support for corridors and walls`.
    - **Property 2: Every Room reachable from the entrance (example check on the shipped map)**
    - _Requirements: 1.4, 1.7, 3.8_
  - [ ] 3.6 Hook check. With the map file now saved, check whether `check-map-file` and `kit-tests-after-task` fired, and run each by hand with the fallback command from `kit/README.md` when they did not. Record the result for each hook, the date and the command in `apps/room-finder/docs/hook-log.md`, and state that the Kit_Hooks fire when `kit/` is the workspace folder and are run by hand otherwise. Commit: `Room Finder: record kit hook check`.
    - _Requirements: 13.13_

- [ ] 4. Voice, game core, floor plan view and early look
  - [ ] 4.1 Add `src/voice.ts` with the pure functions and `VOICE_PHRASES` listed in the design (page title, one-floor line, cannot-locate line, Chooser labels and help, no-match, already-there, no-way, reroute, arrival, Step sentences, link lines, unknown place, picture missing, map load error, view error, view notice, help text) in a calm front-desk voice. Tests: no function takes a `Guidance` value, every sentence is non-empty, and a source scan that no other file under `src/` hard-codes a phrase. Extend `tests/compare-with-city-run.test.ts` (created in task 1.2 with the palette half) with the voice half: no phrase of Room Finder's `VOICE_PHRASES` equals one of City Run's `VOICE_PHRASES` (including the neutral no-way line from task 2.1); keep its top comment as it is. Same commit as 4.2. Commit: `Room Finder: add voice layer with scans`.
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.6, 12.7, 5.5_
  - [ ] 4.2 Write property test for voice lines.
    - **Property 11: Voice_Layer lines carry the name and stay short**
    - **Validates: Requirements 12.4**
  - [ ] 4.3 Add `src/game.ts` core: `Game` builds the `Engine` with `distanceUnitLabel: "m"`, loads the bundled map text, returns the first error through `voice.mapLoadError` and builds nothing else when the load fails, and exposes the Rooms. Tests with the real map and with broken map texts (bad JSON, wrong version): plain message, no half-loaded state. Commit: `Room Finder: add game core with map load errors`.
    - _Requirements: 1.1, 1.2, 5.3_
  - [ ] 4.4 Add the page shell: `index.html` landmarks (header, Choosers, Step_List, map), `lang`, title, `src/theme.ts` (palette to CSS custom properties), `src/styles.css`, `src/frame-loop.ts`, `src/main.ts`, and the one-floor and cannot-locate lines from the voice layer. Tests: `index.html` landmarks and lang, theme sets every custom property, the page text comes from the voice layer. Commit: `Room Finder: add page shell, theme and frame loop`.
    - _Requirements: 2.1, 2.2, 2.3, 9.2, 9.3, 9.4, 11.4_
  - [ ] 4.5 Mount the Full_Map once with `mountFullMap` (`playerMarker: "arrow"`, `onNotice`, `liveRegion`, `images`, `onSelect` stub), decode the floor plan picture before the first frame, call `fit()` after load, and call `resize()` from a `ResizeObserver` on the canvas container. A decode failure shows `voice.pictureMissing()` and keeps the corridors working; a `ViewError` shows `voice.viewError`. Same commit as 4.6. Commit: `Room Finder: mount floor plan view with picture and resize`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10_
  - [ ] 4.6 Engine-support confirmation tests, second part (design table points 4 to 7), in `tests/engine-support.test.ts`: the mount options passed to a fake `mountFullMap`; a missing picture gives a notice and the route still works; `getGuidance`, `getGuidanceSentence`, `distanceUnitLabel`, `arrivalRadius` and `getRerouteCount()` behave as the design table says on the clinic map. Update `docs/engine-support.md` with each point marked; the zero-size canvas point (7) stays "pending browser check" until task 7.3. Send anything not confirmed to task 1.4.
    - _Requirements: 5.3, 6.3, 6.7, 6.9_
  - [ ] 4.7 Build and hosting. Check `vite build` writes static files with relative paths and no server needed; add `tests/build.test.ts` that builds into a temporary folder and asserts relative asset paths, the floor plan picture in the output and no absolute URL; add `playwright.config.ts` (Chromium, `vite preview`) and `e2e/helpers.ts`. Document `npm run build` and `npm run test:e2e` in a short `README.md` stub. Commit: `Room Finder: add static build check and Playwright config`.
    - _Requirements: 11.9, 11.10, 13.5_
  - [ ] 4.8 Early real-browser look. On the first build that draws the floor plan, open the built page in a real Chromium window at 1280 by 800 and at 375 by 667, save screenshots to `apps/room-finder/docs/early-look/`, and record what the look found in `apps/room-finder/docs/early-look.md`: readability of room names against the picture, label overlaps, the floor plan fitted on open, the canvas shown after being hidden, touch target sizes, and anything that looks wrong. Fix nothing here beyond what blocks the look; list each finding with the task that will handle it. This task comes before any polish task. Commit: `Room Finder: record early browser look with screenshots`.
    - _Requirements: 13.12, 15.7_

- [ ] 5. Choosing, moving, steps and link
  - [ ] 5.1 Add `src/chooser/chooser.ts` (`filterRooms`) and `src/chooser/chooser-view.ts` (labelled search input, list of real buttons, match count to the Live_Region, keeps the last valid choice on no match). Unit tests: empty and whitespace queries, no match, order stable. Same commit as 5.2. Commit: `Room Finder: add chooser filter and view`.
    - _Requirements: 3.1, 3.2, 3.3, 11.2_
  - [ ] 5.2 Write property test for the chooser filter.
    - **Property 3: Chooser filter is a case-insensitive substring match**
    - **Validates: Requirements 3.2**
  - [ ] 5.3 Add `src/steps/step-builder.ts` (`buildSteps(route, destinationName)` from `Route.parts` only, straight parts joined, one Step per turn, arrival Step last, all text from the voice layer). It imports `headingOfSegment` and `classifyTurn` from `@kit/index.js` (exported by KE1, task 1.5) and keeps no copy; the signed heading change between two parts is normalised to (-180, 180] inside the file. Unit tests: straight corridor, one turn, a turn-back, no route gives no Steps. Same commit as 5.4 to 5.6. Commit: `Room Finder: add step builder with properties`.
    - _Requirements: 7.1, 7.2, 7.3, 7.6, 7.10_
  - [ ] 5.4 Write property test for step distances.
    - **Property 6: Step_List distance sums to the route length**
    - **Validates: Requirements 7.7**
  - [ ] 5.5 Write property test for step count.
    - **Property 7: Step_List length is bounded by turns plus one**
    - **Validates: Requirements 7.8**
  - [ ] 5.6 Write property test for mirroring.
    - **Property 8: Mirroring a map swaps left Steps for right Steps**
    - **Validates: Requirements 7.9**
  - [ ] 5.7 Add `src/geometry-helpers.ts` (point in polygon) and `src/position/position-step.ts` (`stepPosition`, `STEP_LENGTH_WORLD_UNITS = 4`): moves along the corridor graph, picks the corridor closest to the heading at a junction, turns in place when no branch exists, refuses a step into a blocked area. Unit tests at a junction, at a dead end and at the wall. Same commit as 5.8. Commit: `Room Finder: add position step with invariant test`.
    - _Requirements: 4.1, 4.2, 4.9_
  - [ ] 5.8 Write property test for the position step.
    - **Property 4: Position_Step stays on a usable corridor and outside every blocked area**
    - **Validates: Requirements 4.2, 4.7**
  - [ ] 5.9 Add `src/link/route-link.ts` (`buildRouteLink`, `parseRouteLink`) with fragment `#from=..&to=..` and plain error values. Unit tests: malformed fragments, empty values, escaped characters. Same commit as 5.10 and 5.11. Commit: `Room Finder: add route link with properties`.
    - _Requirements: 8.1, 8.2_
  - [ ] 5.10 Write property test for the link round trip.
    - **Property 9: Route_Link round trip**
    - **Validates: Requirements 8.7**
  - [ ] 5.11 Write property test for link parsing.
    - **Property 10: Route_Link parsing never throws**
    - **Validates: Requirements 8.8**
  - [ ] 5.12 Wire choosing into `Game` and the page: `chooseStart` (sets and feeds the position), `chooseDestination` (calls `setDestination`, builds Steps), `applySelection` from the Full_Map `onSelect` for the last used Chooser (default Destination), snapped-point announcement, same-Room line, `NoWayResult` through `voice.noWay` with no route and no Steps. Tests with the real map and a fake mount: each path, and that a failed route clears older Steps. Commit: `Room Finder: wire choosers and map selection into game`.
    - _Requirements: 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 7.5, 7.6_
  - [ ] 5.13 Wire moving and the link into `Game` and the page: `step(direction, nowMs)` with the four buttons and arrow keys on one path, "move me here" tap placement, `src/run-link/reroute-detector.ts` over `getRerouteCount()`, `applyRouteLink` with unknown place handling, `history.replaceState` in `main.ts`, clipboard copy with the by-hand fallback. Same commit as 5.14. Commit: `Room Finder: wire moving, rerouting and route link`.
    - _Requirements: 4.1, 4.3, 4.4, 4.5, 4.6, 8.3, 8.4, 8.5, 8.6_
  - [ ] 5.14 Write property test for distance left along the route.
    - **Property 5: Distance left never rises while on the route**
    - **Validates: Requirements 4.8**

- [ ] 6. Guidance, goal and result, error handling, keyboard and small screen
  - [ ] 6.1 Guidance and Step_List display: guidance sentence and distance left in one text block, passed unchanged from the engine; ordered list of real text Steps; politely announced changes in the Live_Region; Steps replaced on reroute or a new Destination with an announcement. Tests with a fake DOM page: text, order, replacement, announcement. Commit: `Room Finder: show guidance and step list`.
    - _Requirements: 5.1, 5.2, 7.4, 7.5_
  - [ ] 6.2 Goal and result. The goal is a route and Steps, and the result is arrival or a plain reason why not. On `arrived`, show `voice.arrived(name)` and mark the last Step done; show no timer, score, speed, car marker or result panel. Tests: arrival line with the Room name, last Step marked, and a source and DOM check that no timer, score or speed element exists. Commit: `Room Finder: add arrival result and no-game check`.
    - _Requirements: 3.10, 5.4, 9.4_
  - [ ] 6.3 Error handling. Gather every failure path behind one test file `tests/errors.test.ts`: map load error, `NoWayResult`, `ViewError`, missing picture, unknown place in a link, clipboard failure, an `EngineError` from `feedPosition` (shown once per message, no crash). Each case asserts the plain voice-layer message, that nothing wrong is drawn, and that the Choosers and Step_List keep working. Fix any gap found in the same commit. Commit: `Room Finder: cover error handling paths with tests`.
    - _Requirements: 1.2, 3.8, 6.3, 6.5, 8.4, 8.6_
  - [ ] 6.4 Keyboard, screen reader and small screen: visible focus rings, tab order equal to reading order, canvas accessible name and text alternative pointing to the Step_List, help text with keys and taps, 48 by 48 pixel targets under a coarse pointer, layout without sideways scroll at 375 pixels, clear-route button. Tests: DOM and CSS checks on the built page text and styles. Fix the findings of the early look that belong here. Commit: `Room Finder: add keyboard, focus and small screen layout`.
    - _Requirements: 9.7, 10.3, 11.1, 11.2, 11.3, 11.5, 11.6, 11.7, 11.8_
  - [ ] 6.5 Add `src/test-probe.ts` exposing `window.__roomFinder` only when the query has `?test`: a read-only snapshot (position, destination, route length, Steps as text, reroute count, camera), `setPosition(x, y)` and `getPlaces()`. Tests: not set without `?test`, snapshot is read-only, only the listed members exist. Commit: `Room Finder: add test probe behind query flag`.
    - _Requirements: 13.11_

- [ ] 7. Browser checks and speed
  - [ ] 7.1 E2E specs for load and Choosers: first load and first route at 1280 by 800 with the real keyboard; typing in a Chooser, picking a Room with the keyboard alone, and checking the Step_List and route through the probe. Commit: `Room Finder: add browser checks for load and chooser`.
    - _Requirements: 13.5, 13.6_
  - [ ] 7.2 E2E specs for moving: real arrow keys change the position through the probe and a reroute line appears after leaving the route; at 375 by 667 a real touch on a Room on the Full_Map gives the route and Steps; opening a Route_Link gives the route and Steps. Commit: `Room Finder: add browser checks for moving, touch and link`.
    - _Requirements: 13.5, 13.7, 13.8, 13.9_
  - [ ] 7.3 E2E specs for page health: no network request after load, no sideways scroll at 375, the Full_Map not blank when its area is first shown after being hidden (confirms design table point 7, updated in `docs/engine-support.md`), and computed-style text contrast of at least 4.5 to 1 at both sizes. Commit: `Room Finder: add browser checks for layout, contrast and network`.
    - _Requirements: 6.7, 10.4, 11.6, 11.9, 13.10_
  - [ ] 7.4 Speed. Add `scripts/route-time.ts` (route time on `clinic.map.json`) and an E2E spec that measures median and 95th percentile frame time of the page; both write JSON under `test-results/` and set no threshold. Commit: `Room Finder: measure route time and frame time`.
    - _Requirements: 13.16_

- [ ] 8. Template notes, README and checkpoint
  - [ ] 8.1 Template_Notes. Update the "Template feedback" section of `design.md` with what actually happened for each of the seven City Run lessons (six-task count, no slot for a kit change, no early browser look, hidden or zero-size views, slow property tests, hook scope, test-only probe): whether the template helped, what Room Finder did, whether the template still lacks it. Propose template changes only; change no template file. Commit this as one spec amendment of `requirements.md`, `design.md` and `tasks.md` together if more than one document changes. Commit: `Spec: record template notes for room finder`.
    - _Requirements: 15.8, 15.9, 15.11_
  - [ ] 8.2 Write `apps/room-finder/README.md`: what it is, how to run, build and test, the one-floor and no-location limits, how the map was made (written by `make-map` from hand-written Layout_Data, traced over a picture the team drew), and where the logs and screenshots are. No existing game or product named. Test: README mentions each script in `package.json`. Commit: `Room Finder: add README`.
    - _Requirements: 1.11, 2.1, 2.2, 9.6_
  - [ ] 8.3 Checkpoint report. Run the Default_Suite, the E2E_Suite, `npm --prefix kit/engine run test` and `npm run test:kit` as separate commands, re-run the hook check and add the result to `docs/hook-log.md`, and time each property test alone. Write `apps/room-finder/docs/checkpoint-report.md` with: the real `git status` output, the commit list, test results with times (suite totals and each property test alone), measured speeds (route time and frame time median and 95th percentile), Kit_Defects KD1, KD2 or "none", decisions for the user, and what is not done or not verified, said plainly. No credit figures. Mark finished tasks in this file and in `tasks.meta.json`, and commit the marks with the report. Commit: `Room Finder: add checkpoint report and task status`.
    - _Requirements: 13.2, 13.3, 13.13, 13.15, 15.5, 15.10, 15.12_

## Notes

- Property tests are written as separate sub-tasks, each annotated with its property number, and share the commit of the code they test.
- Property 2 is an example check against the shipped map, as the design says, not a generated property.
- Tasks 1.4, 3.5 and 4.6 are the explicit places where a Kit_Defect can surface. A defect found anywhere else sends the work back to 1.4 before any task that depends on the fix.
- Task 1.5 is the planned export KE1, a kit change that is not a defect. The two reserved kit commits are KE1 and one Kit_Defect fix.
- Commit plan, counted per commit: group 1 has 5 (1.1, 1.2, 1.3, the 1.4 log entry, 1.5 KE1), group 2 has 1, group 3 has 5, group 4 has 6, group 5 has 6, group 6 has 5, group 7 has 4, group 8 has 3. That is 35, plus 1 reserved for a Kit_Defect fix, 36 at most, under the limit of 40. The earlier count of 33 left out the 1.4 log commit and KE1 did not exist.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["1.4"] },
    { "id": 4, "tasks": ["1.5"] },
    { "id": 5, "tasks": ["2.1"] },
    { "id": 6, "tasks": ["3.1"] },
    { "id": 7, "tasks": ["3.2"] },
    { "id": 8, "tasks": ["3.3"] },
    { "id": 9, "tasks": ["3.4"] },
    { "id": 10, "tasks": ["3.5"] },
    { "id": 11, "tasks": ["3.6"] },
    { "id": 12, "tasks": ["4.1"] },
    { "id": 13, "tasks": ["4.2"] },
    { "id": 14, "tasks": ["4.3"] },
    { "id": 15, "tasks": ["4.4"] },
    { "id": 16, "tasks": ["4.5"] },
    { "id": 17, "tasks": ["4.6"] },
    { "id": 18, "tasks": ["4.7"] },
    { "id": 19, "tasks": ["4.8"] },
    { "id": 20, "tasks": ["5.1"] },
    { "id": 21, "tasks": ["5.2"] },
    { "id": 22, "tasks": ["5.3"] },
    { "id": 23, "tasks": ["5.4"] },
    { "id": 24, "tasks": ["5.5"] },
    { "id": 25, "tasks": ["5.6"] },
    { "id": 26, "tasks": ["5.7"] },
    { "id": 27, "tasks": ["5.8"] },
    { "id": 28, "tasks": ["5.9"] },
    { "id": 29, "tasks": ["5.10"] },
    { "id": 30, "tasks": ["5.11"] },
    { "id": 31, "tasks": ["5.12"] },
    { "id": 32, "tasks": ["5.13"] },
    { "id": 33, "tasks": ["5.14"] },
    { "id": 34, "tasks": ["6.1"] },
    { "id": 35, "tasks": ["6.2"] },
    { "id": 36, "tasks": ["6.3"] },
    { "id": 37, "tasks": ["6.4"] },
    { "id": 38, "tasks": ["6.5"] },
    { "id": 39, "tasks": ["7.1"] },
    { "id": 40, "tasks": ["7.2"] },
    { "id": 41, "tasks": ["7.3"] },
    { "id": 42, "tasks": ["7.4"] },
    { "id": 43, "tasks": ["8.1"] },
    { "id": 44, "tasks": ["8.2"] },
    { "id": 45, "tasks": ["8.3"] }
  ]
}
```

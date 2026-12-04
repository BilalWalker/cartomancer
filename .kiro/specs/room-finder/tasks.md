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

Group 9, "Review fixes", is a review round added after the checkpoint (Requirements 16 to 24). It has 8 leaf tasks and 8 commits. With the spec amendment commit that adds it, that is 9 commits, under the limit of 12 for the round (the earlier commit `c13c6ce` that marked task 8.3 completed is not counted), so 3 commits are spare. Groups 1 to 8 stay completed and their status marks are not changed.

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
- Group 9 changes files only under `apps/room-finder/` and in this spec. It changes nothing under `kit/` and nothing in `apps/city-run/` (the repository search of task 9.1 only reads them, and removes a list there only if one is found).
- Group 9 text and the files it writes refer to real game and product names only as "real game and product names". No word list of such names is written anywhere.
- In group 9, existing tests change only where behaviour changed on purpose (the list is in the design, "Tests expected to change on purpose"). A test that fails and is not on that list is reported before it is changed. Every existing test that is changed is named with its reason in `docs/review-fix-report.md`.
- Every group 9 commit builds and passes the Default_Suite. An E2E spec that a commit breaks is changed in that commit and run before the commit with `npm run test:e2e`.
- Effort limit for the agent that runs group 9: aim for about 90 credits and stop and report at 120. No credit figure is written in any file of the repository.

## Tasks

- [x] 1. Scaffold, palette, clock test, Kit_Defect decision and engine export KE1
  - [x] 1.1 Create `apps/room-finder/` with `package.json` (scripts `dev`, `build`, `test`, `test:e2e`, `typecheck`, `make-map`), `tsconfig.json` (strict, alias `@kit`), `vite.config.ts` (relative base, alias), `vitest.config.ts`, `index.html` (title only), `docs/kit-defects.md` (empty log with the heading "No Kit_Defect found so far") and a smoke test that imports `Engine` through `@kit/index.js` and loads a tiny map. Commit: `Room Finder: add project scaffold with engine alias`.
    - _Requirements: 11.10, 6.9_
  - [x] 1.2 Add `src/palette.ts` (map colours by kit style key, line styles including `road.corridor`, `routeLine`, `blockedRoad` with a dash, page colours, `textPairs` and `linePairs`) and `tests/palette.test.ts`: every colour is a valid hex, every map key is a kit style key, every text pair is at least 4.5 to 1 using the engine's `contrastRatio`, every line pair is at least 3 to 1, route line width is more than 1.5 times the corridor width, and blocked road has a non-empty dash. Also create the Compare_Test `tests/compare-with-city-run.test.ts` with the palette half: page background, route line, text and `road.corridor` values differ from City Run's palette. The file starts with a comment saying that a City Run change to its voice or palette can break it, and that the fix is to update the Room Finder side to stay different and never to loosen the test. Task 4.1 adds the voice half to the same file. Commit: `Room Finder: add palette file with contrast tests`.
    - _Requirements: 9.1, 9.5, 10.1, 10.2, 10.3_
  - [x] 1.3 Add `tests/clock-isolation.test.ts`: reads every file under `src/` and fails when a file other than `frame-loop.ts` and `main.ts` uses `Date.now`, `new Date`, `performance.now` or `setTimeout`. Add a second test that no file under `src/` names an existing game or product (a short word list kept in the test, nothing in the UI). Commit: `Room Finder: add clock isolation test`.
    - _Requirements: 13.14, 4.9, 7.10, 9.6_
  - [x] 1.4 Kit_Defect decision (conditional). Review `docs/kit-defects.md` and anything found so far. If no Kit_Defect is reported, write "not needed" with the date of the check in `docs/kit-defects.md` and make no kit change. If one is reported, decide it before the tasks that depend on it: fix it in its own commit with its own test, an entry in the matching kit doc and the steering facts test where API text changes, run `npm --prefix kit/engine run test` and `npm run test:kit` first, and list it as KD1, KD2 in the report. A missing feature is not a defect: record it in the Template_Notes and change no kit file. This task is run again at the start of any later task that finds a defect. Commit: `Room Finder: record kit defect decision` when the log changes, plus one `Engine: ...` commit for a defect (1 reserved; a second defect is reported to the user before any further kit change).
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
  - [x] 1.5 Export classifyTurn and headingOfSegment from the engine (kit change KE1, planned, not a defect). In `kit/engine/src/index.ts` add `export { headingOfSegment, classifyTurn } from "./geometry.js"` (signatures as in `geometry.ts`: `headingOfSegment(a: Point, b: Point): number`, `classifyTurn(delta: number): Turn`; no behaviour change, `signedAngleDifference` is not exported). Add one line for each in `kit/engine/docs/api.md` and in `kit/.kiro/steering/engine-api.md`, and update the steering facts test where it checks the API text. Add `kit/engine/tests/turn-helpers-export.test.ts`: both names are exported from the index, `headingOfSegment` gives 0, 90, 180 and -90 for the four axis directions, and `classifyTurn` gives the same result as today at 0, 30, 31, 150, 151, 180 and the negatives. Run `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit` as separate commands first. Uses one of the two reserved kit commits and comes before the Step_Builder task (5.3). Commit: `Engine: export turn helpers`.
    - _Requirements: 7.1, 15.1, 15.2, 15.3_

- [x] 2. City Run voice fix
  - [x] 2.1 In `apps/city-run/` add `src/no-way-cause.ts` with `classifyNoWayCause(reason, blockedRoads, blockedAreas, roads)` returning `"lake"` only when the reason is `blocked-roads-cut-the-way` and every road left out is crossed by an area of kind `water` only. Change `noWay` in `src/voice.ts` to take the cause and the engine message: the lake line only for `"lake"`, otherwise a neutral line that keeps the engine message and does not name the lake. Add the neutral line to `VOICE_PHRASES`. Add the reason to `FrameSummary` in `src/game.ts` and pass the cause from `src/ui/hud.ts`. Change no file under `kit/`. Tests: one per `NoWayReason` value, and left-out roads by a lake, by a mountain, by both, and by a wall; the lake sentence must not appear except in the lake-only case. Change only tests that asserted the old text and name each in the commit body. Run `npm test` in `apps/city-run/`. Commit: `City Run: say lake only when the lake blocks the way`.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_

- [x] 3. Map and floor plan
  - [x] 3.1 Add `src/map/clinic-layout.ts` (one floor of about 800 by 600 world units; corridors of kind `corridor` only, width 6; at least one loop; at least 16 Rooms in at least 4 categories; an `entrance` Room; one `wall` area crossing one corridor of the loop; a `backgroundPicture` reference) and `src/map/map-builder.ts` with `buildMap(layout, palette)` writing `style.colors` and `style.lineStyles` from the palette with kit keys only. Tests: counts, unique ids, every corridor joins existing nodes, every Room within a small distance of a corridor by `snapToRoad`, `loadMap` accepts the result. Same commit as 3.2. Commit: `Room Finder: add clinic layout and map builder`.
    - _Requirements: 1.3, 1.4, 1.5, 1.8_
  - [x] 3.2 Write property test for the map round trip.
    - **Property 1: Map round trip**
    - **Validates: Requirements 1.10**
  - [x] 3.3 Add `scripts/draw-floor-plan.ts` that builds the SVG text from the Layout_Data (room outlines, door gaps, room names anchored at room centres, colours from the palette) as a pure function `drawFloorPlan(layout, palette): string`, with tests that it is deterministic, contains every Room name once, contains no script or external reference, and that its size matches the map bounds. Commit: `Room Finder: add floor plan drawer`.
    - _Requirements: 1.6, 9.3, 9.7_
  - [x] 3.4 Add `scripts/make-map.ts` (run by `npm run make-map`) that writes `maps/clinic.map.json` and `assets/clinic-floor-plan.svg`, and `tests/make-map.test.ts` that fails when either file differs from the builder or drawer output. Run the script and commit the generated files with it. Commit: `Room Finder: write clinic map and floor plan from layout`.
    - _Requirements: 1.1, 1.5, 1.9, 1.11_
  - [x] 3.5 Engine-support confirmation tests, first part (design table points 1 to 3), in `tests/engine-support.test.ts` against the real `clinic.map.json`: the written style carries `road.corridor`; `setDestination` from `entrance` returns a route to every Room (the Property 2 example check); a Room made unreachable in a test copy gives a `NoWayResult` with a reason and a plain message; `getBlockedRoads()` lists the corridor crossed by the wall and the route goes around it. Mark each point "confirmed" or "not confirmed" in `docs/engine-support.md`, and send anything not confirmed to task 1.4. Commit: `Room Finder: confirm engine support for corridors and walls`.
    - **Property 2: Every Room reachable from the entrance (example check on the shipped map)**
    - _Requirements: 1.4, 1.7, 3.8_
  - [x] 3.6 Hook check. With the map file now saved, check whether `check-map-file` and `kit-tests-after-task` fired, and run each by hand with the fallback command from `kit/README.md` when they did not. Record the result for each hook, the date and the command in `apps/room-finder/docs/hook-log.md`, and state that the Kit_Hooks fire when `kit/` is the workspace folder and are run by hand otherwise. Commit: `Room Finder: record kit hook check`.
    - _Requirements: 13.13_

- [x] 4. Voice, game core, floor plan view and early look
  - [x] 4.1 Add `src/voice.ts` with the pure functions and `VOICE_PHRASES` listed in the design (page title, one-floor line, cannot-locate line, Chooser labels and help, no-match, already-there, no-way, reroute, arrival, Step sentences, link lines, unknown place, picture missing, map load error, view error, view notice, help text) in a calm front-desk voice. Tests: no function takes a `Guidance` value, every sentence is non-empty, and a source scan that no other file under `src/` hard-codes a phrase. Extend `tests/compare-with-city-run.test.ts` (created in task 1.2 with the palette half) with the voice half: no phrase of Room Finder's `VOICE_PHRASES` equals one of City Run's `VOICE_PHRASES` (including the neutral no-way line from task 2.1); keep its top comment as it is. Same commit as 4.2. Commit: `Room Finder: add voice layer with scans`.
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.6, 12.7, 5.5_
  - [x] 4.2 Write property test for voice lines.
    - **Property 11: Voice_Layer lines carry the name and stay short**
    - **Validates: Requirements 12.4**
  - [x] 4.3 Add `src/game.ts` core: `Game` builds the `Engine` with `distanceUnitLabel: "m"`, loads the bundled map text, returns the first error through `voice.mapLoadError` and builds nothing else when the load fails, and exposes the Rooms. Tests with the real map and with broken map texts (bad JSON, wrong version): plain message, no half-loaded state. Commit: `Room Finder: add game core with map load errors`.
    - _Requirements: 1.1, 1.2, 5.3_
  - [x] 4.4 Add the page shell: `index.html` landmarks (header, Choosers, Step_List, map), `lang`, title, `src/theme.ts` (palette to CSS custom properties), `src/styles.css`, `src/frame-loop.ts`, `src/main.ts`, and the one-floor and cannot-locate lines from the voice layer. Tests: `index.html` landmarks and lang, theme sets every custom property, the page text comes from the voice layer. Commit: `Room Finder: add page shell, theme and frame loop`.
    - _Requirements: 2.1, 2.2, 2.3, 9.2, 9.3, 9.4, 11.4_
  - [x] 4.5 Mount the Full_Map once with `mountFullMap` (`playerMarker: "arrow"`, `onNotice`, `liveRegion`, `images`, `onSelect` stub), decode the floor plan picture before the first frame, call `fit()` after load, and call `resize()` from a `ResizeObserver` on the canvas container. A decode failure shows `voice.pictureMissing()` and keeps the corridors working; a `ViewError` shows `voice.viewError`. Same commit as 4.6. Commit: `Room Finder: mount floor plan view with picture and resize`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10_
  - [x] 4.6 Engine-support confirmation tests, second part (design table points 4 to 7), in `tests/engine-support.test.ts`: the mount options passed to a fake `mountFullMap`; a missing picture gives a notice and the route still works; `getGuidance`, `getGuidanceSentence`, `distanceUnitLabel`, `arrivalRadius` and `getRerouteCount()` behave as the design table says on the clinic map. Update `docs/engine-support.md` with each point marked; the zero-size canvas point (7) stays "pending browser check" until task 7.3. Send anything not confirmed to task 1.4.
    - _Requirements: 5.3, 6.3, 6.7, 6.9_
  - [x] 4.7 Build and hosting. Check `vite build` writes static files with relative paths and no server needed; add `tests/build.test.ts` that builds into a temporary folder and asserts relative asset paths, the floor plan picture in the output and no absolute URL; add `playwright.config.ts` (Chromium, `vite preview`) and `e2e/helpers.ts`. Document `npm run build` and `npm run test:e2e` in a short `README.md` stub. Commit: `Room Finder: add static build check and Playwright config`.
    - _Requirements: 11.9, 11.10, 13.5_
  - [x] 4.8 Early real-browser look. On the first build that draws the floor plan, open the built page in a real Chromium window at 1280 by 800 and at 375 by 667, save screenshots to `apps/room-finder/docs/early-look/`, and record what the look found in `apps/room-finder/docs/early-look.md`: readability of room names against the picture, label overlaps, the floor plan fitted on open, the canvas shown after being hidden, touch target sizes, and anything that looks wrong. Fix nothing here beyond what blocks the look; list each finding with the task that will handle it. This task comes before any polish task. Commit: `Room Finder: record early browser look with screenshots`.
    - _Requirements: 13.12, 15.7_

- [x] 5. Choosing, moving, steps and link
  - [x] 5.1 Add `src/chooser/chooser.ts` (`filterRooms`) and `src/chooser/chooser-view.ts` (labelled search input, list of real buttons, match count to the Live_Region, keeps the last valid choice on no match). Unit tests: empty and whitespace queries, no match, order stable. Same commit as 5.2. Commit: `Room Finder: add chooser filter and view`.
    - _Requirements: 3.1, 3.2, 3.3, 11.2_
  - [x] 5.2 Write property test for the chooser filter.
    - **Property 3: Chooser filter is a case-insensitive substring match**
    - **Validates: Requirements 3.2**
  - [x] 5.3 Add `src/steps/step-builder.ts` (`buildSteps(route, destinationName)` from `Route.parts` only, straight parts joined, one Step per turn, arrival Step last, all text from the voice layer). It imports `headingOfSegment` and `classifyTurn` from `@kit/index.js` (exported by KE1, task 1.5) and keeps no copy; the signed heading change between two parts is normalised to (-180, 180] inside the file. Unit tests: straight corridor, one turn, a turn-back, no route gives no Steps. Same commit as 5.4 to 5.6. Commit: `Room Finder: add step builder with properties`.
    - _Requirements: 7.1, 7.2, 7.3, 7.6, 7.10_
  - [x] 5.4 Write property test for step distances.
    - **Property 6: Step_List distance sums to the route length**
    - **Validates: Requirements 7.7**
  - [x] 5.5 Write property test for step count.
    - **Property 7: Step_List length is bounded by turns plus one**
    - **Validates: Requirements 7.8**
  - [x] 5.6 Write property test for mirroring.
    - **Property 8: Mirroring a map swaps left Steps for right Steps**
    - **Validates: Requirements 7.9**
  - [x] 5.7 Add `src/geometry-helpers.ts` (point in polygon) and `src/position/position-step.ts` (`stepPosition`, `STEP_LENGTH_WORLD_UNITS = 4`): moves along the corridor graph, picks the corridor closest to the heading at a junction, turns in place when no branch exists, refuses a step into a blocked area. Unit tests at a junction, at a dead end and at the wall. Same commit as 5.8. Commit: `Room Finder: add position step with invariant test`.
    - _Requirements: 4.1, 4.2, 4.9_
  - [x] 5.8 Write property test for the position step.
    - **Property 4: Position_Step stays on a usable corridor and outside every blocked area**
    - **Validates: Requirements 4.2, 4.7**
  - [x] 5.9 Add `src/link/route-link.ts` (`buildRouteLink`, `parseRouteLink`) with fragment `#from=..&to=..` and plain error values. Unit tests: malformed fragments, empty values, escaped characters. Same commit as 5.10 and 5.11. Commit: `Room Finder: add route link with properties`.
    - _Requirements: 8.1, 8.2_
  - [x] 5.10 Write property test for the link round trip.
    - **Property 9: Route_Link round trip**
    - **Validates: Requirements 8.7**
  - [x] 5.11 Write property test for link parsing.
    - **Property 10: Route_Link parsing never throws**
    - **Validates: Requirements 8.8**
  - [x] 5.12 Wire choosing into `Game` and the page: `chooseStart` (sets and feeds the position), `chooseDestination` (calls `setDestination`, builds Steps), `applySelection` from the Full_Map `onSelect` for the last used Chooser (default Destination), snapped-point announcement, same-Room line, `NoWayResult` through `voice.noWay` with no route and no Steps. Tests with the real map and a fake mount: each path, and that a failed route clears older Steps. Commit: `Room Finder: wire choosers and map selection into game`.
    - _Requirements: 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 7.5, 7.6_
  - [x] 5.13 Wire moving and the link into `Game` and the page: `step(direction, nowMs)` with the four buttons and arrow keys on one path, "move me here" tap placement, `src/run-link/reroute-detector.ts` over `getRerouteCount()`, `applyRouteLink` with unknown place handling, `history.replaceState` in `main.ts`, clipboard copy with the by-hand fallback. Same commit as 5.14. Commit: `Room Finder: wire moving, rerouting and route link`.
    - _Requirements: 4.1, 4.3, 4.4, 4.5, 4.6, 8.3, 8.4, 8.5, 8.6_
  - [x] 5.14 Write property test for distance left along the route.
    - **Property 5: Distance left never rises while on the route**
    - **Validates: Requirements 4.8**

- [x] 6. Guidance, goal and result, error handling, keyboard and small screen
  - [x] 6.1 Guidance and Step_List display: guidance sentence and distance left in one text block, passed unchanged from the engine; ordered list of real text Steps; politely announced changes in the Live_Region; Steps replaced on reroute or a new Destination with an announcement. Tests with a fake DOM page: text, order, replacement, announcement. Commit: `Room Finder: show guidance and step list`.
    - _Requirements: 5.1, 5.2, 7.4, 7.5_
  - [x] 6.2 Goal and result. The goal is a route and Steps, and the result is arrival or a plain reason why not. On `arrived`, show `voice.arrived(name)` and mark the last Step done; show no timer, score, speed, car marker or result panel. Tests: arrival line with the Room name, last Step marked, and a source and DOM check that no timer, score or speed element exists. Commit: `Room Finder: add arrival result and no-game check`.
    - _Requirements: 3.10, 5.4, 9.4_
  - [x] 6.3 Error handling. Gather every failure path behind one test file `tests/errors.test.ts`: map load error, `NoWayResult`, `ViewError`, missing picture, unknown place in a link, clipboard failure, an `EngineError` from `feedPosition` (shown once per message, no crash). Each case asserts the plain voice-layer message, that nothing wrong is drawn, and that the Choosers and Step_List keep working. Fix any gap found in the same commit. Commit: `Room Finder: cover error handling paths with tests`.
    - _Requirements: 1.2, 3.8, 6.3, 6.5, 8.4, 8.6_
  - [x] 6.4 Keyboard, screen reader and small screen: visible focus rings, tab order equal to reading order, canvas accessible name and text alternative pointing to the Step_List, help text with keys and taps, 48 by 48 pixel targets under a coarse pointer, layout without sideways scroll at 375 pixels, clear-route button. Tests: DOM and CSS checks on the built page text and styles. Fix the findings of the early look that belong here. Commit: `Room Finder: add keyboard, focus and small screen layout`.
    - _Requirements: 9.7, 10.3, 11.1, 11.2, 11.3, 11.5, 11.6, 11.7, 11.8_
  - [x] 6.5 Add `src/test-probe.ts` exposing `window.__roomFinder` only when the query has `?test`: a read-only snapshot (position, destination, route length, Steps as text, reroute count, camera), `setPosition(x, y)` and `getPlaces()`. Tests: not set without `?test`, snapshot is read-only, only the listed members exist. Commit: `Room Finder: add test probe behind query flag`.
    - _Requirements: 13.11_

- [x] 7. Browser checks and speed
  - [x] 7.1 E2E specs for load and Choosers: first load and first route at 1280 by 800 with the real keyboard; typing in a Chooser, picking a Room with the keyboard alone, and checking the Step_List and route through the probe. Commit: `Room Finder: add browser checks for load and chooser`.
    - _Requirements: 13.5, 13.6_
  - [x] 7.2 E2E specs for moving: real arrow keys change the position through the probe and a reroute line appears after leaving the route; at 375 by 667 a real touch on a Room on the Full_Map gives the route and Steps; opening a Route_Link gives the route and Steps. Commit: `Room Finder: add browser checks for moving, touch and link`.
    - _Requirements: 13.5, 13.7, 13.8, 13.9_
  - [x] 7.3 E2E specs for page health: no network request after load, no sideways scroll at 375, the Full_Map not blank when its area is first shown after being hidden (confirms design table point 7, updated in `docs/engine-support.md`), and computed-style text contrast of at least 4.5 to 1 at both sizes. Commit: `Room Finder: add browser checks for layout, contrast and network`.
    - _Requirements: 6.7, 10.4, 11.6, 11.9, 13.10_
  - [x] 7.4 Speed. Add `scripts/route-time.ts` (route time on `clinic.map.json`) and an E2E spec that measures median and 95th percentile frame time of the page; both write JSON under `test-results/` and set no threshold. Commit: `Room Finder: measure route time and frame time`.
    - _Requirements: 13.16_

- [x] 8. Template notes, README and checkpoint
  - [x] 8.1 Template_Notes. Update the "Template feedback" section of `design.md` with what actually happened for each of the seven City Run lessons (six-task count, no slot for a kit change, no early browser look, hidden or zero-size views, slow property tests, hook scope, test-only probe): whether the template helped, what Room Finder did, whether the template still lacks it. Propose template changes only; change no template file. Commit this as one spec amendment of `requirements.md`, `design.md` and `tasks.md` together if more than one document changes. Commit: `Spec: record template notes for room finder`.
    - _Requirements: 15.8, 15.9, 15.11_
  - [x] 8.2 Write `apps/room-finder/README.md`: what it is, how to run, build and test, the one-floor and no-location limits, how the map was made (written by `make-map` from hand-written Layout_Data, traced over a picture the team drew), and where the logs and screenshots are. No existing game or product named. Test: README mentions each script in `package.json`. Commit: `Room Finder: add README`.
    - _Requirements: 1.11, 2.1, 2.2, 9.6_
  - [x] 8.3 Checkpoint report. Run the Default_Suite, the E2E_Suite, `npm --prefix kit/engine run test` and `npm run test:kit` as separate commands, re-run the hook check and add the result to `docs/hook-log.md`, and time each property test alone. Write `apps/room-finder/docs/checkpoint-report.md` with: the real `git status` output, the commit list, test results with times (suite totals and each property test alone), measured speeds (route time and frame time median and 95th percentile), Kit_Defects KD1, KD2 or "none", decisions for the user, and what is not done or not verified, said plainly. No credit figures. Mark finished tasks in this file and in `tasks.meta.json`, and commit the marks with the report. Commit: `Room Finder: add checkpoint report and task status`.
    - _Requirements: 13.2, 13.3, 13.13, 13.15, 15.5, 15.10, 15.12_

- [x] 9. Review fixes
  - [x] 9.1 Remove the lists of real game and product names. In `apps/room-finder/tests/clock-isolation.test.ts` remove the "original names" describe block and its word list. In `apps/room-finder/tests/readme.test.ts` remove the test of real game and product names and its word list. Keep every other test of both files. Search the whole repository (`apps/city-run/`, `apps/room-finder/`, `kit/`, scripts, `.kiro/`, docs) for any other list of that kind, excluding `node_modules` and build output; remove each list found with the test that uses it while keeping the other tests of that file, and write the findings (files searched, files changed, or "none found") in the commit body and keep them for the Review_Report. Check that `requirements.md`, `design.md` and `tasks.md` of this spec name no such names. Run `npm test` in `apps/room-finder/` and, if a City Run file changed, `npm test` in `apps/city-run/`. Commit: `Room Finder: remove word lists of real names from tests`.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 24.1_
  - [x] 9.2 Remove the camera from the test probe. In `src/test-probe.ts` remove the `camera` field, the `getCamera` dependency and the `Camera` import; in `src/main.ts` remove the `getCamera` stub; in `tests/test-probe.test.ts` change the key list to position, destination, routeLength, steps and rerouteCount and remove the camera-copy test; update the comment in `e2e/touch.spec.ts` and the README line about the probe camera. Change nothing under `kit/`. Run `npm test`, `npm run typecheck` and the touch E2E spec. Commit: `Room Finder: drop the camera from the test probe`.
    - _Requirements: 13.11, 24.1_
  - [x] 9.3 Write the layout in metres and add the geometry test. Rewrite `src/map/clinic-layout.ts` in metres (one world unit is one metre; floor about 60 by 45 m; main corridors 40 to 60 m; corridor width about 2 m; rooms 3 to 6 m a side) with a room outline and a door point on a corridor for each Room, no Room on or across a corridor, no two Rooms overlapping, all five Room_Kinds present (the five Rooms named in Requirement 20.6 move beside corridors), a closed corridor loop, and the one wall area across one corridor of the loop. Set the picture size in pixels and the `backgroundPicture` `scale` in metres per pixel in `src/map/map-builder.ts` and `scripts/draw-floor-plan.ts` (only as far as needed so the picture still covers the floor; drawing changes come in task 9.4). Set `DISTANCE_UNIT_LABEL` and the Engine `distanceUnitLabel` to "m". Set `STEP_LENGTH_WORLD_UNITS`, `BRANCH_TOLERANCE`, the arrival radius, any reroute margin the app sets and every snap threshold of the app for the metre scale, and write each old and new value in the commit body. Add `tests/layout-geometry.test.ts` (every Room beside a corridor with its door on it, no Room overlaps a corridor, no two Rooms overlap, sizes in the metre ranges, failure message names the Room and the rule). Run `npm run make-map` and commit the regenerated `maps/clinic.map.json` and `assets/clinic-floor-plan.svg`. Update the tests that change on purpose (layout, map, make-map, draw-floor-plan sizes, voice and game unit label, engine-support ids and coordinates, position-step, moving, distance-left, arrival, guidance and step-builder numbers, and the E2E specs that use coordinates, including the tap point in `e2e/touch.spec.ts` and the first-stretch walk in `e2e/frame-time.spec.ts`); run `npm test` and `npm run test:e2e`. If this task grows, split it into two commits and use a spare commit. Commit: `Room Finder: write clinic layout in metres with geometry test`.
    - **Property 12: Picture scale covers the floor**
    - **Validates: Requirements 21.4, 21.7**
    - _Requirements: 1.4, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7, 21.8, 24.1_
  - [x] 9.4 Draw room names once and fill rooms by kind. In `src/palette.ts` add `kindFills` for the five Room_Kinds (five different fills) and `kindPairs` (text over each fill at 4.5 to 1, outline over each fill at 3 to 1), keeping the page background, route line and text values different from City Run's. In `scripts/draw-floor-plan.ts` fill each Room outline by kind and keep each Room name once: look at the options in Chromium at 375 pixels, keep the source that stays readable (names in the picture or the kit's place labels, as in the design), and say in the commit body which was kept and why. Re-run `npm run make-map` and commit the regenerated picture. Update `tests/palette.test.ts` (new colours and contrast pairs), `tests/draw-floor-plan.test.ts` (names once or none, kind fills) and `tests/make-map.test.ts`; `tests/compare-with-city-run.test.ts` stays as it is and passes. Run `npm test`. Commit: `Room Finder: draw room names once and fill rooms by kind`.
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 23.1, 23.2, 23.5, 23.6, 23.7, 24.1_
  - [x] 9.5 Take the start heading from the route and fix the arrival wording. In `src/game.ts` feed the Engine a heading equal to `headingOfSegment` of the first two points of the route when a route is set or replaced and the visitor has not moved along it, so the first guidance line never says to turn before walking unless the route turns at the start. The phrase "is on your side" is produced only in `src/voice.ts` (`stepArrival` and `VOICE_PHRASES`), not in the kit; confirm by one more search and say so in the commit body. Replace it with "is on your left", "is on your right" or "is ahead", chosen in `src/steps/step-builder.ts` from the heading of the last stretch and the Room's position, with the Turn_Helpers. Change nothing under `kit/`. Update the tests that change on purpose (voice, arrival, guidance-page, step-builder, game tests that fed a fixed heading of 0). Run `npm test`. Commit: `Room Finder: head along the route first and name the room side`.
    - **Property 13: First heading follows the first stretch of the route**
    - **Validates: Requirements 22.1, 22.7**
    - **Property 14: Mirroring swaps the side of the arrival Step**
    - **Validates: Requirements 22.4, 22.6**
    - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 22.6, 22.7, 24.1_
  - [x] 9.6 Lay out the page with the floor plan first and stop the view note. In `index.html`, `src/styles.css` and the page code: two columns from 900 pixels with a sticky floor plan column on the left and the two Choosers, guidance line and Step_List on the right, then the step buttons, "Move me here" and the link field below them, compact; at 375 pixels a short heading, the floor plan at full width, the Choosers and the Step_List; one intro line; the one-floor and cannot-locate lines in a closed "About this guide" `details` element; each Chooser list about five rows high and scrolling. In the floor view module show no View_Note while the canvas waits for a size and clear every View_Note when the view draws; say in the commit body which path produced the "The view is not ready" text. Keep the 48 by 48 pixel touch targets under a coarse pointer and no sideways scroll at 375. Add E2E checks: layout boxes at 1280 by 800 and 375 by 667, and no View_Note visible after a normal load and after a load hidden then shown, at both sizes. Update the tests that change on purpose (accessibility, page-shell, choosing-page, floor-view-resize, errors). Run `npm test` and `npm run test:e2e`. Commit: `Room Finder: two-column page and no view note while waiting`.
    - _Requirements: 2.1, 2.2, 11.6, 13.10, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 24.1_
  - [x] 9.7 Show the room kinds in a legend. Add the Kind_Legend under the floor plan (colour swatch from the palette plus the kind name as text, from the Voice_Layer, with the sentences added to `VOICE_PHRASES` and kept disjoint from City Run's) and make sure each Chooser option text carries the kind as a word. Tests: legend lists the five kinds with their palette colours; the option text of every Room contains its kind; contrast of the legend text over its background in the existing computed-style E2E check; the existing scan that no other file hard-codes a Voice_Layer sentence still passes. Run `npm test` and `npm run test:e2e`. Commit: `Room Finder: add room kind legend and kind text check`.
    - **Property 15: Chooser option text carries the Room kind**
    - **Validates: Requirements 23.4**
    - _Requirements: 23.3, 23.4, 23.5, 10.4, 12.5, 24.1_
  - [x] 9.8 Final run and review report. Run the Default_Suite, the E2E_Suite, `npm --prefix kit/engine run test` and `npm run test:kit` as separate commands. Open the built page in a real Chromium window at 1280 by 800 and at 375 by 667, look at both screenshots by eye (floor plan first, no view note, each name once, kinds distinguishable, no room on a corridor), and save them as `apps/room-finder/docs/review-fix-1280.png` and `apps/room-finder/docs/review-fix-375.png`. Write `apps/room-finder/docs/review-fix-report.md` with: the real `git status` output, the commit list of the round, test results with times, each existing test changed on purpose with its reason, the repository search findings of task 9.1, the thresholds with old and new values, which name source was kept (task 9.4), whether F5, F6 and F9 are closed and what the tests do not show, the speeds measured again, and anything not done or not verified, said plainly. No credit figures. Mark tasks 9 and 9.1 to 9.8 in this file and in `tasks.meta.json`, and commit the marks with the report and the screenshots. Commit: `Room Finder: add review fix report and task status`.
    - _Requirements: 19.5, 20.7, 24.1, 24.2, 24.3, 24.4_

- [ ] 10. Look round (2026-12-04, branch `ui-polish`)

  From a look at the live page at 1280 by 800 and 375 by 812 (design.md, "Look round"). Each sub-task is one commit with its code, its tests and its tick here; its entry is filled in then: what the visitor saw, the cause, what changed, what was verified with numbers, and what was not.

  - [x] 10.1 Three button levels, light list rows with a marked chosen row, fields that line up, example routes as pills. What the visitor saw (live page, 1280 by 800 and 375 by 812): about twenty identical solid dark green blocks, every room row of both lists and every action, so nothing read as the thing to do next; the two search fields did not line up; a search with no match left a thin empty box. Cause: one `button` rule in `src/styles.css` styled every button solid, and the two help lines differ in length. What changed: `src/palette.ts` gets `page.thread` (the value of the route line), `page.hairline` and `page.rowTint`, with five new contrast pairs in `textPairs` and `linePairs`; `src/styles.css`: the plain `button` is outlined, `#walk-route` is the one solid button, `#clear-route` is quiet underlined text, `#choosers li button` rows are light with a hairline and the chosen row has a 5 pixel bar in the route colour, a tint, bold text and a tick (`::after`), the row focus ring is drawn inside the row, `--row-gap` is 0 (the five-row height rule of 17.7 keeps its formula), the two help lines get `min-height: 3em`, `#choosers ul:empty` is not shown, the example routes are pills. The underline of a pressed button stays for the toggles; the chosen list row drops it, because the bar, the tint, the weight and the tick already mark it. No script and no markup changed. Verified: `npm test` 398 passed (391 before, 7 new), `tsc --noEmit` clean, 62 browser checks passed (the contrast checks at both sizes among them), page looked at in Chromium at 1280 by 800 and 375 by 812 with no sideways scroll (scroll width 1280 and 375). Not verified: a real phone, a screen reader, Safari, Firefox. Commits: this commit. Tests: new `tests/look.test.ts`; `tests/palette.test.ts` reads the new pairs.
    - _Requirements: 9.1, 9.2, 9.5, 10.1, 10.2, 11.2, 17.7_
  - [x] 10.2 Route card: large next instruction, status line beside it, the card head at the bottom of a phone window, walk button off with no route and hidden on arrival. What the visitor saw: "Turn left in 11 m. 37 m left to walk." was one plain 16 pixel line between rows of buttons; at 375 by 812, after a tap on an example route, the plan showed the line and no word of direction was on the screen (the guidance line was about 1,800 pixels down); the status line ("Starting from...", "No corridor on your left here...") was written at the very end of the page; with no route a live "Walk the route" button stood above "There is no route."; after arriving the walk button stayed. Cause: the guidance block, the walk button and the Step_List were three loose blocks in the flow of the right column, and `#live-region` was the last element of `main`. What changed: `index.html`: new `div#route-head` round `#guidance`, `#live-region` (moved here) and `#arrival-actions`; reading order and tab order are as before. `src/guidance-page.ts` `wireGuidance`: new option `parts` (`now`, `left`); with it the instruction and the distance left go to two elements and the text of the block as a whole is the same sentence. `src/main.ts` makes the two spans `#guidance-now` and `#guidance-left` and sets `data-arrived` on the head. `src/walk-page.ts` `wireWalk`: `aria-disabled` follows `walker.canWalk()`, the help line then says the no-route line, and the new option `arrived` hides button and help line at arrival. `src/styles.css`: head and steps are one panel with a 6 pixel bar in the route colour, the instruction is 22 pixels bold (18 in one column), and under 900 pixels the head is `position: sticky; bottom: 0` with the walk button on its right; the solid button is at least 44 pixels high. Verified: `npm test` 409 passed (398 before, 11 new), `tsc --noEmit` clean, 66 browser checks passed (62 before; the two new checks run in both projects): at 375 by 812 with scroll at 0 the instruction and the walk button are inside the window under the plan; the off state takes focus; the button is gone at arrival. Not verified: a screen reader reading the two spans as one sentence (the text content is one sentence; not heard); a real phone. Limit until 10.3: at 375 by 812 the head starts low on the first screen, so a status line of two lines is cut at the bottom edge until the page is scrolled. Commits: this commit. Tests: new `tests/route-card.test.ts`, additions to `tests/walk-page.test.ts` and `e2e/walk.spec.ts`; no existing expectation changed.
    - _Requirements: 5.2, 5.4, 11.6, 17.1, 17.4_
  - [x] 10.3 Floor plan higher on a phone: compact header and legend. What the visitor saw at 375 by 812: the heading, a three-line intro, "Try a route:" and three stacked 48 pixel links pushed the plan 345 pixels down the first screen; with the route card of 10.2 at the bottom, a status line of two lines was cut. Cause: the example routes wrapped into one line each, and the header had no rule for one column. What changed, `src/styles.css` only: under 900 pixels the intro is 15 pixels, the example routes are one row that scrolls sideways inside itself (`flex-wrap: nowrap; overflow-x: auto`), and their title is hidden from the eye only (clipped, still read out); from 900 pixels the summary of the details sits at the right end of the heading row (header grid, no CSS `order`); under a coarse pointer the legend loses its title line and its squares are 12 pixels. Verified: `npm test` 413 passed (409 before, 4 new), `tsc --noEmit` clean, 68 browser checks passed (66 before; the new check runs in both projects): at 375 by 812 the plan starts under 230 pixels down (207 in the screenshot), the row of pills is wider than its box and scrolls while the page scroll width stays 375, and the last pill can be scrolled into the window. Looked at in Chromium at both sizes; the status line of two lines is now whole on the first phone screen. Not verified: a real phone; the plan does not start at the 150 pixels of the first sketch, because the intro line and the details line stay above it (Requirements 17.5 and 17.6). Commits: this commit. Tests: additions to `tests/look.test.ts` and `e2e/layout.spec.ts`; in `tests/route-card.test.ts` the one-column check now reads every `max-width: 899px` block, because there are two.
    - _Requirements: 17.4, 17.5, 17.8_
  - [x] 10.4 One link back to the landing page in the header. What the visitor saw (live page): Room Finder is one of three things on the Cartomancer site, and once it was open there was no way back to the site but the browser's own button; the page named the kit only inside the closed "About this guide" lines. Cause: `index.html` held no link out of its folder, and two tests held it to that (`tests/page-shell.test.ts` allowed no `href="../"`, `tests/build.test.ts` wanted every address to begin with "./"). No requirement forbids the link. What changed: `index.html`: `<a id="home-link" href="../">` in the header, before the details. `src/voice.ts`: `homeLinkLabel()` ("Cartomancer"). `src/page-shell.ts`: `SHELL_IDS.home`, filled by `fillShell`. `src/styles.css`: under 900 pixels the link floats to the right end of the line of the details summary; from 900 pixels the header grid gets a second column and the link stands at the right end of the heading row, beside the summary; for a coarse pointer it is 48 pixels high. It adds no line above the plan at either width. Verified: `npm test` 414 passed (413 before, 1 new), `tsc --noEmit` clean, 68 browser checks passed without a change to any of them (among them the start of the plan on a phone and the heading row from 900 pixels); looked at in Chromium at 1280 by 800 and 375 by 812, no sideways scroll. Not verified: the link was not followed, because the app is served alone in the checks; a real phone; a screen reader. Known: on the shared line the link comes before the summary in the Tab order and stands after it on the screen. Existing tests changed, both because the page now holds this one link: `tests/page-shell.test.ts` "keeps that line inside the closed details and links to nothing outside the folder" forbade `href="../"` and now expects exactly one and still no address with a scheme; `tests/build.test.ts` "writes index.html with relative asset paths only" wanted every address to begin with "./" and now allows the one "../" and holds every other to "./". Commits: this commit. Tests: `tests/page-shell.test.ts`, `tests/build.test.ts`.
    - _Requirements: 11.10_

- [x] 11. Redesign round (2026-12-04, branch `redesign`)

  The owner asked for a redesign of how the pages look (the page round the maps, not the maps). The look is in `docs/look.md`; design.md, "Redesign round", says how this page takes it. No requirement changes. Each sub-task is one commit with its code, its tests and its tick here; its entry is filled in then: what the visitor saw, the cause, what changed, what was verified with numbers, and what was not.

  - [x] 11.1 Serif names and labels in capitals, the plan as a sheet with a line round it, the Choosers and the controls on plates, the steps as numbered rings on a line, the step buttons two by two, the mark of the site on the link back. What the visitor saw (live page at 1440 by 900, 1280 by 800 and 375 by 812): a page that worked and read as a form: one sans at one weight for the heading, the labels, the next instruction and the steps; the two Choosers, the legend and the buttons under the steps stood loose on the page colour with no edge, so it was not plain what belonged together; the steps were a plain numbered list in which the step in use was told by weight alone; the four step buttons ran in one row that wrapped unevenly at 375 px; nothing said this page and the landing page are one product. Cause: the look had been set one page at a time (`docs/look.md` now says what the pages share; design.md, "Redesign round", says how this page takes it). What changed: `src/styles.css`, patched in place (no palette value changes, so the page stays as unlike City Run as it was; no `order`, no motion, no colour literal): `h1`, `#guidance-now` and `#home-link` use the serif stack; `label`, `#example-routes-title` and `#kind-legend-title` are labels in small spaced capitals; `#choosers`, `#position-controls` and `#link-controls` are plates (panel fill, a thin line, radius 10); `#map-container` has a line round it outside its box by `box-shadow`, double from 900 px, so its box and its aspect ratio are as they were; `#step-list` has `list-style: none` and draws each number in a ring on a line from a CSS counter, the ring of the step in use filled in the route colour; `#position-group` is a grid of two by two; the rows of a list are 0.9375 rem; `#home-link` has the mark of the site before it, with the route green along its foot. `index.html`: `<ol id="step-list" role="list">`, so the list is still told as a list where a browser drops the role with `list-style: none`. `public/favicon.svg`: the card with a route. Verified: `npm test` 421 passed (414 before, 7 new), `tsc --noEmit` clean, 68 browser checks passed without a change to any of them (among them the comparison with City Run, the keyboard order and the 48 px targets). Looked at in Chromium at 1440 by 900 and 375 by 812 with a route chosen, while walking and on arrival. Not verified: a real phone; a screen reader (whether it still says "list, 7 items" and the place of each step was not heard; the numbers in the rings are not page text); Windows and Android, where the serif stack falls to other faces. Existing tests changed: none. Commits: this commit. Tests: `tests/look.test.ts` ("the look the four pages share", 7 new).
    - _Requirements: 9.1, 9.3, 9.4, 9.5, 10.1, 10.3, 11.2, 11.3, 11.6, 11.7, 17.1, 17.2, 17.3, 17.4, 17.7, 23.3_

- [x] 12. Night dispatch (2026-12-04, branch `redesign`)

  The owner did not accept the look of group 11 and chose a new one, "Night dispatch" (`docs/look.md`; design.md, "Night dispatch"). The owner declined font files for Room Finder (owner decision 1 of `requirements.md`), so the fonts are those of the system. No requirement changes. Each sub-task is one commit with its code, its tests and its tick here.

  - [x] 12.1 A cool white page with an indigo accent; plates and the plan with an edge and a soft shadow; names heavy in the system stack; plain buttons as a raised surface; the new mark and page icon. What the visitor saw (the look of 11.1, running): a cream page with serif names, green outlined buttons and a double line round the plan. The owner did not accept it: the colours and the serif read as the look of another product. Cause: 11.1 took the paper-and-ink idea of the first look. What changed: `src/palette.ts`, `page` only (no colour of the plan, no kind fill): `page` `#f3f5f8`, `text` `#10151c`, `textMuted` `#4b5766`, new `raised` `#eef1f6`, `button` and `thread` `#3730c9`, new `line` `#5d6a7a`, `hairline` `#d2d9e2`, new `shadow` `#10151c1f`, `rowTint` `#ecebfd`; one text pair (text on raised) and four line pairs (thread on page; line on panel, page and raised) added. `src/styles.css`: the three serif stacks removed, so the style sheet has one `font-family`; `h1`, `#guidance-now` and `#home-link` at weight 800 with negative letter spacing; a plain `button` is `--page-raised` with `--page-text` and `1px solid var(--page-line)`, radius 8, and under the pointer has a 3 px bar along its foot; `#walk-route` has an edge in its own colour and a shadow; `#clear-route` is in the accent colour; the plates have `box-shadow: 0 10px 28px var(--page-shadow)`; `#map-container` has `0 0 0 1px var(--page-line), 0 14px 34px var(--page-shadow)`, radius 10, and no second rule from 900 px; `#home-link::before` is an indigo tile with a white turn. `public/favicon.svg`: the tile. Verified: `npm test` 421 passed (421 before; tests replaced one for one), `tsc --noEmit` clean, 68 browser checks passed without a change to any of them (among them text contrast at both sizes, the layout, the 48 px targets); the comparison with City Run passes unchanged. Looked at in Chromium at 1440 by 900 and 375 by 812 with a route chosen. Not verified: a real phone; a screen reader; Windows and Android, where the system stack gives Segoe UI and Roboto (not looked at); the page while walking and on arrival was captured but only the page with a route was looked at closely. Existing tests changed, and why (all in `tests/look.test.ts`; design.md, "Night dispatch", lists them): the plain button test follows the new tokens and gains contrast checks; the chosen row test ties the bar to the accent and not to the route line, pins the route line colour and checks 3 to 1 on three grounds; the serif, double line and turned card tests are replaced by tests of the system stack, the one line with a shadow, and the tile; the plate test gains the shadow. No limit was lowered. Commits: this commit. Tests: `tests/look.test.ts` ("button levels", "list rows", "the look of the pages: Night dispatch, with the lights on").
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [ ] 13. The page colours of City Run (2026-12-04, branch `redesign`)

  The owner asked for Room Finder to match the light look of City Run, "Fully identical, green", and approved new wording for 9.5, 19.7 and 12.6 (owner decisions 2 to 4; design.md, "The page colours of City Run"). Each sub-task is one commit with its code, its tests and its tick here.

  - [ ] 13.1 The page takes City Run's page, panel, text and accent colours; the plan keeps its own; the Compare_Test checks both.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 12.6, 19.7_

## Notes

- Property tests are written as separate sub-tasks, each annotated with its property number, and share the commit of the code they test.
- Property 2 is an example check against the shipped map, as the design says, not a generated property.
- Tasks 1.4, 3.5 and 4.6 are the explicit places where a Kit_Defect can surface. A defect found anywhere else sends the work back to 1.4 before any task that depends on the fix.
- Task 1.5 is the planned export KE1, a kit change that is not a defect. The two reserved kit commits are KE1 and one Kit_Defect fix.
- Commit plan, counted per commit: group 1 has 5 (1.1, 1.2, 1.3, the 1.4 log entry, 1.5 KE1), group 2 has 1, group 3 has 5, group 4 has 6, group 5 has 6, group 6 has 5, group 7 has 4, group 8 has 3. That is 35, plus 1 reserved for a Kit_Defect fix, 36 at most, under the limit of 40. The earlier count of 33 left out the 1.4 log commit and KE1 did not exist.
- Review round commit plan (group 9): 1 spec amendment, 7 build commits (9.1 to 9.7) and 1 final report commit (9.8), 9 in all, under the limit of 12. The commit `c13c6ce` that marked task 8.3 completed is not counted. Three commits are spare, for a split of 9.3 if it grows or for a defect found by the final look.
- Order in group 9: names lists first (9.1), the probe (9.2), then the layout in metres with its geometry test (9.3), because the picture, map and many tests depend on it; then the drawer and palette (9.4), the heading and arrival wording (9.5), the page layout and view note (9.6), the legend (9.7), and the report (9.8).
- Group 9 aims for about 90 credits and stops and reports at 120; no credit figure goes into the repository.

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
    { "id": 45, "tasks": ["8.3"] },
    { "id": 46, "tasks": ["9.1"] },
    { "id": 47, "tasks": ["9.2"] },
    { "id": 48, "tasks": ["9.3"] },
    { "id": 49, "tasks": ["9.4"] },
    { "id": 50, "tasks": ["9.5"] },
    { "id": 51, "tasks": ["9.6"] },
    { "id": 52, "tasks": ["9.7"] },
    { "id": 53, "tasks": ["9.8"] }
  ]
}
```

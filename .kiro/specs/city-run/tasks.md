# Implementation Plan: City Run

## Overview

Block D builds City Run in `apps/city-run/` from the kit's spec template. Kit work comes first: Task 1 fixes the kit's spec template, Task 2 adds `Engine.getRerouteCount()` (K1), Task 3 adds the `playerMarker` option with the vehicle shape to the views (K2). Then the City Run tasks: scaffold (4), map (5), hook check (6), driving (7), input (8), run logic (9), game and page (10) and look (11), browser checks (12), speed (13), README (14), checkpoint (15).

**Stop point: Task 11, "Look", is the last task of the page-playable block.** After Task 11 the page can be opened and played by hand: drive with keys or touch buttons, see the three views with the vehicle marker, get a destination, reroute and arrive. Execution can stop right after Task 11 (its last sub-task is 11.2). Tasks 12 to 15 (Playwright checks, speed, README, checkpoint) come after it.

## Working rules

- Each sub-task ends with its own commit that holds the code and its tests together. Closely related sub-tasks of one parent may share a commit when the task says so. Sub-tasks of different parents never share a commit.
- Before each commit run `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit`, each as its own command. From Task 4 on, also run `npm test` in `apps/city-run/`. The Default_Suite stays under 60 seconds.
- Edits outside `apps/city-run/` are allowed only in Tasks 1 to 3: Task 1 changes `kit/.kiro/templates/new-application/` and `kit/scripts/template.test.ts`; Tasks 2 and 3 change `kit/engine/`, `kit/engine/docs/` and `kit/.kiro/steering/` (K1 and K2). No existing engine test changes. From Task 4 on, do not change anything under `kit/`; report a missing engine feature instead.
- Commit subject format `Area: what changed`, at most 72 characters, body wrapped at 72 characters and saying why and how it was verified. Branch `wip/build` only. Stage by path. No attribution lines. Never push.
- Status marks in this file and in `tasks.meta.json` are committed only at checkpoints (Task 15). A spec amendment is one commit for all three documents.
- Logic reads no system clock. Time is passed in.
- Plan: 63 commits (7 for kit work in Tasks 1 to 3, 56 for City Run in Tasks 4 to 15), not counting spec amendments.

## Tasks

- [x] 1. Kit template fix
  - [x] 1.1 In `kit/.kiro/templates/new-application/` (`requirements.md`, `design.md`, `tasks.md`): add a Glossary section; add a "Goal and result" part (goal, timer, score, result) as a section of the requirements and design and as sub-tasks inside the "Destination choice" task; add a requirement line, a design line and a test sub-task for time (logic reads no system clock, time is passed in); replace every `npm --prefix engine run test` with `npm --prefix <ENGINE_DIR> run test` and add a one-line note on what `<ENGINE_DIR>` is. In `kit/scripts/template.test.ts` change only the assertion that states the old command wording to the placeholder form, and add tests that the three files have a Glossary, a "Goal and result" part, a time line and no bare `--prefix engine`. Keep the six top-level tasks (the test counts six). Run `npm run test:kit`, including the steering facts check, and confirm `<ENGINE_DIR>` does not trip it. Commit: `Kit: add glossary, goal and time to spec template`.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.8_
  - [x] 1.2 In the same template files: say in the Map part that the map style lives inside the map file and the palette file feeds a map builder; add parts for build and hosting (static files, relative paths, no network), error handling, and small screen (375 px) and keyboard use, as requirement and design sections and as sub-tasks inside the "Views" and "Checks" tasks; add a hook check sub-task inside "Checks"; cut the sub-tasks so each one ends with its own commit holding code and tests together. Add tests to `kit/scripts/template.test.ts` for the new parts and the hook check line. Run `npm run test:kit`. Commit: `Kit: add hosting, errors, small screen and hooks to template`.
    - _Requirements: 12.5, 12.6, 12.7, 12.8_

- [x] 2. Kit change K1: reroute count
  - [x] 2.1 Add `getRerouteCount(): number` to `Engine` in `kit/engine/src/engine.ts`: goes up by one each time the engine replaces the route after the player left it; unchanged while the player is on the route; 0 after `setDestination` and after `clearDestination`. Add engine tests: a property test on generated maps and position sequences (count rises by one per reroute, no rise while on the route) and examples for the two resets. No existing engine test changes.
    - _Requirements: 11.1, 11.7_
  - [x] 2.2 Add the method to `kit/engine/docs/api.md` and to `kit/.kiro/steering/engine-api.md`, and run `npm run test:kit` so the steering facts test passes. Sub-tasks 2.1 and 2.2 share one commit: `Engine: add reroute count`. Run `npm --prefix kit/engine run test` first.
    - _Requirements: 11.2_

- [x] 3. Kit change K2: player marker
  - [x] 3.1 Add the option `playerMarker` (`"arrow"` or `"car"`, default `"arrow"`) to `BaseMountOptions` in `kit/engine/src/views/mount.ts`, check it with the other base options (a `ViewError` with a plain message that names the option and the allowed values), and pass it to the three views, which still draw the arrow for both values. Tests: default, both valid values, a property that any other value gives the `ViewError`, and that the three mount functions take it. Commit: `Views: add playerMarker option with validation`.
    - _Requirements: 11.3, 11.5, 11.7_
    - Amendment note: the second option value is `"vehicle"`, not `"car"`, because the engine's boundary tests forbid the word "car" in engine source. Read `"car"` in the task text above as `"vehicle"`.
  - [x] 3.2 Draw the `"vehicle"` marker in the minimap and the full map: a small rounded body with a clear front, turned to the heading. Tests with a recording canvas: `"arrow"` draws exactly as before, `"vehicle"` draws a body, and a property that the front point lies in the heading direction from the centre. Commit: `Views: draw vehicle marker in minimap and full map`.
    - _Requirements: 11.4_
  - [x] 3.3 Draw the `"vehicle"` marker in the tilted view with side faces. Tests with a recording canvas: side faces are drawn for `"vehicle"` and not for `"arrow"`, and the front lies in the heading direction. Commit: `Views: draw vehicle marker with side faces in tilted view`.
    - _Requirements: 11.4_
  - [x] 3.4 Document the option in `kit/engine/docs/views-api.md` and in `kit/.kiro/steering/engine-api.md` (the line of options common to all mounts), and run `npm run test:kit` so the steering facts test passes. Commit: `Docs: describe playerMarker option`.
    - _Requirements: 11.6_

- [x] 4. Scaffold
  - [x] 4.1 Create `apps/city-run/` with `package.json` (scripts `dev`, `build`, `test`, `test:e2e`, `typecheck`), `tsconfig.json` (strict, alias `@kit`), `vite.config.ts` (relative base, alias), `vitest.config.ts`, `index.html` and a smoke test that imports `Engine` through `@kit/index.js` and loads a tiny map. Commit: `City Run: add project scaffold with engine alias`.
    - _Requirements: 6.10, 8.1, 10.5_
  - [x] 4.2 Add `src/palette.ts` (map colours by kit style key, line styles, HUD colours) and a test that every colour matches `#rgb`, `#rrggbb` or `#rrggbbaa`, that every map key is a kit style key, and that every HUD text and background pair has contrast of at least 4.5 to 1. Commit: `City Run: add palette file with contrast test`.
    - _Requirements: 7.1, 7.5_
  - [x] 4.3 Add the clock-isolation test: it reads every file under `src/` and fails when a file other than `frame-loop.ts` and `main.ts` uses `Date.now`, `new Date`, `performance.now` or `setTimeout`. The repository holds no list of other products' names; the reviewer scans for names from outside. Commit: `City Run: add clock isolation test`.
    - _Requirements: 10.6_

- [x] 5. Map
  - [x] 5.1 Add `src/city-layout.ts` (nodes and roads of the grid with a ring road, main and side kinds, two one-way streets) and a test that ids are unique, every road joins existing nodes and the node count and road kinds are as designed. Commit: `City Run: add town road layout`.
    - _Requirements: 1.3, 1.4_
  - [x] 5.2 Add places (14 or more, at least 4 categories, start place `depot`), blocked areas (lake of kind `water`, ridge of kind `mountain`) and props (`building` and `house` with `blockHeight`, `tree`) to the layout, with tests on counts, categories and that each place is within 15 world units of a road (`snapToRoad`). Commit: `City Run: add places, areas and props to layout`.
    - _Requirements: 1.3, 1.4, 1.5_
  - [x] 5.3 Add `src/map-builder.ts` (`buildMap(layout, palette)`) with tests: `loadMap` accepts the result, the style comes from the palette, and a fast-check round trip `JSON.stringify` then `loadMap` gives the same map. Commit: `City Run: add map builder with round-trip test`.
    - _Requirements: 1.7, 1.9, 7.2_
  - [x] 5.4 Add a test with the real engine on the built map: the lake cuts at least one street, `getBlockedRoads` is not empty, and `setDestination` from `depot` returns a `Route` for every other place. Fix the layout in the same commit if a place is not reachable. Commit: `City Run: check every place is reachable`.
    - _Requirements: 1.4, 1.6_
  - [x] 5.5 Add `scripts/make-map.ts` and write `maps/city.map.json`, with a test that fails when the file differs from the builder output. Save the file through the editor so the Kit_Hooks can fire (see Task 6). Commit: `City Run: add generated city map file`.
    - _Requirements: 1.1, 1.8_
  - [x] 5.6 Add `src/load-city.ts` that loads the bundled text (`?raw` import) into an `Engine` and returns the first error message in plain words. Tests: success, a broken text gives a message and no half-loaded map, a failed second load keeps the first map. Commit: `City Run: load bundled city map with plain errors`.
    - _Requirements: 1.1, 1.2_

- [x] 6. Kit hooks check
  - [x] 6.1 Save `maps/city.map.json` in the editor and finish one spec task; record in `apps/city-run/docs/hook-log.md` for each Kit_Hook: fired or not, working folder, output, failure. If a hook did not fire, run its command by hand from `kit/` and record that output as manual. Add a test that the log file has an entry for each of the two hooks. Commit: `City Run: record kit hook results`.
    - _Requirements: 10.7_

- [x] 7. Driving logic
  - [x] 7.1 Add `src/input/controls.ts` (`Controls`, `NO_CONTROLS`, `mergeControls`) with a property test that a merged field is on exactly when one source has it on. Commit: `City Run: add controls type and merge`.
    - _Requirements: 3.6_
  - [x] 7.2 Add `src/driving/car.ts` (`stepCar`: throttle, brake, reverse, coasting, speed limits). Tests: examples for each rule and a property that speed stays in range and values stay finite for steps of 0 to 100 ms. Commit: `City Run: add car speed model`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.9_
  - [x] 7.3 Add steering to `stepCar` (turn rate scaled by speed, no turn at rest). Tests: examples and a property that speed 0 leaves the heading unchanged. Commit: `City Run: add steering to car model`.
    - _Requirements: 2.5, 2.6_
  - [x] 7.4 Add `src/driving/surface.ts` and the off-road cap in `stepCar`. Tests: a point on a road centre is on-road, a point farther than half the width is off-road, and the cap holds in a property. Commit: `City Run: slow the car off the road`.
    - _Requirements: 2.7_
  - [x] 7.5 Add `src/driving/blocked.ts` (`pointInPolygon`, `insideBlockedArea`, `mapExtent`) with unit tests on a square, a concave polygon and edge points. Commit: `City Run: add blocked area and extent tests`.
    - _Requirements: 2.8_
  - [x] 7.6 Add `src/driving/world-step.ts` (`driveStep`) that keeps the car out of blocked areas and inside the extent. Property test on the city map: from a start outside every area, random controls never put the car inside one. Commit: `City Run: keep the car out of blocked areas`.
    - _Requirements: 2.8, 2.10_
  - [x] 7.7 Add `src/driving/stepper.ts` (`FixedStepper`, clamp 100 ms, 1/60 s steps). Property test: no step above 1/60 s and the steps plus the carry equal the clamped frame time. Commit: `City Run: add fixed-step accumulator`.
    - _Requirements: 2.11, 2.12_
  - [x] 7.8 Add `src/driving/odometer.ts`. Property test: distance equals the sum of the step displacements. Commit: `City Run: add distance meter`.
    - _Requirements: 2.13_

- [x] 8. Input
  - [x] 8.1 Add `src/input/keyboard.ts` (`KeyboardState`, key table for arrows, WASD and Space). Tests: each key, two keys together, key up, blur clears all. Commit: `City Run: add keyboard state`.
    - _Requirements: 3.1, 3.2_
  - [x] 8.2 Add `bindKeyboard` (listeners on an event target, prevent default only for driving keys while an `isActive` function says so, ignore driving keys while the map overlay is open). Test with a stub event target. Commit: `City Run: bind keyboard to the page`.
    - _Requirements: 3.2, 3.3, 3.7_
  - [x] 8.3 Add `src/input/touch.ts` (`TouchState` with press, release by pointer id, cancel). Tests: two pointers on two buttons, release of one, cancel. Commit: `City Run: add touch control state`.
    - _Requirements: 3.5_
  - [x] 8.4 Add `bindTouchControls` and the touch button markup builder (four buttons labelled "Left", "Right", "Gas", "Brake", accessible names, 44 px minimum size in the style rules). Test with stub elements and a test that the style text sets a minimum of 44 px. Commit: `City Run: add on-screen touch buttons`.
    - _Requirements: 3.4, 3.5, 3.8_

- [x] 9. Run logic
  - [x] 9.1 Add `src/run/rng.ts` (mulberry32 seeded generator). Tests: same seed same sequence, values in [0, 1). Commit: `City Run: add seeded random generator`.
    - _Requirements: 4.3_
  - [x] 9.2 Add `src/run/picker.ts` (`pickDestination`). Property tests: never the previous place, at least the minimum distance, `canReach` is honoured, same seed same pick; an example with no reachable place. Commit: `City Run: add destination picker`.
    - _Requirements: 4.2, 4.3, 4.10_
  - [x] 9.3 Add `src/run/run-state.ts` (`RunState` with `start`, `tick`, `pause`, `resume`, `arrive`). Property test: elapsed equals the sum of ticks while `driving`; `paused`, `ready` and `arrived` add nothing. Commit: `City Run: add run state and timer`.
    - _Requirements: 4.4, 4.6, 6.4_
  - [x] 9.4 Add `src/run/score.ts` (`parMs`, `score`). Property tests: monotone, whole number from 0 to 1000, elapsed 0 safe. Commit: `City Run: add score calculation`.
    - _Requirements: 4.8, 4.9_
  - [x] 9.5 Add `src/format.ts` (`formatTime`, `formatDistance`, `formatSpeed`). Tests with examples and a property that `formatTime` never gives a negative or NaN text. Commit: `City Run: add time and distance text`.
    - _Requirements: 4.5, 5.1_
  - [x] 9.6 Add `src/run/reroute-detector.ts`, a thin wrapper that watches `Engine.getRerouteCount()` (K1): `observe()` is true when the count is higher than the last value seen, `reset()` takes the current count as the baseline. Tests with the real engine on the city map: driving along the route by stepping positions never reports a reroute; moving to another street and passing the engine delay reports exactly one; a new destination reports none and a count that went down is not a reroute. Commit: `City Run: watch the engine reroute count`.
    - _Requirements: 5.3, 5.4, 5.6, 11.1_

- [x] 10. Game loop and page
  - [x] 10.1 Add `src/autopilot.ts` (`autopilotControls(car, remainingRoute)` with a look-ahead of 25 world units). Tests: heading error gives steer left or right, no remaining route gives no controls. Commit: `City Run: add autopilot for tests`.
    - _Requirements: 5.7_
  - [x] 10.2 Add `src/game.ts` with start, frame, `feedPosition` each frame, arrival and result. Test in Node with the real engine: the autopilot drives from `depot` to a first destination, the run ends `arrived` and the result is shown. Commit: `City Run: add game core with arrival`.
    - _Requirements: 2.13, 2.14, 4.1, 4.5, 4.6_
  - [x] 10.3 Add the all-places property test for the autopilot: from `depot` it arrives at every place within 300 s of game time. Fix the game or the layout if one fails. Commit: `City Run: check autopilot reaches every place`.
    - _Requirements: 1.6, 5.7_
  - [x] 10.4 Add the next-run path in `Game` (new destination, elapsed 0, distance 0) and the no-way path (try another place, message when none). Tests with the real engine and with a layout that has an isolated place. Commit: `City Run: add next run and no-way handling`.
    - _Requirements: 4.7, 4.10_
  - [x] 10.5 Add `Game.chooseDestination(selection)` and `setOverlayOpen` (pause, resume, new run on a manual pick). Tests: place and point selections, a no-way selection keeps the old run, pause stops the timer and the car. Commit: `City Run: add manual destination and pause`.
    - _Requirements: 6.4, 6.6_
  - [x] 10.6 Add `src/frame-loop.ts` with injected `requestFrame` and `now`, and a test with a fake scheduler: the first frame passes time step 0, a long gap is passed on and clamped by the stepper, `stop` cancels the pending frame. Commit: `City Run: add frame loop with injected clock`.
    - _Requirements: 2.11, 2.12_
  - [x] 10.7 Add the page: `index.html` landmarks (`lang`, title, main view, HUD, controls), `src/styles.css` (375 px and 1280 px layouts, focus outlines, Touch_Controls shown on narrow or coarse-pointer screens) and a test that parses `index.html` for the required ids, landmarks, `lang` and title. Commit: `City Run: add page layout and styles`.
    - _Requirements: 8.4, 8.5, 9.2, 9.5_
  - [x] 10.8 Add `src/ui/hud.ts` (guidance sentence, distance left, timer, speed, destination name, message area, two live regions) with tests on a stub DOM: a sentence change updates the live region once, messages expire after 4 s of game time. Commit: `City Run: add HUD`.
    - _Requirements: 4.12, 5.1, 5.2, 5.3, 5.5_
  - [x] 10.9 Add `src/ui/result-panel.ts` (time, distance, score, "Next run" button, focus moves to the button, Enter works). Tests on a stub DOM. Commit: `City Run: add result panel`.
    - _Requirements: 4.5, 4.7, 9.1_
  - [x] 10.10 Add `src/views.ts` (mount bookkeeping for the three views with `playerMarker: "vehicle"` passed to each, resize calls, `ViewError` to HUD, `onNotice` to HUD, Full_Map mounted on open and destroyed on close) and tests with fake mount functions: one mount for tilted and minimap, a mount and a destroy per overlay open and close, every mount gets `playerMarker: "vehicle"`, an error shows a message and does not stop the others, resize reaches every handle. Commit: `City Run: add view mounting`.
    - _Requirements: 6.1, 6.2, 6.7, 6.8, 6.9, 6.10, 6.11, 8.6_
  - [x] 10.11 Add `src/ui/map-overlay.ts` (open on M or button, close on Escape or button, focus moves in and returns, focus kept inside while open) with tests on a stub DOM. Commit: `City Run: add map overlay with focus handling`.
    - _Requirements: 6.3, 6.5, 9.1, 9.3_
  - [x] 10.12 Add `src/ui/help.ts` (driving keys and map key text) and `src/main.ts` (the only place that reads the real clock and the DOM; builds the Game, views, controls, loop). Test `main` wiring through a `createPage(deps)` function with fakes, like the kit demo. Commit: `City Run: wire the page together`.
    - _Requirements: 6.1, 6.2, 8.2, 9.4_

- [x] 11. Look
  - [x] 11.1 Add `src/theme.ts` (HUD colours from the palette as CSS custom properties) and use them in `styles.css`. Test: every `var(--...)` name in `styles.css` is set by `theme.ts`, and no hex colour is written in `styles.css`. Commit: `City Run: set page colours from the palette`.
    - _Requirements: 7.1, 7.3_
  - [x] 11.2 Tune the look: tilt angle, minimap size by window width, road and building colours in the palette; add a test that the palette keeps the contrast rule and the map style keys. The change touches `palette.ts`, `styles.css` and the regenerated map file. After this sub-task the page is playable by hand; this is the stop point of the page-playable block. Commit: `City Run: set the look of the town and the page`.
    - _Requirements: 7.1, 7.2, 7.5_

- [ ] 12. Browser checks
  - [~] 12.1 Add `playwright.config.ts` (Chromium, `vite build` then `vite preview` on port 4174, desktop and phone projects) and `e2e/load.spec.ts`: the page loads, shows the destination name, no console error, canvases have a size. Commit: `City Run: add browser check setup and load check`.
    - _Requirements: 8.1, 10.3_
  - [~] 12.2 Add `src/test-probe.ts` (`window.__cityRun` only with `?test`: phase, elapsed, reroute count from `Engine.getRerouteCount()`, car position, heading and speed, `setAutopilot`, `nudgeOffRoute`) and a Node test that without the query nothing is set. Commit: `City Run: add test probe behind query`.
    - _Requirements: 10.3, 10.10, 10.11_
  - [~] 12.3 Add `e2e/run-desktop.spec.ts`: at 1280 by 800, give the destination, autopilot along the route, nudge off the route, see the reroute message and the reroute count rise, arrive, see the result with time, distance and score. Commit: `City Run: check a full run on desktop`.
    - _Requirements: 5.3, 10.3_
  - [~] 12.4 Add `e2e/drive-keys.spec.ts` as its own spec with no autopilot: at 1280 by 800 with `?test`, hold the real keys with `page.keyboard.down("ArrowUp")` and `page.keyboard.down("ArrowLeft")`, and read the Car state from the Test_Probe before and after: the position changed and the heading changed. Release the keys, the speed falls. Arrow keys do not scroll the page. Commit: `City Run: check driving and turning with real keys`.
    - _Requirements: 2.1, 2.5, 3.1, 3.7, 10.10_
  - [~] 12.5 Add `e2e/run-phone.spec.ts`: at 375 by 667 with touch, play one full run with the autopilot as in 12.3. Commit: `City Run: check a full run on a phone size`.
    - _Requirements: 8.4, 10.3_
  - [~] 12.6 Add `e2e/press-gas.spec.ts` as its own spec with no autopilot: at 375 by 667 with `?test`, press the on-screen "Gas" button with a real pointer press (pointer down on the button, hold, read the Car state from the Test_Probe, release): the position changed and the speed went up. Commit: `City Run: check the on-screen gas button with a real press`.
    - _Requirements: 3.4, 3.5, 10.11_
  - [~] 12.7 Add `e2e/map-keyboard.spec.ts`: open the overlay with M, move to a place and select it with the keyboard, the run restarts with the new destination, Escape on a fresh open returns the focus. Commit: `City Run: check the map overlay with the keyboard`.
    - _Requirements: 6.3, 6.5, 6.6, 9.1, 9.3, 10.4_
  - [~] 12.8 Add `e2e/layout.spec.ts`: at 375 wide the page has no horizontal scroll and the main view, minimap, HUD and touch buttons are inside the window; at 1280 the three views and the HUD are visible. Commit: `City Run: check page layout at two sizes`.
    - _Requirements: 8.4, 8.5, 10.4_
  - [~] 12.9 Add `e2e/no-network.spec.ts`: after load, play ten seconds and count requests; none are made. Commit: `City Run: check no network after load`.
    - _Requirements: 8.2, 8.3, 10.4_

- [ ] 13. Speed
  - [~] 13.1 Add `e2e/frame-time.spec.ts`: ten seconds of autopilot driving at each window size, record median and 95th percentile frame time from `requestAnimationFrame` gaps, write them to `test-results/frame-time.json` and print them. No threshold. Commit: `City Run: measure frame time of the page`.
    - _Requirements: 10.8_
  - [~] 13.2 Add `scripts/route-time.ts` that loads the city map and times 200 `setDestination` calls between places, prints median and maximum, plus a test that the script's pure summary function is right. Commit: `City Run: measure route time on the city map`.
    - _Requirements: 10.8_

- [ ] 14. Documents
  - [~] 14.1 Add `apps/city-run/README.md`: how to run, build, test, the controls, the `?test` query, how the map was made (script), the hook result summary and a link to the template notes. Add a test that every npm script named in the README exists in `package.json`. Commit: `City Run: add README`.
    - _Requirements: 10.7_

- [ ] 15. Checkpoint
  - [~] 15.1 Run `npm --prefix kit/engine run test`, `npm run test:kit` in `kit/`, `npm test` in `apps/city-run/` and `npm run test:e2e`, each on its own, with times. Rerun `scripts/route-time.ts` and the frame-time check. Search the repository for existing game and product names (reviewer's list, kept outside the repository) and for network calls. Fill in the "Template feedback" section of `design.md` with what happened during the build and run the hook check of Task 6 again, appending to `docs/hook-log.md`. Commit: `City Run: update hook log and template notes`.
    - _Requirements: 10.1, 10.2, 10.3, 10.7, 10.8, 10.9_
  - [~] 15.2 Mark the finished tasks in `tasks.md` and `tasks.meta.json` and commit them together. Commit: `Specs: mark city-run tasks done`.
  - [~] 15.3 Report: real `git status` output, the commit list, test results with times, measured speeds (frame time, route time), what is not done or not verified, which maps were made how, and every Kit_Change (K1, K2) and the template fix. Do not report credit figures. Stop and wait for the reviewer.
    - _Requirements: 11.9_

## Notes

- Each sub-task is one commit, except that 2.1 and 2.2 share one commit and the status files are committed only at the checkpoint.
- Waves below hold one task each, in order, because every sub-task is its own commit on the same branch and later sub-tasks edit files that earlier ones created.
- Execution can stop after Task 11 (sub-task 11.2): the page is then playable. Tasks 12 to 15 follow.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2"] },
    { "id": 4, "tasks": ["3.1"] },
    { "id": 5, "tasks": ["3.2"] },
    { "id": 6, "tasks": ["3.3"] },
    { "id": 7, "tasks": ["3.4"] },
    { "id": 8, "tasks": ["4.1"] },
    { "id": 9, "tasks": ["4.2"] },
    { "id": 10, "tasks": ["4.3"] },
    { "id": 11, "tasks": ["5.1"] },
    { "id": 12, "tasks": ["5.2"] },
    { "id": 13, "tasks": ["5.3"] },
    { "id": 14, "tasks": ["5.4"] },
    { "id": 15, "tasks": ["5.5"] },
    { "id": 16, "tasks": ["5.6"] },
    { "id": 17, "tasks": ["6.1"] },
    { "id": 18, "tasks": ["7.1"] },
    { "id": 19, "tasks": ["7.2"] },
    { "id": 20, "tasks": ["7.3"] },
    { "id": 21, "tasks": ["7.4"] },
    { "id": 22, "tasks": ["7.5"] },
    { "id": 23, "tasks": ["7.6"] },
    { "id": 24, "tasks": ["7.7"] },
    { "id": 25, "tasks": ["7.8"] },
    { "id": 26, "tasks": ["8.1"] },
    { "id": 27, "tasks": ["8.2"] },
    { "id": 28, "tasks": ["8.3"] },
    { "id": 29, "tasks": ["8.4"] },
    { "id": 30, "tasks": ["9.1"] },
    { "id": 31, "tasks": ["9.2"] },
    { "id": 32, "tasks": ["9.3"] },
    { "id": 33, "tasks": ["9.4"] },
    { "id": 34, "tasks": ["9.5"] },
    { "id": 35, "tasks": ["9.6"] },
    { "id": 36, "tasks": ["10.1"] },
    { "id": 37, "tasks": ["10.2"] },
    { "id": 38, "tasks": ["10.3"] },
    { "id": 39, "tasks": ["10.4"] },
    { "id": 40, "tasks": ["10.5"] },
    { "id": 41, "tasks": ["10.6"] },
    { "id": 42, "tasks": ["10.7"] },
    { "id": 43, "tasks": ["10.8"] },
    { "id": 44, "tasks": ["10.9"] },
    { "id": 45, "tasks": ["10.10"] },
    { "id": 46, "tasks": ["10.11"] },
    { "id": 47, "tasks": ["10.12"] },
    { "id": 48, "tasks": ["11.1"] },
    { "id": 49, "tasks": ["11.2"] },
    { "id": 50, "tasks": ["12.1"] },
    { "id": 51, "tasks": ["12.2"] },
    { "id": 52, "tasks": ["12.3"] },
    { "id": 53, "tasks": ["12.4"] },
    { "id": 54, "tasks": ["12.5"] },
    { "id": 55, "tasks": ["12.6"] },
    { "id": 56, "tasks": ["12.7"] },
    { "id": 57, "tasks": ["12.8"] },
    { "id": 58, "tasks": ["12.9"] },
    { "id": 59, "tasks": ["13.1"] },
    { "id": 60, "tasks": ["13.2"] },
    { "id": 61, "tasks": ["14.1"] },
    { "id": 62, "tasks": ["15.1"] },
    { "id": 63, "tasks": ["15.2"] },
    { "id": 64, "tasks": ["15.3"] }
  ]
}
```

# Implementation Plan: City Run

## Overview

Block D builds City Run in `apps/city-run/` from the kit's spec template: scaffold, map, hook check, driving logic, input, run logic, game and page, look, browser checks, speed, documents, checkpoint. A kit change (Task 13) is made only if Task 6.6 shows a real gap.

## Working rules

- Each sub-task ends with its own commit that holds the code and its tests together. Closely related sub-tasks of one parent may share a commit when the task says so. Sub-tasks of different parents never share a commit.
- Before each commit run `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit`, each as its own command. Then run `npm test` in `apps/city-run/`. The Default_Suite stays under 60 seconds.
- Do not change anything under `kit/engine/` (except Task 13, only if it applies). Report a missing engine feature instead.
- Commit subject format `Area: what changed`, at most 72 characters, body wrapped at 72 characters and saying why and how it was verified. Branch `wip/build` only. Stage by path. No attribution lines. Never push.
- Status marks in this file and in `tasks.meta.json` are committed only at checkpoints (Task 12). A spec amendment is one commit for all three documents.
- Logic reads no system clock. Time is passed in.
- Plan: 55 commits, up to 59 if Task 13 applies (the amendment commit and three more).

## Tasks

- [ ] 1. Scaffold
  - [ ] 1.1 Create `apps/city-run/` with `package.json` (scripts `dev`, `build`, `test`, `test:e2e`, `typecheck`), `tsconfig.json` (strict, alias `@kit`), `vite.config.ts` (relative base, alias), `vitest.config.ts`, `index.html` and a smoke test that imports `Engine` through `@kit/index.js` and loads a tiny map. Commit: `City Run: add project scaffold with engine alias`.
    - _Requirements: 6.10, 8.1, 10.5_
  - [ ] 1.2 Add `src/palette.ts` (map colours by kit style key, line styles, HUD colours) and a test that every colour matches `#rgb`, `#rrggbb` or `#rrggbbaa`, that every map key is a kit style key, and that every HUD text and background pair has contrast of at least 4.5 to 1. Commit: `City Run: add palette file with contrast test`.
    - _Requirements: 7.1, 7.5_
  - [ ] 1.3 Add the clock-isolation test: it reads every file under `src/` and fails when a file other than `frame-loop.ts` and `main.ts` uses `Date.now`, `new Date`, `performance.now` or `setTimeout`; and a test that no file under `src/`, `maps/` or `index.html` contains a name from a deny list kept in `tests/deny-list.ts` (the list is made of generic words the reviewer gives; the first version is empty and the reviewer fills it). Commit: `City Run: add clock and name checks`.
    - _Requirements: 7.6, 10.6_

- [ ] 2. Map
  - [ ] 2.1 Add `src/city-layout.ts` (nodes and roads of the grid with a ring road, main and side kinds, two one-way streets) and a test that ids are unique, every road joins existing nodes and the node count and road kinds are as designed. Commit: `City Run: add town road layout`.
    - _Requirements: 1.3, 1.4_
  - [ ] 2.2 Add places (14 or more, at least 4 categories, start place `depot`), blocked areas (lake of kind `water`, ridge of kind `mountain`) and props (`building` and `house` with `blockHeight`, `tree`) to the layout, with tests on counts, categories and that each place is within 15 world units of a road (`snapToRoad`). Commit: `City Run: add places, areas and props to layout`.
    - _Requirements: 1.3, 1.4, 1.5_
  - [ ] 2.3 Add `src/map-builder.ts` (`buildMap(layout, palette)`) with tests: `loadMap` accepts the result, the style comes from the palette, and a fast-check round trip `JSON.stringify` then `loadMap` gives the same map. Commit: `City Run: add map builder with round-trip test`.
    - _Requirements: 1.7, 1.9, 7.2_
  - [ ] 2.4 Add a test with the real engine on the built map: the lake cuts at least one street, `getBlockedRoads` is not empty, and `setDestination` from `depot` returns a `Route` for every other place. Fix the layout in the same commit if a place is not reachable. Commit: `City Run: check every place is reachable`.
    - _Requirements: 1.4, 1.6_
  - [ ] 2.5 Add `scripts/make-map.ts` and write `maps/city.map.json`, with a test that fails when the file differs from the builder output. Save the file through the editor so the Kit_Hooks can fire (see Task 3). Commit: `City Run: add generated city map file`.
    - _Requirements: 1.1, 1.8_
  - [ ] 2.6 Add `src/load-city.ts` that loads the bundled text (`?raw` import) into an `Engine` and returns the first error message in plain words. Tests: success, a broken text gives a message and no half-loaded map, a failed second load keeps the first map. Commit: `City Run: load bundled city map with plain errors`.
    - _Requirements: 1.1, 1.2_

- [ ] 3. Kit hooks check
  - [ ] 3.1 Save `maps/city.map.json` in the editor and finish one spec task; record in `apps/city-run/docs/hook-log.md` for each Kit_Hook: fired or not, working folder, output, failure. If a hook did not fire, run its command by hand from `kit/` and record that output as manual. Add a test that the log file has an entry for each of the two hooks. Commit: `City Run: record kit hook results`.
    - _Requirements: 10.7_

- [ ] 4. Driving logic
  - [ ] 4.1 Add `src/input/controls.ts` (`Controls`, `NO_CONTROLS`, `mergeControls`) with a property test that a merged field is on exactly when one source has it on. Commit: `City Run: add controls type and merge`.
    - _Requirements: 3.6_
  - [ ] 4.2 Add `src/driving/car.ts` (`stepCar`: throttle, brake, reverse, coasting, speed limits). Tests: examples for each rule and a property that speed stays in range and values stay finite for steps of 0 to 100 ms. Commit: `City Run: add car speed model`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.9_
  - [ ] 4.3 Add steering to `stepCar` (turn rate scaled by speed, no turn at rest). Tests: examples and a property that speed 0 leaves the heading unchanged. Commit: `City Run: add steering to car model`.
    - _Requirements: 2.5, 2.6_
  - [ ] 4.4 Add `src/driving/surface.ts` and the off-road cap in `stepCar`. Tests: a point on a road centre is on-road, a point farther than half the width is off-road, and the cap holds in a property. Commit: `City Run: slow the car off the road`.
    - _Requirements: 2.7_
  - [ ] 4.5 Add `src/driving/blocked.ts` (`pointInPolygon`, `insideBlockedArea`, `mapExtent`) with unit tests on a square, a concave polygon and edge points. Commit: `City Run: add blocked area and extent tests`.
    - _Requirements: 2.8_
  - [ ] 4.6 Add `src/driving/world-step.ts` (`driveStep`) that keeps the car out of blocked areas and inside the extent. Property test on the city map: from a start outside every area, random controls never put the car inside one. Commit: `City Run: keep the car out of blocked areas`.
    - _Requirements: 2.8, 2.10_
  - [ ] 4.7 Add `src/driving/stepper.ts` (`FixedStepper`, clamp 100 ms, 1/60 s steps). Property test: no step above 1/60 s and the steps plus the carry equal the clamped frame time. Commit: `City Run: add fixed-step accumulator`.
    - _Requirements: 2.11, 2.12_
  - [ ] 4.8 Add `src/driving/odometer.ts`. Property test: distance equals the sum of the step displacements. Commit: `City Run: add distance meter`.
    - _Requirements: 2.13_

- [ ] 5. Input
  - [ ] 5.1 Add `src/input/keyboard.ts` (`KeyboardState`, key table for arrows, WASD and Space). Tests: each key, two keys together, key up, blur clears all. Commit: `City Run: add keyboard state`.
    - _Requirements: 3.1, 3.2_
  - [ ] 5.2 Add `bindKeyboard` (listeners on an event target, prevent default only for driving keys while an `isActive` function says so, ignore driving keys while the map overlay is open). Test with a stub event target. Commit: `City Run: bind keyboard to the page`.
    - _Requirements: 3.2, 3.3, 3.7_
  - [ ] 5.3 Add `src/input/touch.ts` (`TouchState` with press, release by pointer id, cancel). Tests: two pointers on two buttons, release of one, cancel. Commit: `City Run: add touch control state`.
    - _Requirements: 3.5_
  - [ ] 5.4 Add `bindTouchControls` and the touch button markup builder (four buttons labelled "Left", "Right", "Gas", "Brake", accessible names, 44 px minimum size in the style rules). Test with stub elements and a test that the style text sets a minimum of 44 px. Commit: `City Run: add on-screen touch buttons`.
    - _Requirements: 3.4, 3.5, 3.8_

- [ ] 6. Run logic
  - [ ] 6.1 Add `src/run/rng.ts` (mulberry32 seeded generator). Tests: same seed same sequence, values in [0, 1). Commit: `City Run: add seeded random generator`.
    - _Requirements: 4.3_
  - [ ] 6.2 Add `src/run/picker.ts` (`pickDestination`). Property tests: never the previous place, at least the minimum distance, `canReach` is honoured, same seed same pick; an example with no reachable place. Commit: `City Run: add destination picker`.
    - _Requirements: 4.2, 4.3, 4.10_
  - [ ] 6.3 Add `src/run/run-state.ts` (`RunState` with `start`, `tick`, `pause`, `resume`, `arrive`). Property test: elapsed equals the sum of ticks while `driving`; `paused`, `ready` and `arrived` add nothing. Commit: `City Run: add run state and timer`.
    - _Requirements: 4.4, 4.6, 6.4_
  - [ ] 6.4 Add `src/run/score.ts` (`parMs`, `score`). Property tests: monotone, whole number from 0 to 1000, elapsed 0 safe. Commit: `City Run: add score calculation`.
    - _Requirements: 4.8, 4.9_
  - [ ] 6.5 Add `src/format.ts` (`formatTime`, `formatDistance`, `formatSpeed`). Tests with examples and a property that `formatTime` never gives a negative or NaN text. Commit: `City Run: add time and distance text`.
    - _Requirements: 4.5, 5.1_
  - [ ] 6.6 Add `src/run/reroute-detector.ts` (`routeSignature`, `RerouteDetector`). Tests with the real engine on the city map: driving along the route by stepping positions never reports a reroute; moving to another street and passing the engine delay reports exactly one; a new destination reports none. If the signature cannot tell the replaced route from the same one, stop and apply Task 13. Commit: `City Run: detect rerouting from the route`.
    - _Requirements: 5.3, 5.4, 5.6, 11.1_

- [ ] 7. Game loop and page
  - [ ] 7.1 Add `src/autopilot.ts` (`autopilotControls(car, remainingRoute)` with a look-ahead of 25 world units). Tests: heading error gives steer left or right, no remaining route gives no controls. Commit: `City Run: add autopilot for tests`.
    - _Requirements: 5.7_
  - [ ] 7.2 Add `src/game.ts` with start, frame, `feedPosition` each frame, arrival and result. Test in Node with the real engine: the autopilot drives from `depot` to a first destination, the run ends `arrived` and the result is shown. Commit: `City Run: add game core with arrival`.
    - _Requirements: 2.13, 2.14, 4.1, 4.5, 4.6_
  - [ ] 7.3 Add the all-places property test for the autopilot: from `depot` it arrives at every place within 300 s of game time. Fix the game or the layout if one fails. Commit: `City Run: check autopilot reaches every place`.
    - _Requirements: 1.6, 5.7_
  - [ ] 7.4 Add the next-run path in `Game` (new destination, elapsed 0, distance 0) and the no-way path (try another place, message when none). Tests with the real engine and with a layout that has an isolated place. Commit: `City Run: add next run and no-way handling`.
    - _Requirements: 4.7, 4.10_
  - [ ] 7.5 Add `Game.chooseDestination(selection)` and `setOverlayOpen` (pause, resume, new run on a manual pick). Tests: place and point selections, a no-way selection keeps the old run, pause stops the timer and the car. Commit: `City Run: add manual destination and pause`.
    - _Requirements: 6.4, 6.6_
  - [ ] 7.6 Add `src/frame-loop.ts` with injected `requestFrame` and `now`, and a test with a fake scheduler: the first frame passes time step 0, a long gap is passed on and clamped by the stepper, `stop` cancels the pending frame. Commit: `City Run: add frame loop with injected clock`.
    - _Requirements: 2.11, 2.12_
  - [ ] 7.7 Add the page: `index.html` landmarks (`lang`, title, main view, HUD, controls), `src/styles.css` (375 px and 1280 px layouts, focus outlines, Touch_Controls shown on narrow or coarse-pointer screens) and a test that parses `index.html` for the required ids, landmarks, `lang` and title. Commit: `City Run: add page layout and styles`.
    - _Requirements: 8.4, 8.5, 9.2, 9.5_
  - [ ] 7.8 Add `src/ui/hud.ts` (guidance sentence, distance left, timer, speed, destination name, message area, two live regions) with tests on a stub DOM: a sentence change updates the live region once, messages expire after 4 s of game time. Commit: `City Run: add HUD`.
    - _Requirements: 4.12, 5.1, 5.2, 5.3, 5.5_
  - [ ] 7.9 Add `src/ui/result-panel.ts` (time, distance, score, "Next run" button, focus moves to the button, Enter works). Tests on a stub DOM. Commit: `City Run: add result panel`.
    - _Requirements: 4.5, 4.7, 9.1_
  - [ ] 7.10 Add `src/views.ts` (mount bookkeeping for the three views, resize calls, `ViewError` to HUD, `onNotice` to HUD, Full_Map mounted on open and destroyed on close) and tests with fake mount functions: one mount for tilted and minimap, a mount and a destroy per overlay open and close, an error shows a message and does not stop the others, resize reaches every handle. Commit: `City Run: add view mounting`.
    - _Requirements: 6.1, 6.2, 6.7, 6.8, 6.9, 6.10, 8.6_
  - [ ] 7.11 Add `src/ui/map-overlay.ts` (open on M or button, close on Escape or button, focus moves in and returns, focus kept inside while open) with tests on a stub DOM. Commit: `City Run: add map overlay with focus handling`.
    - _Requirements: 6.3, 6.5, 9.1, 9.3_
  - [ ] 7.12 Add `src/ui/help.ts` (driving keys and map key text) and `src/main.ts` (the only place that reads the real clock and the DOM; builds the Game, views, controls, loop). Test `main` wiring through a `createPage(deps)` function with fakes, like the kit demo. Commit: `City Run: wire the page together`.
    - _Requirements: 6.1, 6.2, 8.2, 9.4_

- [ ] 8. Look
  - [ ] 8.1 Add `src/theme.ts` (HUD colours from the palette as CSS custom properties) and use them in `styles.css`. Test: every `var(--...)` name in `styles.css` is set by `theme.ts`, and no hex colour is written in `styles.css`. Commit: `City Run: set page colours from the palette`.
    - _Requirements: 7.1, 7.3_
  - [ ] 8.2 Tune the look: tilt angle, minimap size by window width, road and building colours in the palette; add a test that the palette keeps the contrast rule and the map style keys. The change touches `palette.ts`, `styles.css` and the regenerated map file. Commit: `City Run: set the look of the town and the page`.
    - _Requirements: 7.1, 7.2, 7.5_

- [ ] 9. Browser checks
  - [ ] 9.1 Add `playwright.config.ts` (Chromium, `vite build` then `vite preview` on port 4174, desktop and phone projects) and `e2e/load.spec.ts`: the page loads, shows the destination name, no console error, canvases have a size. Commit: `City Run: add browser check setup and load check`.
    - _Requirements: 8.1, 10.3_
  - [ ] 9.2 Add `src/test-probe.ts` (`window.__cityRun` only with `?test`: phase, elapsed, reroute count, car, `setAutopilot`, `nudgeOffRoute`) and a Node test that without the query nothing is set. Commit: `City Run: add test probe behind query`.
    - _Requirements: 10.3_
  - [ ] 9.3 Add `e2e/run-desktop.spec.ts`: at 1280 by 800, give the destination, autopilot along the route, nudge off the route, see the reroute message and the reroute count rise, arrive, see the result with time, distance and score. Commit: `City Run: check a full run on desktop`.
    - _Requirements: 5.3, 10.3_
  - [ ] 9.4 Add `e2e/drive-keys.spec.ts`: a held ArrowUp key moves the car, the HUD speed rises, release slows it, arrow keys do not scroll the page. Commit: `City Run: check driving with the keyboard`.
    - _Requirements: 2.1, 3.1, 3.7_
  - [ ] 9.5 Add `e2e/run-phone.spec.ts`: at 375 by 667 with touch, press the Gas button and see the car move, then play one full run with the autopilot as in 9.3. Commit: `City Run: check a full run on a phone size`.
    - _Requirements: 3.4, 3.5, 8.4, 10.3_
  - [ ] 9.6 Add `e2e/map-keyboard.spec.ts`: open the overlay with M, move to a place and select it with the keyboard, the run restarts with the new destination, Escape on a fresh open returns the focus. Commit: `City Run: check the map overlay with the keyboard`.
    - _Requirements: 6.3, 6.5, 6.6, 9.1, 9.3, 10.4_
  - [ ] 9.7 Add `e2e/layout.spec.ts`: at 375 wide the page has no horizontal scroll and the main view, minimap, HUD and touch buttons are inside the window; at 1280 the three views and the HUD are visible. Commit: `City Run: check page layout at two sizes`.
    - _Requirements: 8.4, 8.5, 10.4_
  - [ ] 9.8 Add `e2e/no-network.spec.ts`: after load, play ten seconds and count requests; none are made. Commit: `City Run: check no network after load`.
    - _Requirements: 8.2, 8.3, 10.4_

- [ ] 10. Speed
  - [ ] 10.1 Add `e2e/frame-time.spec.ts`: ten seconds of autopilot driving at each window size, record median and 95th percentile frame time from `requestAnimationFrame` gaps, write them to `test-results/frame-time.json` and print them. No threshold. Commit: `City Run: measure frame time of the page`.
    - _Requirements: 10.8_
  - [ ] 10.2 Add `scripts/route-time.ts` that loads the city map and times 200 `setDestination` calls between places, prints median and maximum, plus a test that the script's pure summary function is right. Commit: `City Run: measure route time on the city map`.
    - _Requirements: 10.8_

- [ ] 11. Documents
  - [ ] 11.1 Add `apps/city-run/README.md`: how to run, build, test, the controls, the `?test` query, how the map was made (script), the hook result summary and a link to the template notes. Add a test that every npm script named in the README exists in `package.json`. Commit: `City Run: add README`.
    - _Requirements: 10.7_

- [ ] 12. Checkpoint
  - [ ] 12.1 Run `npm --prefix kit/engine run test`, `npm run test:kit` in `kit/`, `npm test` in `apps/city-run/` and `npm run test:e2e`, each on its own, with times. Rerun `scripts/route-time.ts` and the frame-time check. Search the repository for existing game and product names (reviewer's list) and for network calls. Fill the "Template feedback" section of `design.md` with what happened during the build and run the hook check of Task 3 again, appending to `docs/hook-log.md`. Commit: `City Run: update hook log and template notes`.
    - _Requirements: 10.1, 10.2, 10.3, 10.7, 10.8, 10.9_
  - [ ] 12.2 Mark the finished tasks in `tasks.md` and `tasks.meta.json` and commit them together. Commit: `Specs: mark city-run tasks done`.
  - [ ] 12.3 Report: real `git status` output, the commit list, test results with times, measured speeds (frame time, route time), what is not done or not verified, which maps were made how, and every Kit_Change. Do not report credit figures. Stop and wait for the reviewer.

- [ ] 13. Kit change (only if Task 6.6 shows the gap)
  - [ ] 13.1 Write the spec amendment: Requirements 5 and 11, design "Kit changes" and this task list, in one commit for all three documents. Commit: `Specs: amend city-run for engine reroute count`.
    - _Requirements: 11.1, 11.2_
  - [ ] 13.2 Add `getRerouteCount()` to `kit/engine/src/engine.ts` with tests in the engine suite (count rises by one per reroute, not on the route, reset by a new destination or map) and the entry in `kit/engine/docs/api.md`. No existing engine test changes. Commit: `Engine: add reroute count`.
    - _Requirements: 11.1, 11.3_
  - [ ] 13.3 Add the method to `kit/.kiro/steering/engine-api.md` and run the steering facts test. Commit: `Kit: add reroute count to engine steering`.
    - _Requirements: 11.1, 11.4_
  - [ ] 13.4 Switch the Reroute_Detector to the new method, with its tests. Commit: `City Run: use engine reroute count`.
    - _Requirements: 11.1_

## Notes

- Each sub-task is one commit, except that the status files are committed only at the checkpoint.
- Waves below hold one task each because every sub-task is its own commit on the same branch and later sub-tasks edit files that earlier ones created.
- Task 13 is conditional and is left out of the waves until the amendment (13.1) adds it.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2"] },
    { "id": 5, "tasks": ["2.3"] },
    { "id": 6, "tasks": ["2.4"] },
    { "id": 7, "tasks": ["2.5"] },
    { "id": 8, "tasks": ["2.6"] },
    { "id": 9, "tasks": ["3.1"] },
    { "id": 10, "tasks": ["4.1"] },
    { "id": 11, "tasks": ["4.2"] },
    { "id": 12, "tasks": ["4.3"] },
    { "id": 13, "tasks": ["4.4"] },
    { "id": 14, "tasks": ["4.5"] },
    { "id": 15, "tasks": ["4.6"] },
    { "id": 16, "tasks": ["4.7"] },
    { "id": 17, "tasks": ["4.8"] },
    { "id": 18, "tasks": ["5.1"] },
    { "id": 19, "tasks": ["5.2"] },
    { "id": 20, "tasks": ["5.3"] },
    { "id": 21, "tasks": ["5.4"] },
    { "id": 22, "tasks": ["6.1"] },
    { "id": 23, "tasks": ["6.2"] },
    { "id": 24, "tasks": ["6.3"] },
    { "id": 25, "tasks": ["6.4"] },
    { "id": 26, "tasks": ["6.5"] },
    { "id": 27, "tasks": ["6.6"] },
    { "id": 28, "tasks": ["7.1"] },
    { "id": 29, "tasks": ["7.2"] },
    { "id": 30, "tasks": ["7.3"] },
    { "id": 31, "tasks": ["7.4"] },
    { "id": 32, "tasks": ["7.5"] },
    { "id": 33, "tasks": ["7.6"] },
    { "id": 34, "tasks": ["7.7"] },
    { "id": 35, "tasks": ["7.8"] },
    { "id": 36, "tasks": ["7.9"] },
    { "id": 37, "tasks": ["7.10"] },
    { "id": 38, "tasks": ["7.11"] },
    { "id": 39, "tasks": ["7.12"] },
    { "id": 40, "tasks": ["8.1"] },
    { "id": 41, "tasks": ["8.2"] },
    { "id": 42, "tasks": ["9.1"] },
    { "id": 43, "tasks": ["9.2"] },
    { "id": 44, "tasks": ["9.3"] },
    { "id": 45, "tasks": ["9.4"] },
    { "id": 46, "tasks": ["9.5"] },
    { "id": 47, "tasks": ["9.6"] },
    { "id": 48, "tasks": ["9.7"] },
    { "id": 49, "tasks": ["9.8"] },
    { "id": 50, "tasks": ["10.1"] },
    { "id": 51, "tasks": ["10.2"] },
    { "id": 52, "tasks": ["11.1"] },
    { "id": 53, "tasks": ["12.1"] },
    { "id": 54, "tasks": ["12.2"] },
    { "id": 55, "tasks": ["12.3"] }
  ]
}
```

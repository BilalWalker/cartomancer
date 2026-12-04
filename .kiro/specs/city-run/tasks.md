# Implementation Plan: City Run

## Overview

Block D builds City Run in `apps/city-run/` from the kit's spec template. Kit work comes first: Task 1 fixes the kit's spec template, Task 2 adds `Engine.getRerouteCount()` (K1), Task 3 adds the `playerMarker` option with the vehicle shape to the views (K2). Then the City Run tasks: scaffold (4), map (5), hook check (6), driving (7), input (8), run logic (9), game and page (10) and look (11), browser checks (12), speed (13), README (14), checkpoint (15).

**Stop point: Task 11, "Look", is the last task of the page-playable block.** After Task 11 the page can be opened and played by hand: drive with keys or touch buttons, see the three views with the vehicle marker, get a destination, reroute and arrive. Execution can stop right after Task 11 (its last sub-task is 11.2). Tasks 12 to 15 (Playwright checks, speed, README, checkpoint) come after it.

**Task 16, "Review fixes", is done before Tasks 12 to 15.** It sits in the file between Task 11 and Task 12 and its number is out of order on purpose. It repairs two slow tests and one unstable test, makes the kit changes K3 (views wait on a zero-size canvas) and K4 (guidance sentence capital and `distanceUnitLabel`), fixes the Result_Panel, adds the voice layer, fixes the page layout, and adds the kit README on hooks (Requirements 13 to 20). The dependency graph runs 16.1 to 16.8 in order, then 12.x to 15.x.

## Working rules

- Each sub-task ends with its own commit that holds the code and its tests together. Closely related sub-tasks of one parent may share a commit when the task says so. Sub-tasks of different parents never share a commit.
- Before each commit run `npm --prefix kit/engine run test` and, in `kit/`, `npm run test:kit`, each as its own command. From Task 4 on, also run `npm test` in `apps/city-run/`. The Default_Suite stays under 60 seconds.
- Edits outside `apps/city-run/` are allowed only in Tasks 1 to 3 and in Task 16: Task 1 changes `kit/.kiro/templates/new-application/` and `kit/scripts/template.test.ts`; Tasks 2 and 3 change `kit/engine/`, `kit/engine/docs/` and `kit/.kiro/steering/` (K1 and K2). No existing engine test changes in Tasks 1 to 3. Task 16 changes two engine tests for speed and stability (16.1, 16.2: test-speed and stability changes, not weakening), `kit/engine/`, its docs and the steering for K3 and K4 (16.3, 16.4, with the named existing tests changed deliberately), and `kit/README.md` with a test in `kit/scripts` (16.8). From Task 4 on, outside Task 16, do not change anything under `kit/`; report a missing engine feature instead.
- Commit subject format `Area: what changed`, at most 72 characters, body wrapped at 72 characters and saying why and how it was verified. Branch `wip/build` only. Stage by path. No attribution lines. Never push.
- Status marks in this file and in `tasks.meta.json` are committed only at checkpoints (Task 15). A spec amendment is one commit for all three documents.
- Logic reads no system clock. Time is passed in.
- Plan: 71 commits (7 for kit work in Tasks 1 to 3, 56 for City Run in Tasks 4 to 15, 8 for Task 16), not counting spec amendments. Task 16 and Tasks 12 to 15 together are 22 commits.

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

- [x] 16. Review fixes
  - [x] 16.1 Time `kit/engine/tests/route-follower-looping.test.ts` (Property 15) and `apps/city-run/tests/world-step.test.ts` (Property 6) alone and note the times (each about 4 s today and a timeout at 5 s on a busy machine). Make each run in under 1 s alone, by smaller generated cases or less work per case. Do not raise any timeout, keep `numRuns` at 100 or more and keep every assertion. The engine test edit is a test-speed change, not a weakening; say so in the commit body and the report. Commit: `Tests: speed up two slow property tests`.
    - _Requirements: 13.1, 13.2, 13.3, 13.4_
  - [x] 16.2 Find the cause of the Property 20 failure in `kit/engine/tests/guidance-turn.test.ts` (failed twice in 12 busy runs, 85 ms, not a timeout). First capture the failure message: add a temporary test file (not committed) that runs the property over many fast-check seeds with `fc.assert(..., { seed })` in a loop, run it, and keep the seed and message. If the three coverage assertions after `fc.assert` can fail by chance, replace them with fixed examples that cover each case with certainty and keep the property and its `numRuns`. If the cause is another, fix that cause. Delete the temporary file. Commit: `Engine tests: make guidance turn coverage certain`.
    - _Requirements: 14.1, 14.2, 14.3, 14.4_
  - [x] 16.3 Kit change K3: a mount on a Zero_Size_Canvas waits without an error and starts drawing when the size becomes usable (resize observer or the next frame reading the size); a non-zero size outside 1 to 16384 still gives the `ViewError`. Read `kit/engine/src/views/mount.ts` first. Tests with the fake services (zero size at mount then a usable size; each mount function; a property over sizes). The existing test that expects a `ViewError` for CSS size 0 is changed deliberately to expect the wait: that is a behaviour change decided by the reviewer, and the report names the test. Update `kit/engine/docs/views-api.md` and the steering `engine-api.md` where it lists mount errors; run `npm run test:kit`. Commit: `Views: wait on zero-size canvas instead of failing`.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 11.10_
  - [x] 16.4 Kit change K4: `distanceUnitLabel` in `EngineOptions` (default none, validated 1 to 8 characters, `EngineError` naming the option otherwise), used in `toSentence` and `Engine.getGuidanceSentence` ("Turn right in 92 m"), and every guidance sentence starts with a capital letter, also by default. Read `kit/engine/src/guidance-text.ts` first. Tests: property on sentence form with and without the label, examples, invalid option. Existing tests that assert a lowercase start change deliberately and only there; name them in the report. Update `kit/engine/docs/api.md` and the steering `engine-api.md`; run `npm run test:kit`. Commit: `Engine: capitalise guidance sentence, add unit label option`.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.6, 11.10_
  - [x] 16.5 Result_Panel re-arm: after a failed next run the panel arms itself again, keeps the failure message and the focus on "Next run", and a later press or Enter tries again. Tests on a stub DOM and in `Game` with a layout that has no reachable place, then a reachable one. Commit: `City Run: re-arm Next run after a failed next run`.
    - _Requirements: 16.1, 16.2, 16.3_
  - [x] 16.6 Add `src/voice.ts` (run start, reroute notice, no way, arrival, result title, next-run failure, map load error, view error and notice wrappers, help texts) in a dry, friendly dispatcher voice, for example "No way through. The lake disagrees." Move every player-facing application sentence there (HUD, result panel, load error path, views wrapper, help module); the engine's guidance sentence stays plain. Set `distanceUnitLabel: "m"` where the Engine is made. Tests: each function returns non-empty text, includes the key fact (a property over generated destination names), no line is longer than 100 characters, and no other `src` file hard-codes a voice sentence (for example the reroute notice constant comes from `voice.ts`). Update deliberately the existing tests that assert old texts and name them in the report: `hud.test.ts`, `help.test.ts`, `load-city.test.ts`, `game-next-run.test.ts`, the result panel test, the views test, and any test that asserts a guidance sentence in lowercase or without "m". Commit: `City Run: add voice layer for player-facing text`.
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 17.5_
  - [x] 16.7 Layout: on desktop the main view fills the window height; at 375 px the Driving_Buttons sit over the bottom of the main view, "Left" and "Right" on the left, "Gas" and "Brake" on the right, each at least 56 px (the 44 px minimum in `TOUCH_CONTROLS_CSS` becomes 56 and the test that asserts 44 changes with it, named in the report). WHILE `(pointer: coarse)`, the help text reads "Hold Left and Right to steer, Gas to speed up, Brake to slow down. Tap Map to choose a destination." from `voice.ts`; keyboard wording stays for fine pointers. Keep Tab order and accessible names. Tests: `layout-css.test.ts` and the touch controls test for sizes, grouping and media rules, the help test for both wordings. Commit: `City Run: place driving buttons over the view, fill height`.
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 3.4_
  - [x] 16.8 Extend or create `kit/README.md`: the Kit_Hooks fire when `kit/` is the workspace folder; how to run both by hand from another folder, with the commands from `apps/city-run/docs/hook-log.md` (the `cmd /c "npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts < input.json"` form and `node scripts/hooks/after-task.ts` from `kit/`) and an example for a map in `apps/city-run/`. Add a test in `kit/scripts` that the README names `check-map-file`, `kit-tests-after-task` and "workspace folder". If the README exists, check what its tests cover and do not weaken them. Run `npm run test:kit`. Commit: `Kit: explain hooks and how to run them by hand`.
    - _Requirements: 20.1, 20.2, 20.3, 20.4_

- [x] 12. Browser checks
  - [x] 12.1 Add `playwright.config.ts` (Chromium, `vite build` then `vite preview` on port 4174, desktop and phone projects) and `e2e/load.spec.ts`: the page loads, shows the destination name, no console error, canvases have a size. Commit: `City Run: add browser check setup and load check`.
    - _Requirements: 8.1, 10.3_
  - [x] 12.2 Add `src/test-probe.ts` (`window.__cityRun` only with `?test`: phase, elapsed, reroute count from `Engine.getRerouteCount()`, car position, heading and speed, `setAutopilot`, `nudgeOffRoute`) and a Node test that without the query nothing is set. Commit: `City Run: add test probe behind query`.
    - _Requirements: 10.3, 10.10, 10.11_
  - [x] 12.3 Add `e2e/run-desktop.spec.ts`: at 1280 by 800, give the destination, autopilot along the route, nudge off the route, see the reroute message and the reroute count rise, arrive, see the result with time, distance and score. Commit: `City Run: check a full run on desktop`.
    - _Requirements: 5.3, 10.3_
  - [x] 12.4 Add `e2e/drive-keys.spec.ts` as its own spec with no autopilot: at 1280 by 800 with `?test`, hold the real keys with `page.keyboard.down("ArrowUp")` and `page.keyboard.down("ArrowLeft")`, and read the Car state from the Test_Probe before and after: the position changed and the heading changed. Release the keys, the speed falls. Arrow keys do not scroll the page. Commit: `City Run: check driving and turning with real keys`.
    - _Requirements: 2.1, 2.5, 3.1, 3.7, 10.10_
  - [x] 12.5 Add `e2e/run-phone.spec.ts`: at 375 by 667 with touch, play one full run with the autopilot as in 12.3. Commit: `City Run: check a full run on a phone size`.
    - _Requirements: 8.4, 10.3_
  - [x] 12.6 Add `e2e/press-gas.spec.ts` as its own spec with no autopilot: at 375 by 667 with `?test`, press the on-screen "Gas" button with a real pointer press in a `hasTouch` context (`page.touchscreen` or real pointer events through `page.mouse` on the button's centre: pointer down, hold, read the Car state from the Test_Probe, release): the position changed and the speed went up. No autopilot, and the spec stays separate from the layout check. Commit: `City Run: check the on-screen gas button with a real press`.
    - _Requirements: 3.4, 3.5, 10.11_
  - [x] 12.7 Add `e2e/map-keyboard.spec.ts`: open the overlay with M, move to a place and select it with the keyboard, the run restarts with the new destination, Escape on a fresh open returns the focus. Commit: `City Run: check the map overlay with the keyboard`.
    - _Requirements: 6.3, 6.5, 6.6, 9.1, 9.3, 10.4_
  - [x] 12.8 Add `e2e/layout.spec.ts`: at 375 wide the page has no horizontal scroll and the main view, minimap, HUD and touch buttons are inside the window; the four buttons lie over the bottom of the main view, "Left" and "Right" on the left half and "Gas" and "Brake" on the right half, each at least 56 by 56 px; at 1280 the three views and the HUD are visible and the main view height fills the window (no empty space below it). Commit: `City Run: check page layout at two sizes`.
    - _Requirements: 8.4, 8.5, 10.4_
  - [x] 12.9 Add `e2e/no-network.spec.ts`: after load, play ten seconds and count requests; none are made. Commit: `City Run: check no network after load`.
    - _Requirements: 8.2, 8.3, 10.4_

- [x] 13. Speed
  - [x] 13.1 Add `e2e/frame-time.spec.ts`: ten seconds of autopilot driving at each window size, record median and 95th percentile frame time from `requestAnimationFrame` gaps, write them to `test-results/frame-time.json` and print them. No threshold. Commit: `City Run: measure frame time of the page`.
    - _Requirements: 10.8_
  - [x] 13.2 Add `scripts/route-time.ts` that loads the city map and times 200 `setDestination` calls between places, prints median and maximum, plus a test that the script's pure summary function is right. Commit: `City Run: measure route time on the city map`.
    - _Requirements: 10.8_

- [x] 14. Documents
  - [x] 14.1 Add `apps/city-run/README.md`: how to run, build, test, the controls, the `?test` query, how the map was made (script), the hook result summary and a link to the template notes. Add a test that every npm script named in the README exists in `package.json`. Commit: `City Run: add README`.
    - _Requirements: 10.7_

- [x] 15. Checkpoint
  - [x] 15.1 Run `npm --prefix kit/engine run test`, `npm run test:kit` in `kit/`, `npm test` in `apps/city-run/` and `npm run test:e2e`, each on its own, with times. Rerun `scripts/route-time.ts` and the frame-time check. Search the repository for existing game and product names (reviewer's list, kept outside the repository) and for network calls. Fill in the "Template feedback" section of `design.md` with what happened during the build and run the hook check of Task 6 again, appending to `docs/hook-log.md`. Report the hook README finding (the hooks fire when `kit/` is the workspace folder, and the by-hand commands in `kit/README.md`) and list the kit changes K1 to K4 with the existing tests changed for K3 and K4 and the two test edits of 16.1 and 16.2. Commit: `City Run: update hook log and template notes`.
    - _Requirements: 10.1, 10.2, 10.3, 10.7, 10.8, 10.9_
  - [x] 15.2 Mark the finished tasks in `tasks.md` and `tasks.meta.json` and commit them together. Commit: `Specs: mark city-run tasks done`.
  - [x] 15.3 Report: real `git status` output, the commit list, test results with times, measured speeds (frame time, route time), what is not done or not verified, which maps were made how, and every Kit_Change (K1, K2, K3, K4), the template fix and the Task 16 test edits. Do not report credit figures. Stop and wait for the reviewer.
    - _Requirements: 11.9_

- [ ] 17. Look round (2026-12-04, branch `ui-polish`)

  From a look at the live page at 1280 by 800 and 375 by 812 (design.md, "Look round"). Each sub-task is one commit with its code, its tests and its tick here; its entry is filled in then: what the player saw, the cause, what changed, what was verified with numbers, and what was not.

  - [x] 17.1 HUD above the view on a small screen, guidance as the headline, labelled figures, a message row that keeps its height. What the player saw (live page): at 375 by 812 the next turn sat under the view and under the thumbs, so the driver looked away from the road to read it; the HUD was five lines of one weight, two with no label ("0:05.3", "0 m/s"); when the start line went after 4 seconds, the Map button and the help panel jumped 22 pixels; after arriving the HUD still showed "24 m/s" and "Distance left: 0 m". Cause: `#hud` followed the view in a plain block flow, `Hud.update` wrote the bare time and speed, and `#hud-message` was one line high for a text of two lines. What changed: `src/styles.css`: under 1024 pixels `#game` is a grid with the areas title, hud, view, controls, help (the DOM order is the same, no CSS `order`); `#hud` is a two-column grid with a 6 pixel bar in the route colour, the guidance sentence as a 20 pixel bold headline, the four figures two by two in tabular digits, and a message row of two lines. `src/voice.ts`: new `hudTime` and `hudSpeed`. `src/ui/hud.ts` `Hud.update`: writes the two labelled figures, and writes no distance left and no speed when the phase is `arrived`. `src/palette.ts`: `hud.thread` (the value of the route line) and `hud.hairline`. Verified: `npm test` 614 passed (608 before, 6 new), `tsc --noEmit` clean, 30 browser checks passed (layout at both sizes, both full runs, no sideways scroll among them); looked at in Chromium at 1280 by 800 (no page scroll, view to the window bottom) and 375 by 812 (HUD, view, minimap and the four driving buttons on the first screen; the page scrolls 17 pixels for the help). Not verified: a real phone; the jump was not measured again in pixels, the fixed row height is checked in the style sheet only. Existing test changed: `tests/hud.test.ts` "writes everything on the first update" expected "0:12.3" and "7 m/s" and now expects "Time: 0:12.3" and "Speed: 7 m/s", because the figures carry labels. "Speed: " is not in `VOICE_PHRASES`: the source scan is not case-exact and the id key `hudSpeed: "` would match it. Commits: this commit. Tests: `tests/hud.test.ts`, `tests/layout-css.test.ts`, `tests/look.test.ts`, `tests/voice.test.ts`.
    - _Requirements: 4.12, 5.1, 5.3, 10.4, 18.1, 18.2, 19.2_
  - [x] 17.2 Result card: place name as headline, score with its scale and a bar, two next steps, view dimmed, driving buttons not shown under it. What the player saw (live page): arrival was a small box of centred text; the title was two sentences that wrapped in mid-phrase; "Score: 796" had no scale, so nobody knew whether that was good; on a phone the box covered the minimap and sat on the driving buttons, which were still shown. Cause: `#result` was five centred lines with one button, the whole title was written into one element, and nothing hid `#touch-controls-slot` while the panel showed. What changed: `index.html`: `#result` gets `#result-kicker`, `#result-line`, `#result-scale`, `#result-bar` with `#result-bar-fill`, and a second button `#result-map` ("Pick a place on the map"). `src/voice.ts`: `resultKicker`, `resultLine`, `resultArrived` and `resultScoreScale`; `resultTitle` is built from the first three and gives the same sentences as before. `src/run/score.ts`: `TOP_SCORE` (1000), used by `score`. `src/ui/result-panel.ts`: `ResultPanelElements` gets the optional parts; `ResultPanel.show` writes the place name alone into the title when the parts are there (the whole title when they are not), writes "of 1000" and sets the width of the bar to score / 1000; a new third constructor argument `onMap` is called by the map button while the card shows. `src/page.ts` `buildPanel` passes the opening of the map dialog. `src/ui/ids.ts`: five new ids. `src/palette.ts`: `hud.dim`. `src/styles.css`: the card, the veil over the view (a wide box shadow in `--hud-dim`, cut by the view section), the outlined second button, and `#result:not([hidden]) ~ #touch-controls-slot { display: none }`. Verified: `npm test` 618 passed (614 before, 4 new), `tsc --noEmit` clean, 30 browser checks passed: both full runs read the parts, "of 1000" and a bar within 2 percent of score / 1000; the desktop run sees the second button and the phone run sees no driving buttons under the card. Run by hand in Chromium at 1280 by 800 and 375 by 812 with the test autopilot (score 922 of 1000, time 0:16.1, 574 m): the map button opens the map dialog at both sizes; the HUD shows no speed and no distance left (17.1). Not verified: a real phone; a screen reader on the card. Existing checks changed: `e2e/run-desktop.spec.ts` and `e2e/run-phone.spec.ts` expected the whole title sentence in `#result-title`; they now expect the place name there and the two other parts beside it, and check that the three parts give the old sentence. Commits: this commit. Tests: `tests/result-panel.test.ts`, `tests/voice.test.ts`, the two run checks.
    - _Requirements: 4.5, 4.7, 4.8, 16.1, 16.3, 19.1_
  - [x] 17.3 Map dialog title row and button levels; title row of the page with a link back to the landing page, "Map" label, key hint for a fine pointer only, quiet help on a phone. What the player saw (live page): the map dialog opened with no word on what to do in it, and its seven buttons all looked the same, so "Close (Esc)" weighed as much as "Show whole city"; the page had no way back to the landing page; the list of maps was labelled "Area", a word used nowhere else; on a phone the button read "Map (M)" though a phone has no M key, and the help under the buttons was a bright panel as heavy as the HUD. Cause: `#map-overlay` had no heading, all buttons shared one rule, `index.html` had a bare `h1` and no link, and the key was part of the button text. What changed: `index.html`: `header.page-head` holds the `h1` and one link `a.home-link` with `href="../"`; the map button is `Map<span class="key-hint"> (M)</span>`; the label of the list is "Map"; `h2#map-title` is the first child of `#map-overlay`. `src/voice.ts`: `mapTitle`, `homeLinkLabel`, `mapChoiceLabel`, and the title sentence in `VOICE_PHRASES`. `src/styles.css`: `.page-head` takes the grid area of the title; `#map-title` and `#map-close` share the top row of the dialog (the close button keeps its place in the DOM and in the Tab order); `#map-close`, the two turn buttons, the two tilt buttons and `#map-flat` are outlined, `#map-whole` stays the one solid button, a pressed `#map-flat` is filled; for a coarse pointer `.key-hint` is not shown, `#help` loses its panel and the title of the dialog is one line smaller. Verified: `npm test` 623 passed (618 before, 5 new), `tsc --noEmit` clean, 30 browser checks passed without a change to any of them (map keyboard order, dialog fit at both sizes, both full runs); looked at in Chromium at 1280 by 800 and 375 by 812: no sideways scroll at either size, the dialog title and Close on one row, one solid button in the dialog. Not verified: a real phone; a screen reader on the new heading (the dialog keeps its former accessible name); the link was not followed, because the app is served alone in the checks. Existing tests changed: none. The link is the first of this page that leaves its folder; no requirement forbids it and the new test holds it to exactly one, relative. Commits: this commit. Tests: `tests/page.test.ts` ("page chrome"), `tests/voice.test.ts`.
    - _Requirements: 9.4, 18.4, 18.5, 19.2_

- [x] 18. Redesign round (2026-12-04, branch `redesign`)

  The owner asked for a redesign of how the pages look (the page round the maps, not the maps). The look is in `docs/look.md`; design.md, "Redesign round", says how this page takes it. No requirement changes. Each sub-task is one commit with its code, its tests and its tick here; its entry is filled in then: what the player saw, the cause, what changed, what was verified with numbers, and what was not.

  - [x] 18.1 The view fills a wide window with the HUD and the help as plates on it and the controls in the title row; ink and paper page colours with one amber; serif names, labels in capitals; the result card, the map dialog and the driving buttons in the same look. What the player saw (live page at 1440 by 900, 1280 by 800 and 375 by 812): on a wide window the city took about two thirds of the width, beside a column of panels on a blue-grey ground, so the thing to look at was the smaller part of the page; every button was a filled dark block of one weight, so "Map" and "Next run" weighed as much as "Pause"; the name of the game was the largest text of the page though the next turn is what the player reads; the page shared no type, mark or shape with the landing page. Cause: the desktop grid gave the HUD a column of its own, `button` had one filled rule, and the look had been set one page at a time (`docs/look.md` now says what the pages share; design.md, "Redesign round", says how this page takes it). What changed: `src/palette.ts`, the `hud` object only (no colour of the map, the view or the minimap drawing changes): page `#16242a`, panel `#f6f1e4`, text `#1b2529`, quiet text `#4a5759`, button line `#1b3a47`, thread `#0b4fb3`, focus ring `#2f7fd6`, and new tokens `accent` `#f2b655`, `accentText` `#1a1408`, `pageMuted`, `threadLight`, `hairline`, `dim`, with their pairs added to `hudPairs`. `src/styles.css`, rewritten in place with every pinned rule kept (the kit's touch rules verbatim, no `order`, no colour literal, no motion of its own): from 1024 px `#game` is a grid of `16px minmax(0, 380px) minmax(0, 1fr) auto 16px` by `52px auto minmax(0, 1fr) auto 16px` with no padding, `#main-view-section` takes `2 / 1 / -1 / -1` (the whole window under the title row), `#hud` (`2 / 2`) and `#help` (`4 / 2`) are plates with `box-shadow: 0 0 0 3px var(--hud-page)`, `#controls` stands in the title row (`1 / 4`), the next turn is 1.75 rem; a plain `button` is outlined, `#map-button`, `#next-run` and `#map-whole` are the three solid amber ones, a pressed button uses the old dark fill; `#hud-guidance`, `#result-title`, `#result-score`, `.home-link` and `#map-title` use the serif stack; `.page-title`, `#help h2`, `#result-kicker` and the label of the chooser are labels; `.home-link` comes first in the row by `flex-direction: row-reverse` (the DOM and the Tab order are as they were) with the mark of the site before it; the minimap has a paper rim and the 3 px line; the bar of the score has a mark at every tenth; `#map-live` has the bar of what is live; on a phone the tools of the map dialog are a grid of three with `#map-whole` on a row of its own. `public/favicon.svg`: the card with a route. No change to `index.html`, `voice.ts` or any module of the game. Found on the way and fixed before the commit: in the first build of the phone grid "Show whole city" wrapped to two lines and "Follow me" did not, so F changed the height of the map canvas (442 to 461 px), and the two phone checks of `e2e/fit-overlay.spec.ts` measured an empty canvas in the frame after the resize; with the button on its own row the canvas keeps 409 px in both states. Verified: `npm test` 636 passed (623 before, 13 new), `tsc --noEmit` clean, 30 browser checks passed without a change to any of them (the first run had the 2 failures named above), measured by `e2e/layout.spec.ts` at 1280 by 800: view 1280 by 748 at y 52, HUD 380 wide at 16, 68, minimap 200 by 200 at 1064, 68, Map button in the title row; frame time median 16.7 ms on all three maps at both sizes; every pair of `hudPairs` at 4.5 to 1 or more by `tests/look.test.ts`. Looked at in Chromium at 1440 by 900, 1280 by 800 and 375 by 812 while driving, with the map open and on arrival. Not verified: a real phone; a screen reader; Windows and Android, where the serif stack falls to other faces; whether the HUD plate hides a turn the player needs on a window wider than 1440 px (the car is drawn at the middle of the view, the plate ends at 396 px). Existing tests changed: none. Replaces from the look round (task 17), as design.md says: the HUD in a column beside the view on a wide window, filled dark buttons, the blue-grey page colour. Commits: this commit. Tests: `tests/layout-css.test.ts` ("desktop: the view fills the window and the plates lie on it", 4 new; "the look the four pages share", 8 new), `tests/look.test.ts` (1 new).
    - _Requirements: 6.2, 7.1, 7.3, 7.4, 7.5, 9.2, 9.4, 9.5, 18.1, 18.2, 18.3, 18.4, 18.5, 19.2_
  - [x] 18.2 The scale of the score stays inside the result card on a phone. What the player saw (still of the page at 375 by 812 on arrival, made after 18.1): "Score: 665 of 1000" ran past the right edge of the card and was cut after "of 100". Cause: 18.1 put the smaller score of a phone (`#result-score` in the block `@media (max-width: 480px)`) before the general rule of `#result-score` in `src/styles.css`; both have the same weight, so the later, general one won and the score stayed 52 px on a phone. The same held for the smaller title and padding of the card. No check measured the card at 375 px. What changed: `src/styles.css`: the three phone rules of the card (`#result` padding, `#result-title` 1.625 rem, `#result-score`) moved to a block `@media (max-width: 480px)` that stands after the general rules of the card; the score of a phone is 1.75 rem, so the top score of four digits fits a 320 px screen too. Verified: measured in Chromium with the text "Score: 1000 of 1000" in the card: right edge of the scale at 257, 259, 259 and 261 px against the inner right edge of the card at 282, 320, 335 and 372 px, at widths 320, 360, 375 and 414 px (before the fix: 399 to 403 px, outside at every width); `npm test` 637 passed (636 before, 1 new), `tsc --noEmit` clean, 30 browser checks passed unchanged. Not verified: a real phone; a font other than the first of the serif stack, which may be wider. Existing tests changed: none. Commits: this commit. Tests: `tests/layout-css.test.ts` ("sets the smaller score of a phone after the general rule of the score ...").
    - _Requirements: 7.3, 18.4, 18.5_

- [x] 19. Night dispatch (2026-12-04, branch `redesign`)

  The owner did not accept the look of group 18 and chose a new one, "Night dispatch" (`docs/look.md`; design.md, "Night dispatch"). The owner declined font files for City Run (owner decision 1 of `requirements.md`), so the fonts are those of the system. No requirement changes. Each sub-task is one commit with its code, its tests and its tick here.

  - [x] 19.1 Dark surfaces with an edge and a shadow in place of paper plates; lime for the thing to press and for what is live; names heavy in the system stack; the new mark and page icon. What the player saw (the look of 18.1, running): cream paper plates on the city with an ink line, amber buttons and serif figures. The owner did not accept it: the colours and the serif read as the look of another product. Cause: 18.1 took the paper-and-ink idea of the first look. What changed: `src/palette.ts`, the `hud` object only: `page` `#080b10`, new `pageText` `#eef2f6`, `panel` `#0f141b`, new `raised` `#161d27`, `button` `#1f2935` with `buttonText` `#eef2f6`, `text` `#eef2f6`, `textMuted` and `pageMuted` `#9aa7b5`, new `line` `#6b7d92`, `accent` and `thread` `#c8f73a` with `accentText` `#0b1202`, `focusRing` `#9cc2ff`, `hairline` `#2b3746`, new `edge` `#40516a`, `dim` `#080b10b3`, new `shadow` `#0000008c` and `glow` `#c8f73a66`, a light red error pair; `threadLight` removed; `hudPairs` rewritten for the new tokens (13 pairs). `src/styles.css`: every serif stack removed, the style sheet names the system stack and the key cap stack only; `.home-link`, `#result-title`, `#result-score` and `#map-title` at weight 800 with negative letter spacing; text on the page in `--hud-page-text`; a plain `button`, `#result-map`, the six plain buttons of the map dialog and `.map-choice` as the second surface with `1px solid var(--hud-line)`; the three solid buttons with `box-shadow: 0 0 22px var(--hud-glow)`; `#hud` and `#help` with a hairline, and from 1024 px with `0 0 0 1px var(--hud-edge), 0 18px 40px var(--hud-shadow)`; `#result` with an inner edge, a shadow and the veil; `#minimap` with `2px solid var(--hud-edge)`, a 4 px ring in the page colour and a shadow; the driving buttons with an edge and a shadow; `#map-live` with the bar in `--hud-thread`; `.home-link::before` as a lime tile with a turn. `public/favicon.svg`: the tile. The layout rules of 18.1 and the phone rules of 18.2 are not touched. Verified: `npm test` 638 passed (637 before; 1 more test), `tsc --noEmit` clean, 30 browser checks passed without a change to any of them, frame time median 16.7 ms on all maps at both sizes; every pair of `hudPairs` at 4.5 to 1 or more and `line` at 3 to 1 on the page and both surfaces, by `tests/look.test.ts`. Looked at in Chromium at 1440 by 900 while driving and at 375 by 812 on arrival. Not verified: a real phone; a screen reader; Windows and Android, where the system stack gives Segoe UI and Roboto (not looked at); the map dialog was not looked at by eye in this task. Existing tests changed, and why (design.md, "Night dispatch", lists them): `tests/look.test.ts` (the bar of what is live is tied to the lime, not to the route line colour, which has under 3 to 1 on a dark panel; the 3 to 1 check stays and gains the page), `tests/theme.test.ts` (the pair "panel on page" becomes "pageText on page"), `tests/page.test.ts` (tokens of the plain dialog buttons), `tests/layout-css.test.ts` (tests of the first look replaced by tests of this one). No limit was lowered. Commits: this commit. Tests: `tests/layout-css.test.ts` ("the look of the pages: Night dispatch"), `tests/look.test.ts`, `tests/theme.test.ts`, `tests/page.test.ts`.
    - _Requirements: 6.2, 7.1, 7.3, 7.4, 7.5, 9.2, 18.1, 18.2, 18.3_

- [x] 20. Day dispatch (2026-12-04, branch `redesign`)

  The owner asked for the black background of group 19 to go and chose a light look, "A, light cool white" (design.md, "Day dispatch"). No requirement changes. Each sub-task is one commit with its code, its tests and its tick here.

  - [x] 20.1 A cool white page and white surfaces in place of the dark ones; a green in place of the lime; a green-black ink. What the player saw (Night dispatch, running): a blue-black title row and blue-black plates on the city. The owner asked for the black background to go and chose the light one of two pictures. Cause: 19.1 was a dark look by design. What changed: `src/palette.ts`, the `hud` object only, values only (no token added or removed, `hudPairs` as it was): `page` `#f4f6f9`, `panel` and `button` `#ffffff`, `raised` `#eef1f6`, `text`, `pageText` and `buttonText` `#0d1912`, `textMuted` and `pageMuted` `#47564d`, `line` `#5d6a7a`, `accent` and `thread` `#12752b` with `accentText` `#ffffff`, `focusRing` `#1d4ed8`, `errorText` `#8a1c12` on `#fdecea`, `hairline` `#d2d9e2`, `edge` `#b9c3d0`, `dim` `#10151c59`, `shadow` `#10151c38`, `glow` `#12752b47`. `src/styles.css`: four comments reworded, no rule changed. `public/favicon.svg`: a green tile with a white turn. Verified: `npm test` 638 passed (638 before), `tsc --noEmit` clean, 30 browser checks passed without a change to any of them; the comparison test of Room Finder (5 tests) passes unchanged against the new values; every pair of `hudPairs` at 4.5 to 1 or more and `line` at 3 to 1 on page, panel and raised, by `tests/look.test.ts` and `tests/theme.test.ts`. Looked at in Chromium at 1440 by 900 (the map dialog) and 375 by 812 (the result card). Not verified: a real phone; a screen reader; Windows and Android; the driving buttons on a phone were captured but not looked at closely (they are white at the kit's 0.85 opacity, and their text was not measured over the darkest ground of the map). Existing tests changed, and why: `tests/look.test.ts`, the test that pinned the lime `#c8f73a` now pins the green `#12752b` and its white text, because a lime has no edge on a light page; its limits (4.5 to 1 for the text on it and for it on the page) stay. A test name in `tests/layout-css.test.ts` and comments in `tests/look.test.ts`, `tests/page.test.ts` and `tests/theme.test.ts` that said "lime" or "Night dispatch" follow. Commits: this commit. Tests: `tests/look.test.ts`, `tests/theme.test.ts`.
    - _Requirements: 6.2, 7.1, 7.3, 7.5, 18.1, 18.2, 18.3_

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
    { "id": 50, "tasks": ["16.1"] },
    { "id": 51, "tasks": ["16.2"] },
    { "id": 52, "tasks": ["16.3"] },
    { "id": 53, "tasks": ["16.4"] },
    { "id": 54, "tasks": ["16.5"] },
    { "id": 55, "tasks": ["16.6"] },
    { "id": 56, "tasks": ["16.7"] },
    { "id": 57, "tasks": ["16.8"] },
    { "id": 58, "tasks": ["12.1"] },
    { "id": 59, "tasks": ["12.2"] },
    { "id": 60, "tasks": ["12.3"] },
    { "id": 61, "tasks": ["12.4"] },
    { "id": 62, "tasks": ["12.5"] },
    { "id": 63, "tasks": ["12.6"] },
    { "id": 64, "tasks": ["12.7"] },
    { "id": 65, "tasks": ["12.8"] },
    { "id": 66, "tasks": ["12.9"] },
    { "id": 67, "tasks": ["13.1"] },
    { "id": 68, "tasks": ["13.2"] },
    { "id": 69, "tasks": ["14.1"] },
    { "id": 70, "tasks": ["15.1"] },
    { "id": 71, "tasks": ["15.2"] },
    { "id": 72, "tasks": ["15.3"] }
  ]
}
```

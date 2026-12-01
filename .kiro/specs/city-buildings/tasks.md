# Implementation Plan: City Buildings

## Overview

Seven task groups, 21 planned commits (groups 1 to 6: commits 1 to 14; fix round, group 7: commits 15 to 21; limit 21, see Requirement 17.1), all on branch `wip/build`. Each commit holds code and its tests together, builds, and passes the Default_Suite. Sub-tasks of different parent groups never share a commit. Task status files (`tasks.md`, `tasks.meta.json`) are committed only at the two status commits named below. All tests, property tests included, are required; none is optional.

Language: TypeScript (strict), Vitest with fast-check (at least 100 runs per property), Playwright for browser checks.

Commit plan:

| # | Commit subject | Tasks |
|---|----------------|-------|
| 1 | `Spec: add city-buildings requirements, design and tasks` | 1.1 |
| 2 | `City Run: add seeded composite building generator` | 1.2, 1.3 |
| 3 | `City Run: write composite buildings into the city map` | 1.4, 1.5 |
| 4 | `Kit views: extract Block_Drawing from the tilted view` | 2.1, 2.2 |
| 5 | `Kit views: sort touching blocks by shared edge` | 2.3, 2.4 |
| 6 | `Kit views: add window rows, roof rim and shadow options` | 2.5, 2.6 |
| 7 | `Kit views: draw the full map tilted with cache keys` | 3.1, 3.2 |
| 8 | `Kit views: pick places and roads under tilt in full map` | 3.3, 3.4 |
| 9 | `Spec: city-buildings task status at checkpoint 3` | 3.5 |
| 10 | `Kit views: add tilted option to the minimap` | 4.1, 4.2 |
| 11 | `City Run: turn on tilted views and block detail` | 5.1 |
| 12 | `Room Finder: fit the whole floor at 375 px` | 6.1 |
| 13 | `Room Finder: apply address changes without a reload` | 6.2, 6.3 |
| 14 | `Spec: city-buildings task status at final checkpoint` | 6.4 |
| 15 | `Spec: city-buildings add fix round as task group 7` | spec amendment (requirements, design, tasks in one commit) |
| 16 | `Kit tests: make tilted select Property 15 fast` | 7.1 |
| 17 | `City Run tests: make map Property 4 fast, time added tests` | 7.2 |
| 18 | `Kit views: pass the drag start point to pan` | 7.3 |
| 19 | `City Run e2e: fix the drive-keys check` | 7.4 |
| 20 | `Kit views: fit the tilted full map to the canvas` | 7.5 |
| 21 | `Spec: city-buildings task status at fix round checkpoint` | 7.6 |

Budget: aim for 150 credits. Stop and report at 180, naming what was cut or not done (Requirement 17.7, 17.8). Report no credit figures in checkpoint reports.

Working rules for every task: stage by path, never push, never touch `main`, one shell command per call, files created and edited with file tools, no skipped tests, no raised time limits, no loosened thresholds. Every existing test changed on purpose goes in the Changed_Test_List with its reason (Requirement 17.5). New engine source under `kit/engine/src/` avoids the words `car`, `mission`, `hospital`, `room` in code and comments (Requirement 17.3).

## Tasks

- [x] 1. Composite buildings in City Run's map script, then an early real-browser look
  - [x] 1.1 Commit the spec documents (commit 1)
    - Stage `.kiro/specs/city-buildings/requirements.md`, `design.md`, `tasks.md` and `.config.kiro` by path in ONE commit, if not already committed.
    - Verify with the Default_Suite before committing.
    - _Requirements: 17.1, 17.6_

  - [x] 1.2 Build the seeded building generator (commit 2)
    - Create `apps/city-run/src/building-generator.ts`: shape families L, U, tower on a wide base, stepped roof; seeded with `createRng` from `run/rng.ts`; Simple share 25 to 40%; heights 3 to 40; ids `${building.id}-${partIndex}`; local placement checks against blocked areas and road widths. No `@kit` import.
    - Create `apps/city-run/tests/building-generator.test.ts` with unit tests for each shape family (parts touch, heights not all equal, parts inside the site cell).
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 1.10_

  - [x] 1.3 Write property tests for the generator (same commit 2)
    - **Property 1: Composite buildings are 2–4 touching, unequal-height, in-bounds blocks** (seeds 0 to 99)
    - **Validates: Requirements 1.1, 1.6, 1.10, 1.11**
    - **Property 2: Every shape family appears across the seed range**
    - **Validates: Requirements 1.2**
    - **Property 3: Simple-building share stays in range**
    - **Validates: Requirements 1.3**
    - **Property 4: Same seed, same output; different seeds, different output**
    - **Validates: Requirements 1.4, 1.5**
    - **Property 5: Block ids trace back to their building**
    - **Validates: Requirements 1.8**

  - [x] 1.4 Wire the generator into the city layout and regenerate the map (commit 3)
    - Change `apps/city-run/src/city-layout.ts` so `buildProps()` is replaced by the generator with City_Seed 1; keep roads, places, blocked areas and trees as they are; keep the `scripts/make-map.ts` and `city-map-text.ts` entry points.
    - Regenerate `apps/city-run/maps/city.map.json` by running the script (one command per call).
    - Add `apps/city-run/tests/city-buildings-map.test.ts`: the written map loads with the unchanged loader, raises no new notice, and uses only existing prop fields.
    - Run the existing City Run missions, places, routes and autopilot tests unchanged; list any changed test (for example prop-count fixtures) in the Changed_Test_List.
    - _Requirements: 1.7, 1.9, 2.1, 2.2, 2.3, 12.1, 12.7_

  - [x] 1.5 Write property tests for the written map (same commit 3)
    - **Property 4: Same seed, same output; different seeds, different output** (byte-identical Map_File text over two script runs)
    - **Validates: Requirements 1.4, 1.5**
    - **Property 6: Generated maps load cleanly**
    - **Validates: Requirements 1.9, 2.1**
    - **Property 7: Generated props use only existing fields**
    - **Validates: Requirements 2.2**
    - Round trip: load, save, load gives the same map for the new Map_File.
    - _Requirements: 2.4_

  - [x] 1.6 Record the speed baseline and take the early real-browser look (no commit)
    - Before any kit change, run the existing Route_Benchmark, the kit view frame-time check on the 5,000-road map and the City Run Frame_Gate_Test. Save the numbers to `.work/speed-before.json` for the final report.
    - Write a Playwright script under `.work/` (not committed) that opens City Run's built main view (existing tilted view, composite buildings, detail options off) and the full map overlay (flat) and saves one screenshot of each to `.work/early-look-main.png` and `.work/early-look-map.png`.
    - Read the screenshots. Write what was found and what was changed because of it into `.work/early-look.md` for the report. A map-script change (sizes, heights, gaps) is made in commit 3's files before that commit; a drawing-order problem is handled in task 2.3.
    - _Requirements: 13.1, 13.2, 13.3, 11.6_

  - [x] 1.7 Checkpoint 1 - Ensure all tests pass, ask the user if questions arise.
    - Run the Default_Suite and the City Run browser check; confirm the suite time is under 60 seconds. No status commit here.

- [x] 2. Kit Block_Drawing: extraction, touching-block sorting, details and style keys
  - [x] 2.1 Extract Block_Drawing from the tilted view (commit 4)
    - Create `kit/engine/src/views/block-drawing.ts` with `BlockDetailOptions`, `ResolvedBlockDetail`, `DEFAULT_BLOCK_DETAIL`, `resolveBlockDetail`, `blockDetailKey`, `RaisedBlock` and `drawRaisedBlocks`; move `facesTowardsEye` and `tracePolygon` from `tilted-view.ts` unchanged.
    - Make `TiltedView.drawRaisedBlocks` call it with `DEFAULT_BLOCK_DETAIL`; add `blockDetail?: BlockDetailOptions` to `TiltedViewMountOptions` in `mount.ts` (all fields false by default; no detail drawing yet).
    - Keep the near-clip skip and notice as today.
    - Add `kit/engine/tests/views/block-drawing.test.ts`: option resolution, `blockDetailKey` strings, near-clip skip notice.
    - _Requirements: 3.6, 3.7, 7.1, 7.9_

  - [x] 2.2 Write the recorded-call equality property test (same commit 4)
    - **Property 23: With every detail option off, the Tilted_View's drawing calls are unchanged**
    - **Validates: Requirements 3.7, 7.2**
    - Compare recorded calls against stored recordings of the existing test maps made before the extraction.

  - [x] 2.3 Sort touching blocks by shared edge (commit 5)
    - In `block-drawing.ts` add the Touching_Blocks test (shared edge or corner, no area overlap, using `propFootprintCorners`) and the local comparator that orders a touching pair by the eye side of the shared edge, applied only within `sortByDepth` ties and adjacent touching pairs.
    - Skip a side face between two touching blocks that is hidden completely; draw the taller block's exposed side face above the lower roof.
    - Add `kit/engine/tests/views/block-drawing-touching.test.ts` with example cases: L, U, step, corner touch. If the early look (1.6) showed a wall drawn through a neighbour, add that case as a named example.
    - Extension (spec amendment after Property 8): order by the projection centre (ground point at `g = -f / cos t`), not `eyeGroundPoint`, and apply the same rule to separate blocks whose screen shapes overlap. The drawing order is a stable topological sort of `sortByDepth`'s order, so blocks whose old order was right keep their drawing calls; any recording that changes is listed in the Changed_Test_List.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.7_

  - [x] 2.4 Write the face-order property test (same commit 5)
    - **Property 8: Face order holds for touching and separate blocks alike**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
    - Independent pairwise reference on `RecordingCanvas` calls, using world depth at the overlap, not the implementation's own sort. 2 to 4 blocks, north-up and rotated cameras, tilt 20 to 70.
    - Extension: the generated sets mix touching and separate blocks (including equal-depth rows and blocks a hair apart); the property is not loosened to pass.

  - [x] 2.5 Add window rows, roof rim, shadow, style keys and docs (commit 6)
    - In `block-drawing.ts` add window rows (floor height 4, none on a face under 6 CSS px wide, inside the face), roof rim (inset `min(1, shorterSide/4)`, none under 6 CSS px, stroked on the `raisedBlockTop` roof), and one shadow pass before all blocks (fixed world direction (+1,+1), length 0.5 × height, none at height 0), each behind its option.
    - In `style.ts` add colour keys `raisedBlockWindow`, `raisedBlockRoofRim`, `raisedBlockShadow` (`#rrggbbaa`), warm walls and light roofs, `STYLE_COLOR_KEYS` from 21 to 24; keep `raisedBlockTop` and the route colour unchanged.
    - Update `kit/engine/docs/map-file-format.md` (three rows with defaults), `kit/engine/docs/views-api.md` (one line per new option with default), and `kit/.kiro/steering/engine-api.md` (key list and count).
    - Add `kit/engine/tests/views/block-detail.test.ts` with example cases per option. Extend the existing Style_Key_List_Test fixtures only for the three new keys and the count, and list them in the Changed_Test_List.
    - Run `kit/scripts/steering-facts.test.ts` and the Engine_Word_Bans checks.
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6, 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.4, 6.5, 6.7, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 17.3_

  - [x] 2.6 Write property tests for the details and style keys (same commit 6)
    - **Property 9: Window row count follows the floor-height rule and stays inside its face**
    - **Validates: Requirements 4.2, 4.3, 4.4, 4.6, 4.7**
    - **Property 10: Roof rim is inset correctly and stays inside the top face**
    - **Validates: Requirements 5.2, 5.5, 5.6**
    - **Property 11: Shadows are cast in a fixed world direction, sized by height, and drawn before any block**
    - **Validates: Requirements 6.2, 6.3, 6.6, 6.7**
    - **Property 22: The style colour rule covers the three new keys**
    - **Validates: Requirements 7.3, 7.4, 7.5**

  - [x] 2.7 Checkpoint 2 - Ensure all tests pass, ask the user if questions arise.
    - Run the Default_Suite, the Style_Key_List_Test, the steering-facts test and the Engine_Word_Bans checks. Report the commit list so far. No status commit here.

- [x] 3. Tilted full map: projection, pan and zoom, cache keys, picking
  - [x] 3.1 Draw the full map tilted, with cache keys (commit 7)
    - Create `kit/engine/src/views/draw-tilted-map-layers.ts` with the tilted below, route, above and player groups, calling the existing `tilted-ground.ts` functions and `drawRaisedBlocks`.
    - In `full-map.ts` add `tilted`, `tiltAngleDegrees` (20 to 70, plain-worded view error out of range) and `blockDetail` options; camera rotation stays 0; pan, zoom and fit stay on the same camera math; flat path calls stay exactly as today.
    - In `still-layer-cache.ts` add `tiltAngleDegrees` and `blockDetailKey` to `StillKeyInputs` and to `storeKey` / `sameKey`; add the options to `FullMapMountOptions` in `mount.ts`; document in `views-api.md`.
    - Add `kit/engine/tests/views/full-map-tilted.test.ts`: option default, flat recorded calls unchanged, only live layers redraw when route, player or destination changes, still layers redraw when tilt, a detail option or the camera changes.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.7, 8.8, 8.9, 11.1, 11.2, 11.3, 7.6_

  - [x] 3.2 Write property tests for tilted pan, zoom, fit and the cache key (same commit 7)
    - **Property 12: North stays up and the camera anchor is preserved under tilt**
    - **Validates: Requirements 8.3, 8.5, 8.6**
    - **Property 13: Fit covers the whole extent under tilt**
    - **Validates: Requirements 8.7**
    - **Property 14: Tilt angle range is enforced**
    - **Validates: Requirements 8.8**
    - **Property 21: The still-layer key changes exactly when a cache-relevant input changes**
    - **Validates: Requirements 11.1, 11.2, 11.3**

  - [x] 3.3 Pick places and roads under tilt (commit 8)
    - In `FullMap.select` add the tilted branch: project places with `projectTilted`, `hitTestPlace` unchanged, then `unprojectTilted` at height 0 and `snapToRoad`; a point at or above the horizon returns a view error and leaves the camera unchanged; focus order and announcements as the flat map.
    - State the roof and wall tap rule in `views-api.md` (one line).
    - Extend the camera generator of `tilted-round-trip.test.ts` for north-up full-map cameras (an extension, not a replacement; list in the Changed_Test_List if an existing assertion changes).
    - Add `kit/engine/tests/views/full-map-tilted-select.test.ts` with examples: marker tap, two markers in radius, road snap, horizon refusal, keyboard focus text equal to the flat map.
    - _Requirements: 8.10, 9.1, 9.2, 9.3, 9.4, 9.7, 9.8_

  - [x] 3.4 Write property tests for picking (same commit 8)
    - **Property 15: Projection and picking round-trip under tilt**
    - **Validates: Requirements 9.1, 9.5, 9.6, 9.7**
    - **Property 16: Place selection breaks ties by screen distance then id**
    - **Validates: Requirements 9.3**
    - **Property 17: A tap that misses every marker snaps to the nearest road point**
    - **Validates: Requirements 9.4**
    - **Property 18: A point above the horizon is refused without changing the camera**
    - **Validates: Requirements 8.10**

  - [x] 3.5 Checkpoint 3 and status commit (commit 9)
    - Ensure all tests pass, ask the user if questions arise.
    - Run the Default_Suite (under 60 seconds), the kit view frame-time check on the 5,000-road map and the Route_Benchmark; compare with `.work/speed-before.json`.
    - Commit the status marks for groups 1 to 3 (`tasks.md` and `tasks.meta.json`, by path) as `Spec: city-buildings task status at checkpoint 3`.
    - _Requirements: 11.4, 11.5, 11.7, 17.6_

- [x] 4. Tilted minimap and the City Run minimap decision
  - [x] 4.1 Add the tilted option to the minimap (commit 10)
    - In `minimap.ts` add `tilted`, `tiltAngleDegrees` and `blockDetail` options; heading-up camera as today; paint through the tilted below group and `drawRaisedBlocks` with `windows: false` and `roofRim: false` always, `shadow` only when asked; draw route line, player marker and place markers; keep the 40 by 40 CSS pixel rule and its notice; flat calls unchanged; use the Still_Layer_Cache with the new key fields.
    - Add the options to `MinimapMountOptions` in `mount.ts` and one line each in `views-api.md`.
    - Add `kit/engine/tests/views/minimap-tilted.test.ts`: default flat recorded calls unchanged, route, player and place markers present, live-only redraw.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 11.1, 11.2, 11.3, 7.6_

  - [x] 4.2 Write property tests for the tilted minimap (same commit 10)
    - **Property 19: The minimum-size rule holds for the tilted minimap**
    - **Validates: Requirements 10.4**
    - **Property 20: The minimap never draws windows or a roof rim, and draws shadows only when asked**
    - **Validates: Requirements 10.6**
    - **Property 21: The still-layer key changes exactly when a cache-relevant input changes** (minimap cases added)
    - **Validates: Requirements 11.1, 11.2, 11.3**

  - [x] 4.3 Take the two minimap screenshots and decide (no commit)
    - Write a Playwright script under `.work/` (not committed) that renders the flat Minimap and the Tilted_Minimap at City Run's minimap size on the City Run map in a real browser and saves `.work/minimap-flat.png` and `.work/minimap-tilted.png`.
    - Read both. Write which one City Run uses and why into `.work/minimap-decision.md`. Task 5.1 follows that decision.
    - _Requirements: 10.7, 12.4, 12.5_

  - [x] 4.4 Checkpoint 4 - Ensure all tests pass, ask the user if questions arise.
    - Run the Default_Suite and the Engine_Word_Bans checks. No status commit here.

- [x] 5. City Run opts in, palette, speed numbers
  - [x] 5.1 Turn on the new look in City Run (commit 11)
    - In `apps/city-run/src/views.ts` turn on `windows`, `roofRim` and `shadow` for the main view; `tilted` plus the same options for the full map overlay; `tilted` on the minimap only if the 4.3 decision says it reads well, otherwise leave it flat. The full map overlay turns `tilted` on only if tasks 3.3 and 3.4 are done and tested; otherwise it stays flat and the report says so.
    - In `apps/city-run/src/palette.ts` hold the three new colours (warm walls, light roofs); keep route colour `#0b4fb3` and outline `#06285c`.
    - Add `apps/city-run/tests/views-options.test.ts`: the options passed to each view match the decision; the palette holds the new keys and the unchanged route colours.
    - Run the City Run unit tests for missions, places, routes and autopilot unchanged; run the City Run browser checks at 375 px and with keyboard only (layout, drive keys, map keyboard, Frame_Gate_Test with limits unchanged).
    - Measure after-speeds: Route_Benchmark and view frame time on the 5,000-road map with detail options off and on, and the City Run frame time; write `.work/speed-after.json`; put the before and after table where speed is already reported (`apps/city-run/README.md`).
    - Check City Run texts, docs and code name no existing game or product.
    - _Requirements: 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 11.4, 11.5, 11.6_

  - [x] 5.2 Checkpoint 5 - Ensure all tests pass, ask the user if questions arise.
    - Run the Default_Suite (under 60 seconds) and the City Run browser checks. No status commit here.

- [x] 6. Room Finder riders and final checkpoint report
  - [x] 6.1 Fit the whole floor at 375 px (commit 12)
    - In `apps/room-finder/src/floor-view.ts` retry `fit()` once the canvas has a real size and on every resize; wait while the canvas has no size.
    - Add a test in `apps/room-finder/tests/` that sets a canvas to 375 px width and checks the top of the floor extent is inside the canvas on load, after a resize, and when the canvas starts with no size. Run it on the unfixed code first and keep the failing output for the report; then apply the fix and run it again. Test and fix in this one commit.
    - Room Finder keeps its flat full map, with no `tilted` or `blockDetail`.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 14.1, 14.2_

  - [x] 6.2 Apply address changes without a reload (commit 13)
    - In `apps/room-finder/src/main.ts` add a `hashchange` listener that applies a new Route_Link as on load, tells the visitor in plain words about a place not on the floor and drops that half, keeps the current choice when the address has no Route_Link part, and ignores the page's own `replaceState` writes.
    - Add example tests in `apps/room-finder/tests/` that fail before the fix and pass after it; run them on the unfixed code first and keep the failing output. Tests and fix in this one commit.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 14.2_

  - [x] 6.3 Write the property test for address changes (same commit 13)
    - **Property 24: A Room Finder route-link change applies the same way on load and in place**
    - **Validates: Requirements 16.1, 16.2**
    - Place id pairs drawn from the real floor's room list plus a few invented off-floor ids.

  - [x] 6.4 Final checkpoint report and status commit (commit 14)
    - Ensure all tests pass, ask the user if questions arise.
    - Run the Default_Suite with its time (under 60 seconds), the Style_Key_List_Test, the steering-facts test, the Engine_Word_Bans checks, the Room Finder Default_Suite and E2E_Suite, and the City Run browser checks.
    - Commit the status marks for all groups (`tasks.md` and `tasks.meta.json`, by path) as `Spec: city-buildings task status at final checkpoint`.
    - Write the report: real `git status` output, the commit list, test results with time, speeds before and after (detail options off and on, per view, 5,000-road map), the early look findings, both minimap screenshots with the decision, whether the full map is tilted or flat in City Run and why, the Changed_Test_List, the failing-before output of both Room Finder tests, and what was not done or not verified, plainly. No credit figures. If 180 credits is reached earlier, stop and report, naming the cut parts.
    - _Requirements: 11.4, 11.5, 11.6, 11.7, 13.2, 10.7, 17.1, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9_

- [ ] 7. Fix round: test speed, drag, drive-keys, tilted fit
  - [ ] 7.1 Make Property 15 of full-map-tilted-select fast (commit 16)
    - In `kit/engine/tests/views/full-map-tilted-select.test.ts` make Property 15 run in under 1 s alone: smaller generated maps and fewer places per case, less work per case. Keep `numRuns` (at least 100), the assertions and the time limit unchanged.
    - Time the test alone before and after; put both numbers in the commit body.
    - _Requirements: 18.1, 18.2, 18.3_

  - [ ] 7.2 Make City Run map Property 4 fast and time every other added test (commit 17)
    - In `apps/city-run/tests/city-buildings-map.test.ts` make Property 4 build a small layout per run through `buildLayout(seed)` instead of the whole city; keep a whole-city example test for the written file. Same `numRuns`, assertions and time limit.
    - Time every other test added in this spec alone (one file per call). List each Slow_Test (1 s or more) with its time in the commit body; fix each one that is a property test the same way (smaller cases or less work per case, nothing loosened).
    - _Requirements: 18.1, 18.2, 18.4, 18.5, 18.6_

  - [ ] 7.3 Pass the pointer start point through drag handling (commit 18)
    - In the kit's input state machine and input binding make a drag pass its pointer start point to `FullMap.pan` as `from`; keyboard pan keeps the viewport centre. Update the line in `kit/engine/docs/views-api.md` if it names the `from` rule.
    - Add a Node test for flat and tilted maps and for keyboard pan.
    - Add one Playwright check with a real mouse drag on the full map; it fails when the ground point moves away from the pointer. Run it on the unfixed code first and keep the failing output for the report.
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6_

    - **Property 25: A drag keeps the grabbed ground point under the pointer** (property test in the same commit 18)
    - **Validates: Requirements 19.1, 19.2, 19.3, 19.4**

  - [ ] 7.4 Find the cause of the drive-keys failure and fix the check (commit 19)
    - Find the cause of the failure of `apps/city-run/e2e/drive-keys.spec.ts:24` (moved 2.3 against a limit of 5) first. Write the cause in the commit body.
    - If the check races the first frames, wait on a state the page reports (not on time). Keep the asked distance unless the commit body states the reason.
    - Run the check three times in a row; all three pass.
    - _Requirements: 20.1, 20.2, 20.3, 20.4_

  - [ ] 7.5 Fit under tilt so the projected city fills the canvas (commit 20)
    - In the tilted `FullMap` fit use the Fitted_Extent (corners at height 0 and raised by the greatest block height), projected under the current tilt, to fill the Margin_Box (5 percent). Use the same function on load, on every resize and for the fit command.
    - Check City Run's overlay on load and after a resize with an example or browser test: no large empty band above or below the city. Keep a screenshot for the report.
    - _Requirements: 21.1, 21.3, 21.4, 21.5, 21.6, 21.7_

    - **Property 26: Fit under tilt fills the margin box and stays inside it** (property test in the same commit 20)
    - **Validates: Requirements 21.1, 21.2, 21.5**

  - [ ] 7.6 Checkpoint 7 and status commit (commit 21)
    - Ensure all tests pass, ask the user if questions arise.
    - Run the engine, City Run and Room Finder suites at the same time, three rounds; show no 5 s timeouts and give each round's time. Run the City Run drive-keys check three times.
    - Report: real `git status` output, the commit list, test results with time, every Slow_Test with its time, and what was not done or not verified, plainly. No credit figures.
    - Commit the status marks for group 7 (`tasks.md` and `tasks.meta.json`, by path) as `Spec: city-buildings task status at fix round checkpoint`.
    - _Requirements: 18.5, 18.7, 17.6, 17.9_

## Notes

- Fix round (group 7): commit 15 is the spec amendment itself. Tasks 7.1 to 7.6 each end with their own commit; a property test and its code share one commit.
- Property tests are required sub-tasks of the commit they belong to and are not marked optional. Each property is its own `fast-check` test with at least 100 runs.
- Tasks 1.6 and 4.3 make no commit. They produce screenshots and notes under `.work/` for the report.
- Commit count: 14 planned of 15 allowed. If the early look (1.6) forces a map-script change, it goes into commit 3's files before that commit is made, or into commit 5 if it concerns drawing order. Only the spare commit may be used for anything beyond that.
- Status files are committed only in commits 9 and 14.
- Owner rule: If the tilted full map's picking (tasks 3.3 and 3.4, commit 8) is not finished and tested when the budget stops the work, City Run keeps the flat full map, the `tilted` option stays off by default, and the report says so.
- Property 4 is tested in both 1.3 (generator) and 1.5 (written file). Property 21 is tested in both 3.2 (full map) and 4.2 (minimap).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["1.4"] },
    { "id": 4, "tasks": ["1.5"] },
    { "id": 5, "tasks": ["1.6"] },
    { "id": 6, "tasks": ["2.1"] },
    { "id": 7, "tasks": ["2.2"] },
    { "id": 8, "tasks": ["2.3"] },
    { "id": 9, "tasks": ["2.4"] },
    { "id": 10, "tasks": ["2.5"] },
    { "id": 11, "tasks": ["2.6"] },
    { "id": 12, "tasks": ["3.1"] },
    { "id": 13, "tasks": ["3.2"] },
    { "id": 14, "tasks": ["3.3"] },
    { "id": 15, "tasks": ["3.4"] },
    { "id": 16, "tasks": ["4.1"] },
    { "id": 17, "tasks": ["4.2"] },
    { "id": 18, "tasks": ["4.3"] },
    { "id": 19, "tasks": ["5.1"] },
    { "id": 20, "tasks": ["6.1"] },
    { "id": 21, "tasks": ["6.2"] },
    { "id": 22, "tasks": ["6.3"] },
    { "id": 23, "tasks": ["7.1"] },
    { "id": 24, "tasks": ["7.2"] },
    { "id": 25, "tasks": ["7.3"] },
    { "id": 26, "tasks": ["7.4"] },
    { "id": 27, "tasks": ["7.5"] }
  ]
}
```

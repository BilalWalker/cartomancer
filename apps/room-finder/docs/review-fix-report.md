# Room Finder review fix report (group 9)

Branch `wip/build`. Nothing was pushed. Nothing under `kit/` or `apps/city-run/` changed in this round.

## git status (real output, taken before the report commit)

```
On branch wip/build
Changes not staged for commit:
	modified:   .kiro/specs/room-finder/tasks.md
	modified:   .kiro/specs/room-finder/tasks.meta.json
Untracked files:
	apps/room-finder/docs/review-fix-1280.png
	apps/room-finder/docs/review-fix-375.png
```

Those two modified files, the two screenshots and this report make up the report commit. At commit time task 9.8 shows as in progress (`[-]`) and task 9 itself is still unchecked; the orchestrator marks them completed afterwards. Tasks 9.1 to 9.7 show `[x]`.

## Commits of the round

From `c13c6ce` (not counted) through the report commit:

| Hash | Subject |
| --- | --- |
| c13c6ce | Room Finder: mark task 8.3 completed |
| 21273f8 | Spec: add room finder review fixes as group 9 |
| be0f04a | Room Finder: remove word lists of real names from tests |
| 475964d | Room Finder: drop the camera from the test probe |
| 869cf77 | Room Finder: write clinic layout in metres with geometry test |
| 799c5a4 | Room Finder: draw room names once and fill rooms by kind |
| 208330d | Room Finder: head along the route first and name the room side |
| 46120b6 | Room Finder: two-column page and no view note while waiting |
| e4aacce | Room Finder: add room kind legend and kind text check |
| (this commit) | Room Finder: add review fix report and task status |

Counted against the limit of 12: the spec commit, seven build commits and this report commit, which makes 9. No spare commit was used.

## Test results (each command run alone)

| Command | Result | Time |
| --- | --- | --- |
| `npm test` in apps/room-finder | 39 files, 297 tests passed | 1.52 s |
| `npm run typecheck` in apps/room-finder | clean | not timed |
| `npm run test:e2e` in apps/room-finder | 54 passed (desktop and phone projects) | 1.2 min |
| `npm --prefix kit/engine run test` | 114 files, 1260 tests passed | 10.62 s |
| `npm run test:kit` in kit | 71 passed, 0 failed, 0 skipped | 7.4 s |
| `npm test` in apps/city-run | 51 files, 397 tests passed | 5.69 s |

### Property and property-like tests, each run alone

| File | Tests | Test time | Wall time |
| --- | --- | --- | --- |
| chooser.property (Property 3) | 2 | 31 ms | 448 ms |
| distance-left.property (Property 5) | 1 | 59 ms | 615 ms |
| first-heading.property (Properties 13, 14, plus the clinic-pairs check) | 3 | 117 ms | 683 ms |
| map-round-trip.property (Property 1) | 1 | 64 ms | 637 ms |
| position-step.property (Property 4) | 1 | 63 ms | 615 ms |
| route-link.property (Properties 9, 10) | 2 | 20 ms | 436 ms |
| step-builder.property (Properties 6, 7, 8) | 3 | 69 ms | 634 ms |
| voice.property (Property 11) | 12 | 23 ms | 433 ms |
| layout-geometry (incl. Property 12) | 12 | 25 ms | 261 ms |
| kind-legend (incl. Property 15) | 5 | 18 ms | 446 ms |

## Speeds measured again

- Route time, Room Finder (`npm run route-time`, 13 roads, 22 places, 500 timed calls after 20 warm-up calls): median 0.028 ms, 95th percentile 0.063 ms, max 1.825 ms, mean 0.038 ms, 0 calls without a route.
- Route time, City Run (`npm run route-time`, 212 roads, 200 calls): median 0.348 ms, 95th percentile 0.470 ms, max 0.790 ms.
- The 5,000-road kit measurement was not re-run in this round. Only the two app maps were timed.
- Frame time, from `test-results/frame-time.json` (headless Chromium 159, route entrance to pharmacy with the position moving):
  - desktop 1280 by 800: 480 frames, median 16.7 ms, 95th percentile 16.7 ms, max 16.8 ms, reroutes at the end 0.
  - phone 375 by 667, scale 2: 479 frames, median 16.7 ms, 95th percentile 16.7 ms, max 16.8 ms, reroutes at the end 0.
- The frame times are the 60 Hz frame clock of the headless browser, so they show that no frame was late. They do not show how much time drawing takes.
- The earlier reports saw a reroute count of 1 or 2 in the frame-time spec. This run saw 0 in both projects. I did not find out why, and the count is not asserted by that spec.

## Look at the built page (real Chromium window, headed, route entrance to pharmacy chosen from the Chooser)

Files: `docs/review-fix-1280.png` (1280 by 800) and `docs/review-fix-375.png` (375 by 667 at scale 2). I read both image files.

Honest judgement:

- Floor plan first and on the first screen: yes at both sizes. At 1280 it sits in the left column with the two Choosers, guidance and Steps on the right. At 375 the heading, one intro line and "About this guide" come first and the plan starts about 175 CSS px down (of 667), so it is on the first screen, followed by the legend.
- No view note: none visible at either size.
- Each room name once: yes, no name is doubled. The names come from the kit's place labels only.
- Kinds distinguishable: yes. Five different fills, and the legend (swatch plus the kind name as text) is under the plan at both sizes. The Chooser options carry the kind as a word.
- No room on a corridor: none seen. Every room sits beside a corridor; Reception, Pharmacy and the Exam Rooms touch the corridor edge at their door side, which is the intended layout.
- Route line: visible and readable. The blocked area (red bar with a grey wall mark) is visible on the east corridor.
- Labels readable: mostly, with these defects.

Defects I saw and did not fix (the kit chooses label placement, and a fix would be a kit change or a spare commit with a layout change; I report them rather than guess):

1. At 375 px the kit drops some place labels where rooms are close. Several rooms show only a dot: the green waiting area at the top left, the room next to Reception, and others. At 375 the "Director Office" label is also gone, and the other rooms of the top row that have only a dot or no label. The Chooser lists carry every name, so no name is lost for the visitor, but the plan alone does not name every room at 375.
2. At 375 the label of Reception covers the dot of the neighbouring waiting area, and a half dot shows beside it.
3. At 375 the top row of rooms is cut at the top edge of the canvas. At 1280 the fit shows the whole plan. This is the fit margin of the kit view at a narrow width; I did not check whether it is the kit or the call to `fit()`.
4. At both sizes the Nurses Station and Supply Room outlines cross the thin grey block outline drawn in the picture. They do not touch a corridor, but the grey outline looks like a wall through them. This is a drawing issue in the picture, not a layout error.

The first 375 screenshot I took was scrolled down to the Chooser because the click on the Pharmacy option scrolled the page. That was my capture, not a page defect. I scrolled to the top and took the files again.

## Existing tests changed on purpose (from the commit bodies)

- be0f04a: `clock-isolation.test.ts` (the "original names" block and its list removed) and `readme.test.ts` (the real-names test and its list removed). Reason: lists of real game and product names do not belong in the repository.
- 475964d, `test-probe.test.ts`: "snapshot has exactly the listed fields" (key list without the camera) and the "returns the camera as a frozen copy" test (removed). Reason: the kit has no camera getter and Requirement 13.11 lists none.
- 869cf77 (layout in metres), reason: new coordinates, sizes and units:
  - `clinic-map`: floor size, corridor width 2, five kinds, 4 m limit.
  - `draw-floor-plan`: picture size and scale 0.05, door side of exam-7 and office-nurses.
  - `engine-support`: coordinates, distances, picture size and region in metres, arrival radius 2, reroute margin 3 through ENGINE_OPTIONS, label "m".
  - `position-step`: step 1, new junction, dead end and wall.
  - `game-moving`, `moving-page`, `choosing-page`, `game-choosing`: positions and tap points of the new layout.
  - `game` and `voice`: unit label "m".
  - `map-round-trip.property`: generated layouts carry `rooms: []`.
  - e2e `moving`, `link`, `frame-time`, `touch`: new coordinates and tap point.
- 799c5a4 (names once, fills by kind):
  - `draw-floor-plan.test.ts`: "contains every Room name exactly once" now asserts zero names.
  - `draw-floor-plan.test.ts`: the label-colour expectation and the NAME_INSET placement test were removed.
  - `palette.test.ts` and `make-map.test.ts`: additions only.
- 208330d (first heading, arrival side):
  - `voice.test.ts`: `stepArrival` takes a side, the three lines are tested, and the VOICE_PHRASES check follows.
  - `voice.property.test.ts`: `stepArrival` is checked for each side.
  - `step-builder.test.ts`: arrival text now carries a side.
  - `game-choosing.test.ts` and `game-moving.test.ts`: the arrival line is matched as name plus one of the three sides, and the tapped-spot line is "ahead".
- 46120b6 (page layout, view note):
  - `accessibility.test.ts`: floor plan first in reading order, five-row list height, 900 px grid, sticky plan, closed details, one intro line.
  - `page-shell.test.ts`: about-summary text, and the custom-property check allows the two size properties declared in styles.css.
  - `voice.test.ts`: `aboutSummary` added.
  - `floor-view-resize.test.ts`: additions only.
- e4aacce (legend): `voice.test.ts` lists the new lines. Chooser option text changed from the category id to "Name (kind)", covered by the new `kind-legend.test.ts`.

`compare-with-city-run.test.ts` was not changed and passes. Tests that stayed as they are and pass: arrival, guidance-page, step-builder (before 208330d), distance-left, position-step.property.

## Findings of the repository search (task 9.1)

- be0f04a searched `apps/city-run`, `apps/room-finder`, `kit`, scripts, `.kiro` and docs, excluding node_modules, dist, test-results and .git, using entries of the removed lists and indicator words. It found no other list or test of that kind. Nothing else changed.
- In this task I sampled again with indicator words (such as forbidden, existing game, banned, blocklist) across the repository, excluding node_modules, dist, test-results, .git and package-lock. The hits were only rule statements in general words: `docs/brief.md`, `.kiro/steering/project-rules.md`, `kit/.kiro/steering/application-rules.md`, and the spec tasks file. The hits in `scripts/hooks` are unrelated: a check for forbidden paths. No list of real names was found.
- This is a sample by indicator words, not a full read of every file. I did not read the repository for the names themselves, and wrote none.

### The .work folder

`.work/` is git-ignored scratch (about 180 files: commit message files, look scripts, screenshots, JSON). I searched it with indicator words only. It holds no list of real names that I could find. A few commit message files (`commit-rf-1-3.txt`, `commit-8-2.txt`, `commit-9-1.txt`) say that a word list existed or was removed, in general words, and name none. I did not read every file in it, so I cannot rule out a leftover. The user may want to delete the folder or check the look scripts by hand.

## Thresholds, old and new (commit 869cf77)

| Threshold | Old | New |
| --- | --- | --- |
| STEP_LENGTH_WORLD_UNITS | 4 | 1 (one stride) |
| BRANCH_TOLERANCE (position-step) | 3 | 0.5 |
| arrival radius (engine `arrivalRadius`) | 10 (kit default) | 2 |
| reroute margin (engine `rerouteMargin`) | 15 (kit default) | 3 |
| reroute delay | 1000 ms | 1000 ms, unchanged |
| snap thresholds | none in the app | none (the app calls `snapToRoad` without a tolerance) |

## Name source kept (task 9.4)

The kit's place labels only; the picture carries no names. The kit has no option to hide its place labels, so names in the picture would always show twice. At 375 px the kit drops labels where rooms are close (see defect 1), and the Chooser lists carry every name.

## F5, F6, F9

- F5 and F6 (distances in units that mean nothing, and rooms on corridor lines, from the early look): closed in 869cf77. Evidence: `layout-geometry.test.ts` (rooms beside a corridor with the door on it, no outline on a corridor, no overlaps, sizes 3 to 6 m, Property 12) and the looks above.
- F9 (first guidance line told the visitor to turn before walking): closed in 208330d. Evidence: Property 13 and the test over every pair of clinic rooms.
- What the tests do not show:
  - The tests check the metre layout and the heading in code. No test checks that distances feel right to a person, or that a real visitor reads the first line correctly.
  - Property 13 sets the heading when the route is chosen. No browser spec checks the first guidance line after a real choice.
  - Geometry is checked on the outlines. The look at the built page found overlap of two room outlines with the grey block outline (defect 4), which no test catches.

## Not done or not verified

- Only Chromium (headless for the specs, a headed window for the two screenshots). Other browsers and a real phone were not tried.
- No mutation check of the new e2e specs (`layout.spec.ts`, the kind-legend checks): I did not break the page to see them fail.
- The frame-time reroute count read 0 here, where the earlier reports saw 1 or 2. Not explained, not asserted.
- The 5,000-road route and frame measurement was not re-run.
- The kit drops some place labels at 375 px (defects 1 to 3). Not fixed: it needs a kit change or a layout change.
- The hook check (`docs/hook-log.md`) was not re-run in this task.
- Contrast was checked by the existing computed-style spec only; I did not run a separate audit.
- Screenshots show one route (entrance to pharmacy). Other routes were not looked at.

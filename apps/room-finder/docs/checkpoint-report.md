# Room Finder: checkpoint report (Block E)

Date of the runs: 2026-11-27, about 13:50 to 13:53 local time, Windows,
Chromium 159 (headless, from Playwright).

## Summary

Every check that was run passed. Nothing was skipped, no time limit was
raised, no threshold was loosened. No Kit_Defect was found. The items in
"Decisions for the user" and "Not done or not verified" need the
reviewer's attention.

## git status

Real output, taken before this report and the other files of this commit
were written:

```
On branch wip/build
Changes not staged for commit:
  (use "git add <file>..." to include in what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   .kiro/specs/room-finder/tasks.md

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	.kiro/specs/room-finder/tasks.meta.json

no changes added to commit (use "git add" and/or "git commit -a")
```

(The two spec status files are the marks written by the orchestrator
tooling. They are committed together with this report, with
`apps/room-finder/docs/hook-log.md` and this file.)

**Task 8.3 shows as in progress** (`[-]`) in `tasks.md` and
`tasks.meta.json` at commit time. The orchestrator marks it completed
after this run. That leaves one uncommitted status change in those two
files that the reviewer should expect.

## Commits of this block

Branch `wip/build`, oldest first, from the spec commit to the last commit
before the checkpoint commit (36 commits; the checkpoint commit is the
37th):

```
9f8fa81 Spec: add room finder requirements, design and tasks
f5acb68 Room Finder: add project scaffold with engine alias
79389c8 Room Finder: add palette file with contrast tests
d61c187 Room Finder: add clock isolation test
b73bd5b Room Finder: record kit defect decision
f993199 Engine: export turn helpers
b415809 City Run: say lake only when the lake blocks the way
4b058c8 Room Finder: add clinic layout and map builder
b3453a9 Room Finder: add floor plan drawer
280be34 Room Finder: write clinic map and floor plan from layout
2b06126 Room Finder: confirm engine support for corridors and walls
1cdb0c3 Room Finder: record kit hook check
64014f6 Room Finder: add voice layer with scans
2493eab Room Finder: add game core with map load errors
005c2c2 Room Finder: add page shell, theme and frame loop
c3487ed Room Finder: mount floor plan view with picture and resize
52f33be Room Finder: add static build check and Playwright config
0c93216 Room Finder: record early browser look with screenshots
1a43b1d Room Finder: add chooser filter and view
8842818 Room Finder: add step builder with properties
a7e82d3 Room Finder: add position step with invariant test
2c62d64 Room Finder: add route link with properties
2309bc0 Room Finder: wire choosers and map selection into game
4924d30 Room Finder: wire moving, rerouting and route link
f683b73 Room Finder: show guidance and step list
2b30d47 Room Finder: add arrival result and no-game check
67aabbf Room Finder: cover error handling paths with tests
430cf3f Room Finder: fix early look findings for names, unit and resize
fa962c1 Room Finder: add keyboard, focus and small screen layout
fd873db Room Finder: add test probe behind query flag
f219573 Room Finder: add browser checks for load and chooser
5422250 Room Finder: add browser checks for moving, touch and link
054fead Room Finder: add browser checks for layout, contrast and network
7419ab6 Room Finder: measure route time and frame time
f0a47f2 Spec: record template notes for room finder
72f098f Room Finder: add README
```

Notes on the list:

- `430cf3f` (fix of early-look findings F2, F4, F8) is not a separate
  task in `tasks.md`. It is the first part of task 6.4, committed on its
  own, so 6.4 has two commits.
- Files outside `apps/room-finder/` changed in this block only in the two
  planned places: `f993199` (kit export KE1, `kit/`) and `b415809` (City
  Run voice fix, `apps/city-run/`). Checked with `git diff --stat
  5ce6a28 HEAD -- kit apps/city-run`.

## Test results

Each command was run on its own. Times are the ones the runner printed.

| Command | Where | Result | Time |
| --- | --- | --- | --- |
| `npm test` (Default_Suite) | `apps/room-finder` | 36 files, 264 tests passed | 1.59 s |
| `npm run test:e2e` (E2E_Suite) | `apps/room-finder` | 34 tests passed (17 specs at two projects: desktop and phone) | 1.1 min |
| `npm --prefix kit/engine run test` | repository root | 114 files, 1260 tests passed | 6.72 s |
| `npm run test:kit` | `kit` | 71 tests passed, 0 failed | 7.8 s |
| `npm run typecheck` | `apps/room-finder` | no errors | not timed |
| `npm test` | `apps/city-run` | 51 files, 397 tests passed | 3.36 s |

The Default_Suite is well under the 60 second limit. The E2E_Suite is a
separate command, as the rules allow.

### Property tests, each file run alone

Command: `npx vitest --run tests/<file>` in `apps/room-finder`. "Test
time" is the time the runner printed for the test or file. "Wall time" is
the `Duration` line (import, transform and start-up included). Every
property is under the 1 second limit of the working rules.

| File | Property | Test time | File test time | Wall time |
| --- | --- | --- | --- | --- |
| `map-round-trip.property.test.ts` | 1 Map round trip | 64 ms | 66 ms | 646 ms |
| `chooser.property.test.ts` | 3 Chooser filter (2 tests) | 27 ms and 7 ms | 36 ms | 488 ms |
| `position-step.property.test.ts` | 4 Position_Step stays on a usable corridor | 61 ms | 63 ms | 597 ms |
| `distance-left.property.test.ts` | 5 Distance left never rises | 61 ms | 63 ms | 706 ms |
| `step-builder.property.test.ts` | 6 Step_List distance sum | 32 ms | 72 ms (3 tests) | 669 ms |
| | 7 Step_List length bound | 15 ms | | |
| | 8 Mirroring | 23 ms | | |
| `route-link.property.test.ts` | 9 Route_Link round trip | 14 ms | 21 ms (2 tests) | 466 ms |
| | 10 Route_Link parsing never throws | 5 ms | | |
| `voice.property.test.ts` | 11 Voice lines (10 tests) | 1 to 8 ms each | 23 ms | 511 ms |

Property 2 is an example check on the shipped map (in
`tests/engine-support.test.ts`), as the design says, and is not a
generated property.

## Measured speeds

### Route time

`npm run route-time` (re-run for this report), on the real
`clinic.map.json` (13 roads, 22 places), 20 untimed warm-up calls and 500
timed `setDestination` calls, 0 calls without a route:

| Median | 95th percentile | Max | Mean |
| --- | --- | --- | --- |
| 0.057 ms | 0.127 ms | 3.620 ms | 0.074 ms |

This is the route time on a 13-road map. It says nothing about a
5,000-road map; that measurement belongs to the kit and to the City Run
report, not to this application.

### Frame time

The E2E spec `e2e/frame-time.spec.ts` (re-run in the E2E_Suite above),
route entrance to pharmacy, position moving, 479 frames each:

| Project | Median | 95th percentile | Max | Mean |
| --- | --- | --- | --- | --- |
| desktop 1280 by 800 | 16.70 ms | 16.70 ms | 16.80 ms | 16.67 ms |
| phone 375 by 667 | 16.70 ms | 16.70 ms | 16.80 ms | 16.67 ms |

Both rows are the same number to the digit. The spec measures the gap
between `requestAnimationFrame` callbacks, and headless Chromium here
runs at 60 Hz, so the numbers show that no frame was dropped (no gap
above 16.8 ms) during the run. They do not show how much time the draw
itself takes, because the draw is far under 16.7 ms and hidden by the
60 Hz cadence. Read them as "the page keeps up with 60 Hz on this
machine", not as a draw cost.

## Hook check

Re-run by hand (the Kit_Hooks do not fire here; the repository root is
the workspace folder). Both passed, exit code 0; the commands and output
are appended with the date to `docs/hook-log.md`:

- `check-map-file`: `Map file ../apps/room-finder/maps/clinic.map.json loads: 13 roads, 1 road left out because it crosses a blocked area.`
- `kit-tests-after-task`: `Kit tests passed: 2 checks ran (engine, kit).`

## Kit_Defects

None. KD1 and KD2 do not exist. KE1 was the planned export of the turn
helpers, commit `f993199`, and is not a defect. The one reserved
Kit_Defect fix commit was not used.

## Decisions for the user

1. **Default start at the entrance.** On load the position is the
   `entrance` Room, so a route can be asked for before the visitor has
   said where they are. The spec says the visitor says where they are.
   Decide whether the start should stay empty until chosen, or stay at
   the entrance (current behaviour).
2. **"units" instead of metres.** The engine has no scale option, only
   `distanceUnitLabel`, and the guidance sentence must stay unchanged, so
   a metre scale cannot be applied. Commit `430cf3f` sets the label to
   "units" (guidance reads like "Turn left in 460 units"). This claims no
   real length, but it is not a friendly word for a visitor. The
   alternatives are a kit scale option (a kit change, needing your
   approval) or keeping "units".
3. **Layout findings F5, F6 and F9 are left open, and `tasks.md` had no
   tasks for them.** From `docs/early-look.md`:
   - F5: label overlaps between neighbouring rooms; at 375 px some
     labels are dropped where rooms are close. Needs more space in the
     top and bottom rows of `clinic-layout.ts`.
   - F6: rooms sit on the corridor lines, so the route runs through some
     room boxes. A fix moves room positions, the picture and the map
     together.
   - F9: the start heading is fixed at 0 (facing right), so the first
     guidance line can say "Turn left" while the arrow points along a
     straight corridor.
   These need a new task or a spec amendment; none was made. Decide
   whether to add them.
4. **Test probe camera is always `null`; requirement 13.11 is only
   partly met.** `FullMapHandle` has no camera getter, so the probe
   cannot read the camera and reports `camera: null` in every snapshot.
   The rest of the probe (position, destination, route length, Steps,
   reroute count, `setPosition`, `getPlaces`) works. Decide whether to
   add a camera getter to the kit (one more kit change, uses the one
   reserved kit commit slot, and needs docs, steering and tests updated)
   or to accept the gap.

## Not done or not verified

- Only Chromium was tested. No Firefox, no Safari, no mobile browser.
- Real-device touch was not tested. The touch check is a Playwright
  touch event at 375 by 667 in desktop Chromium, not a finger on a
  phone.
- No screen reader was tried (no NVDA, JAWS, VoiceOver or TalkBack). The
  Live_Region, labels and focus order are checked by DOM tests only.
- WCAG AA contrast is checked for text and for lines by computed values
  (palette tests and the E2E contrast spec). No full accessibility audit
  tool was run.
- The E2E rule that the specs fail when the page is broken was not
  mutation-checked. No spec was run against a deliberately broken page.
- Frame time is the 60 Hz callback gap, not the draw cost (see above).
  Route time was measured on the 13-road clinic map only.
- Requirement 13.11 is only partly met (camera always null; see
  Decisions, item 4).
- F5, F6 and F9 are open (see Decisions, item 3), and the picture still
  shows each room name next to the kit's own label (F4 reduced it from
  overlapping to double, not to single).
- The map is written by `npm run make-map` from hand-written
  Layout_Data, not made in the maker (Block F does not exist yet).
- The hooks were run by hand, not fired by Kiro.
- Task 8.3 is marked in progress in the committed status files (see the
  git status section).

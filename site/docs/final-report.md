# Landing page: final report

Branch `wip/build`. Checks ran at the repository state of commit `5e18196`, before this report was committed.

## Commits since the spec amendment (`git log --oneline 7c39d04^..HEAD`)

```
5e18196 Site: add one map three views section
ffde820 Site: add browser check for block the road
3cbe240 Site: add block the road button with live lines
55e6358 Site: add street closure with round trip property test
6209742 Site: add sub-path browser check for all four pages
33d2494 Build: add one-command site build with failure handling
028a089 Site: add browser check for hero framing at two sizes
760f970 Site: read the hero camera from other rows when the centre has none
66ec67c Site: show distances in m and keep the kit's place keys
07c3935 Site: frame the hero close, vehicle low, camera inside the map
f32587e Site: make the hero full bleed with a dark gradient band
4dda783 Spec: relax four-block zoom where no empty ground forbids it
87242de Site: add hero framing core with clamp property test
7c39d04 Spec: amend landing page for hero framing and shorter plan
```

## Build

`npm run build:site` at the root: exit 0. City Run, Room Finder, the maker and the landing page built; `dist-site/` holds 13 files.

## Default suite (each suite its own command)

| Suite | Command | Passed | Failed | Skipped | Seconds |
| --- | --- | --- | --- | --- | --- |
| site/ | `npm test` | 213 | 0 | 0 | 12.4 |
| kit/engine | `npm test` | 1355 | 0 | 0 | 31.2 |
| kit/ | `npm run test:kit` (`kit/` has no `test` script; this is its suite) | 72 | 0 | 0 | 12.8 |
| apps/city-run | `npm test` | 443 | 0 | 0 | 5.3 |
| apps/room-finder | `npm test` | 307 | 0 | 0 | 4.5 |
| kit/maker | `npm test` | 485 | 0 | 0 | 3.3 |

Seconds are the runner's own duration. Each suite ran alone, one after the other.

## Browser checks (`npm run test:e2e` in `site/`, 28 checks: 25 passed, 3 failed)

| Spec | Desktop (1280x800) | Phone (375x667) |
| --- | --- | --- |
| block-the-road | passed (3 checks) | passed (3 checks) |
| sub-path | passed (7 checks) | passed (7 checks) |
| hero-framing | 1 failed, 4 passed | 2 failed, 3 passed |

The three failing checks, all in `hero-framing.spec.ts`. Nothing was skipped or loosened.

1. Desktop, "the vehicle stays on the canvas ... while it drives": the vehicle was off the canvas in 29 of the samples (expected 0), near the east edge of the map.
2. Phone, "vehicle row, blocks across ...": the vehicle row was 0.311 to 0.411 of the canvas height (required 0.55 to 0.65).
3. Phone, "the vehicle stays on the canvas ... while it drives": the vehicle row was 0.311 to 0.528 while driving (required 0.55 to 0.65).

Cause: Requirements 2.4 and 1.9 (vehicle low, about four blocks across) conflict with the no-empty-ground clamp of Requirements 1.11 and 1.12. Where the vehicle is near a map edge, the clamp moves the camera so that no ground outside the map shows, and the vehicle leaves the 0.55 to 0.65 row or the canvas. At 375x667 the clamp also allows only about 2 blocks across instead of 4. This needs an owner decision: relax 2.4/1.9 near edges, or allow a margin of empty ground. The preview server used by the checks was stopped afterwards.

Evidence written by these runs is under `site/docs/framing/` (JSON measurements and screenshots) and is committed with this report.

## Changes inside the kit, the applications and the maker

- One change outside `site/`: commit `796949e` "City Run: export the Hero view options" adds the line `export const HERO_VIEW_OPTIONS` to `apps/city-run/src/views.ts` (K1), with `apps/city-run/tests/hero-view-options.test.ts`. It predates the spec amendment commit, so it is not in the list above.
- No `base` line was needed in any Vite config.
- No other commit since `7c39d04^` touches `apps/` or `kit/`. All other changes are in `site/`, `scripts/`, the root `package.json`, `.gitignore` and `.kiro/`.

## Pre-commit `git status`

Taken right before the report commit, with the report and the task marks not yet staged:

```
On branch wip/build
Changes not staged for commit:
	modified:   .kiro/specs/landing-page/tasks.md
	modified:   .kiro/specs/landing-page/tasks.meta.json
	modified:   site/docs/framing/drive-1280x800.json
	modified:   site/docs/framing/drive-375x667.json
	modified:   site/docs/framing/edge-bottom-1280x800.png
	modified:   site/docs/framing/edge-bottom-375x667.png
	modified:   site/docs/framing/edge-left-1280x800.png
	modified:   site/docs/framing/edge-left-375x667.png
	modified:   site/docs/framing/edge-right-375x667.png
	modified:   site/docs/framing/edge-top-1280x800.png
	modified:   site/docs/framing/edge-top-375x667.png
	modified:   site/docs/framing/first-screen-375x667.png
	modified:   site/docs/framing/measured-1280x800.json
	modified:   site/docs/framing/measured-375x667.json
	modified:   site/docs/framing/vehicle-row-1280x800.png
	modified:   site/docs/framing/vehicle-row-375x667.png
no changes added to commit (use "git add" and/or "git commit -a")
```

The framing files were regenerated by the browser run above. `tasks.md` and `tasks.meta.json` hold the status marks, which are committed only at this checkpoint.

## Out of scope (built later by the owner)

The two app cards, Draw your own (with the Replay), In the box (with the counts script), the Footer, the timing harness, and the final measurements. `main` holds a list of Sections, so each can be added as a further Section.

## Not done or not verified

- **Framing conflict:** the three failing checks above. The owner must decide between Requirement 2.4/1.9 and the clamp of 1.11/1.12.
- **Blocks across at 375x667:** about 2 instead of 4, because of the clamp.
- **Street closure wording:** the requirement says `getBlockedRoads` lists exactly the closed road. The City Run map already blocks 5 roads (lake and ridge), so the tests assert that the closure adds exactly one. The requirement wording needs an amendment.
- **Tab focus:** that Tab leaves the canvas was checked only by a source scan and the kit's key binding, not in a browser.
- **No-way click:** the flat-map click and the on-screen no-way message in the three views are tested in Node only, not in a browser.
- **After a no-way click in the three views,** the vehicle stands still until a reachable place is chosen.
- **Sub-path spec:** it ignores one class of aborted HEAD fetch.
- **Header text:** the site name "Cartomancer" was added to Page_Voice for the header. The reviewer should confirm it.
- **Frame time and drag or pinch feel** were not measured.

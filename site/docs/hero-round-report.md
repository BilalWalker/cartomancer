# Hero round report (task 13)

## git status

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
  modified:   site/docs/framing/edge-right-1280x800.png
  modified:   site/docs/framing/edge-right-375x667.png
  modified:   site/docs/framing/edge-top-1280x800.png
  modified:   site/docs/framing/edge-top-375x667.png
  modified:   site/docs/framing/first-screen-1280x800.png
  modified:   site/docs/framing/first-screen-375x667.png
  modified:   site/docs/framing/vehicle-row-1280x800.png
  modified:   site/docs/framing/vehicle-row-375x667.png
```

The spec files and the framing screenshots are staged with the report
in this commit. The working tree is clean after the commit.

## Commits in this round (tasks 13.1–13.5)

```
2e8d616  Site: add property timing script and hero frame-time check
c4523ab  Site: scroll on wheel and one finger, zoom and pan on request
1d50b90  Site: open the hero close on the vehicle from the first frame
d2f7389  Site: drop the map clamp, keep the vehicle on its row
b4faff3  Spec: amend landing page for touch scroll and two-finger pan
77b7947  Spec: amend landing page for wheel, opening and framing
```

## Default_Suite results

Each suite was run with its own `npm test` call.

| Package         | Test files | Tests | Passed | Failed | Skipped | Time (s) |
|-----------------|-----------|-------|--------|--------|---------|----------|
| kit/engine      | 128       | 1355  | 1355   | 0      | 0       | 6.86     |
| kit (scripts)   | —         | 72    | 72     | 0      | 0       | 7.12     |
| apps/city-run   | 57        | 443   | 443    | 0      | 0       | 4.02     |
| apps/room-finder| 42        | 307   | 307    | 0      | 0       | 1.89     |
| kit/maker       | 44        | 485   | 485    | 0      | 0       | 2.30     |
| site            | 33        | 230   | 230    | 0      | 0       | 2.14     |

All six Default_Suites pass. Total time across all packages: 24.33 s.

## Browser suite results (site/ `npm run test:e2e`)

51 checks, 0 failed, 0 skipped. Run time: 3.9 minutes.

The 51 checks include every check from before task 13 (28 checks) plus
the new checks added in this round:
- hero-opening.spec.ts (6 checks, desktop and phone)
- hero-wheel.spec.ts (5 checks, desktop)
- hero-touch.spec.ts (5 checks, phone)
- frame-time.spec.ts (2 checks, desktop and phone)

No check was skipped. No limit was raised.

## Hero frame time

Measured in the browser suite (`site/e2e/frame-time.spec.ts`), 300
consecutive frames after 60 warm-up frames. Limit: median ≤ 17 ms.

| Viewport     | Frames | Median   | p95      | Max      | Mean     | Pass? |
|-------------|--------|----------|----------|----------|----------|-------|
| 1280 × 800  | 300    | 16.70 ms | 16.80 ms | 16.80 ms | 16.67 ms | ✓     |
| 375 × 667   | 300    | 16.70 ms | 33.40 ms | 50.10 ms | 20.33 ms | ✓     |

Both medians are within the 17 ms limit.

## Property timing (`npm run test:timing`)

The timing script runs each property test alone and with three suites
at once, asserts each is under 1 000 ms.

**FAIL: 4 test runs exceeded 1 000 ms.**

The two failing property tests are:

- `street closure: returns to the original map after every opening`
  (Property 2, `site/tests/street-closure.property.test.ts`)
  - `[together-2]`: 1 056 ms
  - `[together-3]`: 1 102 ms

- `hero vehicle simulation: sets a first destination before any frame
  and a new, different one on every arrival`
  (vehicle-sim property, `site/tests/vehicle-sim.test.ts`)
  - `[together-2]`: 1 278 ms
  - `[together-3]`: 1 055 ms

The "alone" run of both tests is under 1 000 ms (561 ms and 533 ms
respectively). Both tests exceed the threshold only under concurrent
load (`together-2` and `together-3`). The limit has not been raised;
the failures are reported here as required.

## Changes inside kit, applications and maker

**Changes outside `site/`:**

- `apps/city-run/src/views.ts` — one export line `HERO_VIEW_OPTIONS`
  added in task 2.1 (commit `796949e City Run: export the Hero view
  options`). No other change.

No change was made to `kit/engine/`, `kit/maker/`, `apps/room-finder/`
or any shared kit file in this round.

## Task 13.1: which case applied

The kit's own ground colour (map style `ground` from City Run's
palette) was drawn by the kit wherever the camera shows outside the
map. No new palette token was needed. The `.hero-canvas` background
was not added.

## Task 13.2: which case applied

The gate alone (Framed_Gate `data-framed`) carried the requirement.
The fall-back camera was not needed: the first framed draw already had
the Vehicle on its row, so the first frame visible to the user was
always correctly framed.

## Build

`npm run build:site` from the repository root: all four builds pass,
13 files in `dist-site/`.

## Not done / not verified

The following items are out of scope for the current plan and will be
built by the owner as further sections:

- Two app cards section
- "Draw your own map" section (with Replay)
- "In the box" section (with Counts_Script)
- Footer
- Accessibility pass as a separate task
- Final timing harness measurements and input-handling measurements

**Not verified** (failing check not hidden, limit not raised):

- Property timing: `street-closure` and `vehicle-sim` property tests
  each exceed 1 000 ms when run with three concurrent suites
  (see "Property timing" section above).

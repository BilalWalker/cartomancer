# Implementation Plan: Landing Page

## Overview

The Landing_Page is built in `site/` in five phases, with stops where the reviewer must reply before work goes on:

1. **Phase 1, the Hero.** Spec amendment (after approval), the one City Run export line (K1), `site/` scaffold, Page_Voice and palette, the pure core pieces the Hero needs, the Hero DOM, then the **Early_Look**. STOP after the Early_Look; no other Section is built before the reviewer replies.
2. **Phase 2 (only after the reply).** Counts, the root Site_Build, the sub-path browser check, the Hero frame-time measurement, the input-handling harness, then **CHECKPOINT 1**. STOP and report.
3. **Phase 3 (only after the reply).** Block the road, One map three views, Two apps one kit, In the box, Footer, accessibility pass, timing harness, Playwright checks, static and offline check.
4. **Phase 4.** Draw your own, put last. **FIRST TO CUT.** A fallback sub-task (a still of a small map with the button) is kept as an alternative.
5. **Phase 5.** Final measurements, cut-list review and the **FINAL CHECKPOINT**. STOP and report.

The design refers to the task ids of this file for the Early_Look (7.1), the Site_Build (8.4), the counts scan (8.1), the Visibility_Gate (5.5) and the Replay (23.x).

## Working rules

- **Budget.** Stop and report at 200 credits in total for this spec, wherever the work is (59 were spent on the spec itself). This is a work constraint; no report lists a credit figure. A report says only that the stop happened.
- **Cut order if the budget is tight.** First reduce Draw your own to a still (task 23.5). Then reduce the live card previews to one frame each. Never cut the Hero, Block the road, the three views or the build command. The constraint is repeated at each checkpoint task.
- Each task ends with its own commit holding code and its tests together. Sub-tasks of different parent tasks never share a commit. A task that grows is committed in several working steps. Every commit builds and passes the Default_Suite.
- Commit subject `Area: what changed`, at most 72 characters. Body wrapped at 72 characters, saying why the change was made and how it was verified. Branch `wip/build` only; never switch branches or touch `main`. Stage by path (`git add <path>`), never `git add -A` or `git add .`. No attribution lines. Never push. Never use `git reset`; fix staging with `git restore --staged <path>`.
- A spec amendment is ONE commit for `requirements.md`, `design.md` and `tasks.md` together.
- Status marks in this file and in `tasks.meta.json` are committed only at checkpoints (tasks 12.1 and 25.1).
- **Changes outside `site/` and the repository root build files.** Only one is planned: the `HERO_VIEW_OPTIONS` export line in `apps/city-run/src/views.ts` (K1, task 2.1). No other change inside `kit/`, `apps/` or `kit/maker/` is allowed except an export line (Requirement 12.4) or a kit defect fix (Requirement 12.3). Each such change is its own commit and is listed in every checkpoint report.
- Every property test runs alone in under 1 second and also in under 1 second while three suites run at the same time, with at least 100 generated cases. No test is skipped, no time limit raised, no threshold loosened (Requirement 18.8). A check that cannot pass is reported plainly (Requirement 18.9).
- The Default_Suite stays under 60 seconds and holds no browser checks. Playwright checks run as a separate command (`npm run test:e2e` in `site/`).
- Logic reads no system clock. Only `site/src/dom/frame-loop.ts` and `site/src/dom/main.ts` may read it.
- Shell use: one command per call, no chains, no pipes. Files are created and edited with file tools.
- No existing game or commercial product is named in any file written by these tasks, including tests. No list of such names is kept anywhere.
- No task in this plan is optional. Tests belong to the commit of the code they test.

## Tasks

- [ ] 1. Spec amendment (to be done only after the reviewer approves decisions D1, D2 and D3)
  - [x] 1.1 Record the approved decisions in `requirements.md`, `design.md` and `tasks.md` in ONE commit. Do not start this task until the reviewer has replied to the decisions listed in the design under "Decisions made on the user's behalf". Amendments: **D1** replace "the kit's `mountTiltedView`" with "the kit's tilted full-map view" in Requirement 1.1 and 1.3 and in the glossary entries Hero and Live_Canvas (the One map three views Section keeps `mountTiltedView`; buildings in the Hero use the kit's default height factor). **D2** Requirement 6.1 becomes "the name of the place beside the street SHALL appear in the button label" (road `r-n-1-2-n-1-3`, place "Clock Hall"). **D3** check the closure line (`viewNotice` around the Engine's notice for the closed road) against Requirements 6.5 and 12.2 and record the result; if the reviewer wants a fixed City Run sentence instead, record that this needs its own amendment of Requirement 12.4. Also record **D4** (camera glide in `camera-return.ts`), **K1** (the export line), **K2** (destroy and remount on a Visibility_Gate loss) and the under-counting rule of the Counts scan, so the three documents agree. Run `validate_spec_format` on each document. Commit: `Spec: amend landing page for approved decisions`.
    - _Requirements: 1.1, 1.3, 6.1, 6.5, 12.2, 12.4_

- [ ] 2. City Run export line (K1)
  - [ ] 2.1 In `apps/city-run/src/views.ts` add one export line `export const HERO_VIEW_OPTIONS = { tiltAngleDegrees: TILT_ANGLE_DEGREES, blockDetail: BLOCK_DETAIL, playerMarker: "vehicle" } as const;`. Change no existing line. Add a test in `apps/city-run/tests/` that pins the shape: exactly the three keys, values equal to `TILT_ANGLE_DEGREES`, `BLOCK_DETAIL` and `"vehicle"`. Run `npm test` in `apps/city-run/`. Own commit, listed for every report. Commit: `City Run: export the Hero view options`.
    - _Requirements: 1.3, 1.4, 12.2, 12.4_

- [ ] 3. Site scaffold
  - [ ] 3.1 Create `site/` with `package.json` (scripts `build`, `dev`, `test`, `test:e2e`, `test:timing`, `typecheck`), `tsconfig.json` (strict), `vite.config.ts` (`base: "./"`, aliases `@kit` to `../kit/engine/src` and `@maker` to `../kit/maker/src`), `vitest.config.ts` (same aliases, Node environment), `playwright.config.ts` (projects for 1280 px and 375 px, Chromium), `index.html` (title only) and a smoke test that imports `Engine` through `@kit/index.js` and loads a tiny map. Commit: `Site: add project scaffold with kit aliases`.
    - _Requirements: 12.1, 16.2, 17.1_
  - [ ] 3.2 Add `dist-site/` and `site/src/generated/` to the root `.gitignore` and add `site/tests/gitignore.test.ts`: both entries present, `.kiro` not ignored (read from the real `.gitignore`). Commit: `Site: ignore site build output and generated counts`.
    - _Requirements: 17.9_

- [ ] 4. Page_Voice and palette
  - [ ] 4.1 Add `site/src/core/palette.ts` (colour tokens, `textPairs`, `linePairs`, header band colour) and tests: every colour is a valid hex; every text pair is at least 4.5 to 1 and every line pair at least 3 to 1 using the engine's `contrastRatio`; header band relative luminance at most 0.1; every non-neutral hue is within 20 degrees of a hue in City Run's or Room Finder's palette (`palette-hue.test.ts`); no `site/src` file other than the palette holds a colour literal (names the file); no `@font-face` rule or font file in `site/`. Commit: `Site: add palette file with contrast and hue tests`.
    - _Requirements: 4.7, 13.3, 13.4, 13.5, 13.6, 13.9, 14.7_
  - [ ] 4.2 Add `site/src/core/page-voice.ts` with the `PageVoice` functions listed in the design (headline of 1 to 6 words, one sentence of 1 to 25 words, no-destination line, street-open line, button labels, three-view labels, card sentences and alternatives, footer credits, skip link label). Tests: every sentence non-empty and within its word or character limits; no other `site/src` file holds a string equal to a Page_Voice entry (names the file and the entry); the page names no existing game or commercial product (a source scan that keeps no word list of such names; it checks that the file contains only text the Page_Voice produced); `no-copies.test.ts` scans for the literal `TILT_ANGLE_DEGREES = 50`. Commit: `Site: add Page_Voice file with source scans`.
    - _Requirements: 4.1, 4.2, 11.3, 11.4, 13.1, 13.2, 13.8, 12.2_

- [ ] 5. Pure core and small DOM helpers for the Hero
  - [ ] 5.1 Add `site/src/core/next-place.ts` (`pickNextPlace` with injected `canReach` and `rng`; no clock, no DOM). Unit tests: one place, two places, none reachable, the place just reached excluded. Same commit as 5.2. Commit: `Site: add next-place picker with property test`.
    - _Requirements: 2.1, 2.5, 2.7, 2.8, 18.1_
  - [ ] 5.2 Write property test for the next place.
    - **Property 1: Next destination differs and is reachable**
    - Runs under 1 second alone and under 1 second with three suites at the same time; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 2.5, 18.2**
  - [ ] 5.3 Add `site/src/core/lake-line.ts` (point in polygon over the `lake` blocked area read from `engine.getMap()`; returns `noWay("lake", message)` from City Run's voice). Unit tests on the real City Run map: a point in the lake gives the lake line, a point on a road does not. Same commit as 5.4. Commit: `Site: add lake line with property test`.
    - _Requirements: 4.6, 12.2_
  - [ ] 5.4 Write property test for the lake click.
    - **Property 6: Lake click always gives the lake line**
    - Runs under 1 second alone and with three suites at once; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 4.6**
  - [ ] 5.5 Add `site/src/dom/visibility-gate.ts` (`createVisibilityGate`, combining an `IntersectionObserver` entry and `document.visibilityState`; `isVisible`, `onChange`, `destroy`). Tests with a fake observer and a fake document: `isVisible` combines both, `onChange` fires once per transition, `destroy` unsubscribes. Commit: `Site: add visibility gate`.
    - _Requirements: 5.3, 5.4, 5.5, 7.4, 8.8, 15.5_
  - [ ] 5.6 Add `site/src/core/announce-throttle.ts` (`announceThrottled(el, text, nowMs)`: at most one write per 2 seconds, none when the text is unchanged) and `site/src/dom/live-region.ts`. Tests: unchanged text, two changes within 2 seconds, a change after 2 seconds. Commit: `Site: add throttled live region announcements`.
    - _Requirements: 14.6, 6.11_
  - [ ] 5.7 Add `site/src/dom/camera-return.ts` (D4): after 2 seconds without camera input, glide to the Vehicle in 1 second with `pan` calls, then `follow()`; a new gesture cancels the glide. Tests with a fake clock and a fake handle: starts after 2 s idle, cancels on new input, ends at `follow()` within 1 s. Commit: `Site: add camera return to the vehicle`.
    - _Requirements: 3.8, 3.9_

- [ ] 6. Hero DOM
  - [ ] 6.1 Add the page shell: `index.html` landmarks, skip link, header band, headline, sentence, Guidance_Line directly below the headline, the three buttons in the order "Play City Run", "Find a room", "Draw your own map" with relative links to `../city-run/`, `../room-finder/` and `../maker/` (a missing target shows the Page_Voice message in the Guidance_Line), `src/styles.css` (system fonts, 18 px body text, headline at least 32 px at 1280 and 24 px at 375, 44 px targets, visible focus marks, no sideways scroll at 375), `src/dom/frame-loop.ts` and `src/dom/main.ts` (the only files that read the clock). Tests on the built `index.html` text and styles: order of elements, button labels and order, relative links, no leading slash or scheme. Commit: `Site: add hero page shell with headline and buttons`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.7, 4.8, 13.7, 14.1, 14.2, 14.3, 14.4, 14.8, 16.2, 17.5_
  - [ ] 6.2 Add `site/src/dom/hero.ts` mount: load the City Run map text with `?raw` into the Hero_Engine, call `mountFullMap(canvas, engine, { tilted: true, ...HERO_VIEW_OPTIONS })`, `follow()`. A `loadMap` error shows City Run's `mapLoadError` message in the Hero area with nothing drawn; a `ViewError` shows `viewError(message)` and leaves other Sections working. Tests with a fake `mountFullMap`: the options passed equal `HERO_VIEW_OPTIONS`, error routing for both failures, the map text is the same text City Run loads. Commit: `Site: mount the tilted hero view on the City Run map`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 12.1, 12.2, 12.6_
  - [ ] 6.3 Add the Vehicle simulation in `hero.ts`: `FixedStepper`, `driveStep` and `autopilotControls` imported from City Run, one `feedPosition` per frame with a timestamp passed in by the frame loop, first destination set within one frame of the first draw, a new destination from `pickNextPlace` within one frame of arrival, the no-destination and nowhere-to-drive lines in the Guidance_Line. Tests with a fake frame loop and fake clock: one `feedPosition` per frame, arrival gives a new, different destination, the two error lines, no clock read outside `frame-loop.ts` and `main.ts` (a source scan). Commit: `Site: drive the hero vehicle with the autopilot`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_
  - [ ] 6.4 Add Hero interaction: the full map's drag, wheel and pinch (no page scroll during a drag), click or tap on a place or road sets the destination, the Guidance_Line updates within one frame, a click with no route shows the Engine's no-way line through City Run's voice and keeps the earlier route for at least 3 seconds, a click on the lake shows the lake line within 100 ms and does not navigate, `camera-return.ts` wired in, keyboard keys (arrows, plus, minus, Tab between places, Enter), a visible focus indicator and the place name announced. Tests with a fake handle and fake engine: selection paths, no-way keeps the earlier route, lake line, announcement through the throttle. Commit: `Site: add hero interaction, lake line and keyboard`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.10, 3.11, 3.12, 4.6, 14.6_
  - [ ] 6.5 Add reduced motion: read `prefers-reduced-motion` once in `main.ts`; when set, draw one still frame, do not run the Autopilot, show a keyboard-focusable Play button that starts the Autopilot and the follow within 1 second, and run no CSS animation or transition in the page chrome. Tests: still frame and no `feedPosition` before Play, Play by pointer, Enter and Space, the CSS has no animation under the media query. Commit: `Site: add reduced motion still frame and Play button`.
    - _Requirements: 1.8, 5.1, 5.2, 14.10_
  - [ ] 6.6 Add visibility gating and resize: on a Visibility_Gate loss destroy the handle, draw 0 frames and advance 0 steps; on return remount on the same canvas, call `follow()`, and add no hidden time to the simulation (no reroute caused by the pause); a hidden tab loaded and then shown draws its first frame within 1 second; a `ResizeObserver` resizes the canvas within 500 ms and keeps the Vehicle and route. Tests with the fake gate and clock: no frames while hidden, first resumed frame advances by one normal step at most, no reroute, resize keeps position. Commit: `Site: pause hero when hidden and resize without reset`.
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 15.5_

- [ ] 7. Early look (STOP)
  - [ ] 7.1 Early_Look. Build the page, open it in a real Chromium window at 1280 by 800 and at 375 by 667, take screenshots into `site/docs/early-look/`, and write `site/docs/early-look.md` with what was seen: the live map drawn and the Vehicle moving, headline and sentence readable on the dark band, the three buttons, the camera following within the central 20 percent, building height (the kit's default factor, D1), touch targets, sideways scroll, and anything that looks wrong. Fix nothing beyond what blocks the look; list each finding with the task that will handle it. Report to the reviewer and **STOP: do not start any other Section until the reviewer has replied.** Budget: stop and report at 200 credits in total for this spec, wherever the work is (59 were spent on the spec itself). The report says only that the stop happened if it was reached. Commit: `Site: record early browser look with screenshots`.
    - _Requirements: 19.1, 19.8_

- [ ] 8. Phase 2: counts and the Site_Build (only after the reviewer's reply to the Early_Look)
  - [ ] 8.1 Add `site/scripts/counts-scan.ts` (`scanRepository(root): Counts`: every `*.test.ts` outside `node_modules`, `dist`, `dist-site` and `.work`; conservative counting, never more than the cases that exist (Requirement 10.5): a case is one `it(` or `test(`; `it.each(` and `test.each(` count the rows of a literal array and 1 otherwise; spec count is folders under `.kiro/specs/` with `requirements.md`, `design.md` and `tasks.md`) and `site/src/core/counts-types.ts`. Unit tests on a fixed, hand-counted sample set, and that the universe equals the folders in the design. Same commit as 8.2. Commit: `Site: add repository counts scan with property test`.
    - _Requirements: 10.5, 10.6_
  - [ ] 8.2 Write property test for the counts scan.
    - **Property 5: Counts scan never overstates**
    - Runs under 1 second alone and with three suites at the same time; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 10.5**
  - [ ] 8.3 Add `site/scripts/counts.ts` (vite-node; writes `site/src/generated/counts.json`; prints a plain message naming what could not be read and exits non-zero without writing a partial or old file). Tests: success writes both numbers, a failing root writes no file and exits non-zero. Commit: `Site: add counts script with failure handling`.
    - _Requirements: 10.5, 10.8, 17.3, 17.4_
  - [ ] 8.4 Add `scripts/build-site.ts` and the root `package.json` script `build:site` (with `vite-node` as a root dev dependency): run the counts script first (stop on failure), build City Run, Room Finder, the maker and `site/` in turn, assemble `dist-site/` with the page at the root and `city-run/`, `room-finder/`, `maker/` below it, verify each entry page exists, and on any failure print which build failed, exit non-zero and delete any partial `dist-site/`. A second run without source changes gives the same set of files. No source file outside build output is changed. Tests: a fake runner covering success, a failing counts script, a failing build (no partial folder, non-zero exit), and the same file set on a second run. Commit: `Build: add one-command site build with failure handling`.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.11_

- [ ] 9. Sub-path browser check
  - [ ] 9.1 Add `site/e2e/sub-path.spec.ts`: a Node `http.createServer` in `beforeAll` serves `dist-site/` under a prefix at least 2 folder levels deep (for example `/demo/kit/`); the spec opens the landing page, City Run, Room Finder and the maker and asserts for each zero failed requests (error status or not completed) and zero uncaught page errors. Run it with `npm run test:e2e`. Commit: `Site: add sub-path browser check for all four pages`.
    - _Requirements: 16.2, 17.2, 17.10_

- [ ] 10. Hero frame-time measurement
  - [ ] 10.1 Add `site/e2e/frame-time.spec.ts`, following `apps/city-run/e2e/frame-time.spec.ts`: collect `requestAnimationFrame` gaps at 1280 px and 375 px, at least 60 warm-up frames and at least 300 measured frames per width, drop the first, report median, p95, max and mean, write JSON under `site/test-results/`. Assert `median <= 17` per width. A failing width is reported plainly with the measured value; the limit is not raised. Commit: `Site: measure hero frame time at two widths`.
    - _Requirements: 15.1, 15.2, 15.3, 15.6, 15.7_

- [ ] 11. Input-handling harness
  - [ ] 11.1 Add `site/e2e/input-latency.ts` (helper) and `site/e2e/input-latency.spec.ts`: measure the time from a real key press or click to the next completed frame that shows its effect (read through a test probe behind a `?test` query flag in `main.ts`, as City Run and Room Finder do), report the longest value, assert at most 100 ms. Now run against the Hero with every Live_Canvas that exists; task 20.5 runs it again with three canvases visible. A value above 100 ms is reported and the limit is not raised. Commit: `Site: add input handling time check`.
    - _Requirements: 15.4, 15.6, 15.8_

- [ ] 12. CHECKPOINT 1 (STOP and report)
  - [ ] 12.1 Checkpoint 1 report. Run the Default_Suite (`npm test` in `site/`, and the suites of `kit/engine`, `kit/`, `apps/city-run`, `apps/room-finder` and `kit/maker`, each as its own command), the browser checks as a separate command, and `npm run build:site` from the root. Write `site/docs/checkpoint-1-report.md` with: the real `git status` output, the commit list, test results (passed, failed and skipped counts and the run time in seconds), measured speeds (route time and view frame time on the generated 5,000-road map in milliseconds, the Hero median frame time at 1280 and 375, frames measured, longest input-handling time), the changes inside the kit, the applications and the maker (the K1 export line, plus any other, each its own commit), everything "not done" or "not verified", and the Section that would be cut first with a one-sentence reason (Draw your own). A failing check is named plainly. Mark finished tasks in this file and in `tasks.meta.json` and commit the marks with the report. Budget: stop and report at 200 credits in total for this spec, wherever the work is (59 were spent on the spec itself). No credit figures in the report. **STOP: do not start Phase 3 until the reviewer has replied.** Commit: `Site: add checkpoint 1 report and task status`.
    - _Requirements: 15.6, 15.7, 15.8, 19.2, 19.4, 19.5, 19.8_

- [ ] 13. Phase 3: Block the road (only after the reviewer's reply to Checkpoint 1)
  - [ ] 13.1 Add `site/src/core/street-closure.ts` (`CLOSED_ROAD_ID = "r-n-1-2-n-1-3"`, `CLOSURE_PLACE_ID = "clock-hall"`, `withStreetClosed(mapText)` adding one `wall` polygon across the middle of that road, x 94 to 106, y 290 to 310). Unit tests on the real City Run map: `getBlockedRoads()` lists exactly `CLOSED_ROAD_ID`, every place stays reachable from the depot, `clock-hall` exists. Same commit as 13.2. Commit: `Site: add street closure with round trip property test`.
    - _Requirements: 6.2, 6.3, 6.4, 6.10_
  - [ ] 13.2 Write property test for the closure round trip.
    - **Property 2: Street closure round trip**
    - Runs under 1 second alone and with three suites at the same time; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 6.2, 6.3, 6.10, 18.2**
  - [ ] 13.3 Add `site/src/dom/block-the-road.ts`: one button whose label names the place beside the street and says whether the next press closes or opens it (the place name read from `engine.getPlaces()`), `aria-pressed`, Enter and Space, visible focus. A press loads the changed map text (or the original text kept in a variable) within 100 ms, then feeds the Vehicle position and sets the previous destination again, because `loadMap` clears them. Closed line: `viewNotice(<message of the Engine notice for CLOSED_ROAD_ID>)`, read from `engine.getBlockedRoads()`, no new sentence typed. Open line: `pageVoice.streetOpen()`. No way after closing: `noWay("other", engineMessage)`, no route drawn, a new destination with a route set if one exists, the button stays usable. Every change announced in the polite live region. Tests: each line and its source, replan within 500 ms on a fake clock, the new route avoids the closed road, no way to the destination and no way to any place, repeated close and open ends with the original map. Commit: `Site: add block the road button with live lines`.
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.11, 6.12, 12.2_

- [ ] 14. One map, three views
  - [ ] 14.1 Add `site/src/dom/three-views.ts` and its Section: `mountMinimap`, `mountFullMap` (`tilted: false`) and `mountTiltedView` on three canvases, all on the same Hero_Engine, each labelled with its Page_Voice name and sentence as real text, gated by the Section's Visibility_Gate (0 frames and 0 simulation steps while hidden, resume within 1 frame), a plain no-way message and no route line when no way exists, one under the other at 375 px with no sideways scroll. Tests with fake mounts: all three read the same engine instance, labels are text, gate stops and resumes, no-way message. Commit: `Site: add one map three views section`.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8_

- [ ] 15. Two apps, one kit
  - [ ] 15.1 Add the card shell and the City Run card in `site/src/dom/cards.ts`: exactly two cards in the order City Run then Room Finder, each with name, one sentence of at most 140 characters, a Text_Alternative of 1 to 150 characters, one relative link reachable in tab order; the City Run preview is a small `Engine` on the City Run map text with `mountTiltedView` showing ground, roads and the player marker, drawn only while Visible. Tests: card count and order, limits, relative link, no frame when not Visible, fits at 375 px. Commit: `Site: add cards section with City Run preview`.
    - _Requirements: 8.1, 8.2, 8.6, 8.7, 8.8, 8.9, 8.10_
  - [ ] 15.2 Add the Room Finder card preview: a small `Engine` on `clinic.map.json?raw`, the floor plan picture from `clinic-floor-plan.svg?url` decoded with Room Finder's `decodePicture`, `mountFullMap` with a fixed route from `ENTRANCE_ID` to one room, one route line and one room name visible. If the picture or map fails to load, the card shows its Text_Alternative in place of the preview, keeps its name, sentence and link, and shows no broken-image icon. Tests with a failing decoder and a failing map: fallback text shown, link kept; success draws the picture and the route. Commit: `Site: add Room Finder card preview with fallback`.
    - _Requirements: 8.3, 8.4, 8.5, 8.6_

- [ ] 16. In the box
  - [ ] 16.1 Add `site/src/core/code-sample.source.ts` (exactly eight lines, imports only from `@kit/index.js`, reads no clock, passes timestamp 0) and `site/tests/code-sample.test.ts`: the module is run on the City Run map and returns a `Route` for `clock-hall`; `findRoute("not a map", ...)` returns `undefined`; the `?raw` text has exactly eight lines and imports only from the public entry; the code block on the built page equals the raw text character for character. Commit: `Site: add executed code sample for the in the box section`.
    - _Requirements: 10.2, 10.3, 10.4, 10.9, 12.1_
  - [ ] 16.2 Add the In the box Section: exactly four blocks in the order engine, views, maker, `.kiro` folder (title and a description of at most 30 words each, from the Page_Voice), the Code_Sample text imported with `?raw`, and the test and spec numbers read from the generated `counts.json` by a static import (no request, nothing typed by hand). Tests: four blocks in order, word limits, no hand-typed numbers (a source scan), the page shows the numbers of the counts file. Commit: `Site: add in the box section with counts and code sample`.
    - _Requirements: 10.1, 10.2, 10.6, 16.3_
  - [ ] 16.3 Add `site/tests/counts-match.test.ts`: call `scanRepository` itself and assert that the rendered page text contains exactly those two numbers, failing with a message that names the figure that differs. Commit: `Site: test that page counts match the repository scan`.
    - _Requirements: 10.5, 10.7_

- [ ] 17. Footer
  - [ ] 17.1 Add the Footer: "MIT" as a link to the licence file at the repository root, exactly one repository link with link text naming the repository, one credits line of 1 to 200 characters from the Page_Voice, relative or documented targets, keyboard reachable, no name of any game or commercial product, readable at 375 px with no sideways scroll, and the text stays when a target cannot be opened. Tests on the built page text and links. Commit: `Site: add footer with licence, repository and credits`.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

- [ ] 18. Accessibility pass
  - [ ] 18.1 Review and fix the whole page: skip link first in tab order and moves focus to the Block the road Section, a Text_Alternative on every Live_Canvas naming what it shows and where its controls and keys are, 44 by 44 px targets, focus marks at least 2 px thick with at least 3 to 1 contrast, tab order following Section order, Tab and Shift+Tab never trapped on a canvas, every text pair at least 4.5 to 1, no sideways scroll at 375. Add DOM and CSS tests for each; fix findings of the Early_Look that belong here. Commit: `Site: add accessibility pass with DOM and style tests`.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.7, 14.8, 14.9_

- [ ] 19. Property-test timing harness
  - [ ] 19.1 Add `site/scripts/timing.ts` (`npm run test:timing` in `site/`) that reuses `kit/maker/scripts/timing-core.ts` by relative import (checked: `kit/maker/scripts/timing.ts` and `timing-core.ts` exist) and points it at `site/tests`. It runs each property test alone and three suites at the same time and fails when any property test takes 1 second or more. Add a test that the harness covers every `*.property.test.ts` file of `site/tests`. Run it and write the times in the commit body. Commit: `Site: add property test timing harness`.
    - _Requirements: 18.3, 18.4, 18.8_

- [ ] 20. Playwright checks with real input
  - [ ] 20.1 Add `site/e2e/drag-zoom-click.spec.ts`: real mouse drag (the grabbed point stays within 2 px, no page scroll), real wheel zoom (point under the pointer stays within 2 px; zoom held at the limits), real touch drag and pinch, a real click on a place and a click on a road (Guidance_Line updates within one frame), a click with no route (no-way line, earlier route kept). Commit: `Site: add browser checks for drag, zoom and click`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.10, 18.5_
  - [ ] 20.2 Add `site/e2e/block-the-road.spec.ts`: real click and real Enter and Space on the button; the live region announces the line and the route length changes (read through the test probe); press again opens the street and the route length returns. Commit: `Site: add browser check for block the road`.
    - _Requirements: 6.2, 6.4, 6.6, 6.11, 6.12, 18.5_
  - [ ] 20.3 Add `site/e2e/reduced-motion-play.spec.ts` and `site/e2e/hero-buttons.spec.ts`: with `reducedMotion: 'reduce'` a still frame and a Play button, the Hero starts only on activation; each of the three Hero buttons by real click, real tap and Enter or Space opens the matching page; keyboard camera control and focus indicator on the Hero canvas. Commit: `Site: add browser checks for reduced motion and hero buttons`.
    - _Requirements: 3.11, 4.5, 5.1, 5.2, 18.5_
  - [ ] 20.4 Add `site/e2e/hidden-then-shown.spec.ts`: load the page while hidden (page visibility override through the DevTools protocol), then show it; the first Hero frame is drawn within 1 second of being shown; the Vehicle position does not jump by more than one normal step across the pause; a resize keeps position and route. Commit: `Site: add browser check for hidden then shown load`.
    - _Requirements: 5.4, 5.5, 5.6, 5.7, 18.6_
  - [ ] 20.5 Run the input-handling check of task 11.1 with the Hero, the minimap, the flat full map and the tilted view all Visible at the same time, with real key presses and clicks; report the longest time; assert at most 100 ms (the limit is not raised). Commit: `Site: check input handling with three canvases visible`.
    - _Requirements: 15.4, 15.8_

- [ ] 21. Static, offline, no third party
  - [ ] 21.1 Add `site/e2e/static-offline.spec.ts`: after the load event, 0 network requests through clicks, key presses, scroll and resize; no request to any other origin during or after load; no font file request; no map tile or map service request; and a source scan test that `site/dist` holds only static files and that no `site/src` file holds geographic coordinates, a server entry or an AI call. Commit: `Site: add static offline and no third party checks`.
    - _Requirements: 16.1, 16.3, 16.4, 16.5, 13.9_

- [ ] 22. Checkpoint - Phase 3 complete
  - Ensure all tests pass, ask the user if questions arise. Budget: stop and report at 200 credits in total for this spec, wherever the work is (59 were spent on the spec itself).

- [ ] 23. Phase 4: Draw your own (FIRST TO CUT)
  - [ ] 23.1 **FIRST TO CUT.** Add `site/src/core/replay-script.ts` (`REPLAY_SCRIPT`: hand-written, at most 6 roads and 2 places, ends within 12 seconds) and `site/src/core/replay-runner.ts` (`applyReplayStep`, `runReplayScript`: calls the maker's `addRoadPath`, `joinCrossings`, `addPlace` through the `@maker` alias; no clock, no `Math.random`, no DOM). Unit tests: step counts, every step's document saves with the kit's `saveMap` and loads. Same commit as 23.2 and 23.3. Commit: `Site: add replay script and runner with property tests`.
    - _Requirements: 9.2, 9.3, 9.6, 9.8, 9.11, 18.1_
  - [ ] 23.2 Write property test for valid steps.
    - **Property 3: Every Replay step yields a loadable map**
    - Runs under 1 second alone and with three suites at the same time; at least 100 cases (prefixes plus generated blank sizes). Write both times in the commit body.
    - **Validates: Requirements 9.6, 18.2**
  - [ ] 23.3 Write property test for determinism.
    - **Property 4: Replay determinism**
    - Runs under 1 second alone and with three suites at the same time; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 9.8, 18.2**
  - [ ] 23.4 **FIRST TO CUT.** Add `site/src/dom/replay-view.ts` and its Section: a canvas at most 480 by 320 px (fits at 375), roads drawn one by one with 300 to 1,500 ms between starts, two places named from the Page_Voice, the route between them drawn with the kit's view, a plain message and no route line when no route exists (map and places stay visible), a restart button and an Open the maker relative link after the end, an Engine rejection stops the Replay and shows the finished map as a still with the "could not play" message, reduced motion shows the finished map as a still until restart, the Replay pauses when not Visible and resumes at the same step. Tests with fake clock, fake engine and fake gate. Commit: `Site: add draw your own replay section`.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 9.9, 9.10, 9.11_
  - [ ] 23.5 **Alternative to 23.1 to 23.4, used only if the budget runs short (if cut: still of a small map with the button).** Replace the Replay with a still of a small pre-drawn map and the Open the maker button, drawn with a flat `mountFullMap` on a small `Engine`; the Text_Alternative says it is a still. Do this before any other Section is cut, and state in the report that the reduction was made. Tests: still drawn, button link relative, fits at 375. Commit: `Site: show a still map with the maker button instead of replay`.
    - _Requirements: 9.1, 9.5, 19.7_

- [ ] 24. Phase 5: Final measurements
  - [ ] 24.1 Run the speed checks again: the Hero median frame time at 1280 and 375 (task 10.1), the longest input-handling time with three canvases (task 20.5), the route time and view frame time on the generated 5,000-road map with the existing scripts, and the property test timing harness (task 19.1). Write the numbers into `site/docs/final-measurements.md`, measured and not estimated; a failing number is reported plainly and no limit is raised. Commit: `Site: record final measurements`.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.6, 15.7, 15.8, 18.3, 18.4_

- [ ] 25. FINAL CHECKPOINT (STOP and report)
  - [ ] 25.1 Final report and cut-list review. Run the Default_Suite and every other suite as separate commands, the browser checks as a separate command and `npm run build:site`. Write `site/docs/final-report.md` with: the real `git status` output, the commit list, test results (passed, failed, skipped counts and run time in seconds), measured speeds (route time and view frame time on the 5,000-road map, the Hero medians at 1280 and 375, longest input-handling time), the list of changes inside the kit, the applications and the maker (K1 export line and any other, each its own commit), everything "not done" or "not verified", and whether the Draw your own reduction (task 23.5) was made. Copy two sections from `design.md` into the report: **"Decisions made for you"** (D1 to D4, K1, K2 and the under-counting rule, each marked with the reviewer's reply) and **"What I would cut first"** (Draw your own, then the card live previews, then the keyboard extras). Name the one Section cut first, with a reason of one sentence. Mark finished tasks in this file and in `tasks.meta.json` and commit the marks with the report. Budget: stop and report at 200 credits in total for this spec, wherever the work is (59 were spent on the spec itself); the report says only that the stop happened if it did. **STOP and report.** Commit: `Site: add final report and task status`.
    - _Requirements: 15.6, 15.7, 15.8, 18.9, 19.3, 19.4, 19.5, 19.7, 19.8_

## Notes

- Property tests are separate sub-tasks, each annotated with its property number, and share the commit of the code they test. Each runs under 1 second alone and under 1 second with three suites at once.
- Property 1 is in 5.2, Property 6 in 5.4, Property 5 in 8.2, Property 2 in 13.2, Properties 3 and 4 in 23.2 and 23.3.
- Tasks 1.1, 7.1, 12.1 and 25.1 are stops. Task 1.1 waits for the reviewer's approval of D1, D2 and D3. No Section after the Hero is built before the reply to the Early_Look.
- Task 11.1 runs the input-handling check on the Hero only, because the other canvases do not exist yet. Task 20.5 runs it again with three canvases visible, as Requirement 15.4 asks.
- If a kit defect is found anywhere, fix it in its own commit with its tests, list it in the next report, and do not weaken any test.
- Budget constraint, repeated: stop and report at 200 credits in total for this spec, wherever the work is (59 were spent on the spec itself).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2"] },
    { "id": 4, "tasks": ["4.1"] },
    { "id": 5, "tasks": ["4.2"] },
    { "id": 6, "tasks": ["5.1"] },
    { "id": 7, "tasks": ["5.2"] },
    { "id": 8, "tasks": ["5.3"] },
    { "id": 9, "tasks": ["5.4"] },
    { "id": 10, "tasks": ["5.5"] },
    { "id": 11, "tasks": ["5.6"] },
    { "id": 12, "tasks": ["5.7"] },
    { "id": 13, "tasks": ["6.1"] },
    { "id": 14, "tasks": ["6.2"] },
    { "id": 15, "tasks": ["6.3"] },
    { "id": 16, "tasks": ["6.4"] },
    { "id": 17, "tasks": ["6.5"] },
    { "id": 18, "tasks": ["6.6"] },
    { "id": 19, "tasks": ["7.1"] },
    { "id": 20, "tasks": ["8.1"] },
    { "id": 21, "tasks": ["8.2"] },
    { "id": 22, "tasks": ["8.3"] },
    { "id": 23, "tasks": ["8.4"] },
    { "id": 24, "tasks": ["9.1"] },
    { "id": 25, "tasks": ["10.1"] },
    { "id": 26, "tasks": ["11.1"] },
    { "id": 27, "tasks": ["12.1"] },
    { "id": 28, "tasks": ["13.1"] },
    { "id": 29, "tasks": ["13.2"] },
    { "id": 30, "tasks": ["13.3"] },
    { "id": 31, "tasks": ["14.1"] },
    { "id": 32, "tasks": ["15.1"] },
    { "id": 33, "tasks": ["15.2"] },
    { "id": 34, "tasks": ["16.1"] },
    { "id": 35, "tasks": ["16.2"] },
    { "id": 36, "tasks": ["16.3"] },
    { "id": 37, "tasks": ["17.1"] },
    { "id": 38, "tasks": ["18.1"] },
    { "id": 39, "tasks": ["19.1"] },
    { "id": 40, "tasks": ["20.1"] },
    { "id": 41, "tasks": ["20.2"] },
    { "id": 42, "tasks": ["20.3"] },
    { "id": 43, "tasks": ["20.4"] },
    { "id": 44, "tasks": ["20.5"] },
    { "id": 45, "tasks": ["21.1"] },
    { "id": 46, "tasks": ["23.1"] },
    { "id": 47, "tasks": ["23.2"] },
    { "id": 48, "tasks": ["23.3"] },
    { "id": 49, "tasks": ["23.4"] },
    { "id": 50, "tasks": ["23.5"] },
    { "id": 51, "tasks": ["24.1"] },
    { "id": 52, "tasks": ["25.1"] }
  ]
}
```

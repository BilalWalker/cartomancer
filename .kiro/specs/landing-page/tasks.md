# Implementation Plan: Landing Page

## Overview

The Landing_Page is built in `site/`. Tasks 1 to 7 (spec amendment, K1 export line, scaffold, Page_Voice and palette, pure core, Hero DOM, Early_Look) are done. The amended plan has four work items, in this order:

1. **Hero changes (task 8).** Full-bleed canvas behind the header with a dark gradient band, close zoom (about four blocks across), the Vehicle at about 60 percent of the canvas height, no empty ground ever, the unit label "m", the kit's `]` and `[` keys (no Tab handling), and a Playwright check of the framing at 1280 by 800 and 375 by 667.
2. **Build command (task 9).** The root build writes the page at the root of `dist-site/` and the apps under `city-run/`, `room-finder/` and `maker/` with relative paths, plus a sub-path browser check of all four pages.
3. **Block the road (tasks 10).** The existing Section, unchanged in scope.
4. **One map, three views (task 11).** The existing Section, unchanged in scope.

Task 12 is a short final report.

**Last hero round (task 13, added by a later amendment).** Inside `site/` only, no kit, application or maker change: 13.1 drops the map-bounds clamp and replaces Property 7 (the Vehicle on the Vehicle_Row and inside the canvas), 13.2 makes the first drawn frame already close on the Vehicle, 13.3 makes the plain wheel scroll the page and adds Ctrl+wheel, two zoom buttons and a hint, 13.4 adds the property timing script and the Hero frame-time check, 13.5 runs everything and reports, then STOPS. Completed tasks 1 to 12 stay as they are; where task 8 pinned the clamp (8.1, 8.2, 8.4, 8.6), task 13.1 replaces its tests and says so in its commit body.

**Out of scope, built later by the owner as further sections:** the two app cards, Draw your own (with the Replay), In the box (with the Counts_Script), the Footer, the accessibility pass as a separate task, the timing harness, the frame-time and input-handling measurements and the final measurements. The page structure keeps this possible: `main` holds a list of Sections, and each Section is its own module and its own element.

The design refers to the task ids of this file for the Visibility_Gate (5.5) and the Site_Build (9.1).

## Working rules

- **Budget.** Stop and report at 120 credits counted from the start of this amended plan, wherever the work is, with the working tree clean and every commit passing its tests. This is a work constraint; no report lists a credit figure. A report says only that the stop happened.
- **Budget of the last hero round (task 13).** Stop and report at 90 credits in total for this round, wherever the work is, with the working tree clean and every commit passing its tests. This is a work constraint; no report lists a credit figure. A report says only that the stop happened.
- **Cut order if the budget is tight.** Cut from the end: task 11 (One map, three views) first, then task 10 (Block the road). Never cut the Hero changes or the build command.
- Each task ends with its own commit holding code and its tests together. Sub-tasks of different parent tasks never share a commit; closely related sub-tasks of one parent task may. A task that grows is committed in several working steps. Every commit builds and passes the Default_Suite.
- Commit subject `Area: what changed`, at most 72 characters. Body wrapped at 72 characters, saying why the change was made and how it was verified. Branch `wip/build` only; never switch branches or touch `main`. Stage by path (`git add <path>`), never `git add -A` or `git add .`. No attribution lines. Never push. Never use `git reset`; fix staging with `git restore --staged <path>`.
- A spec amendment is ONE commit for `requirements.md`, `design.md` and `tasks.md` together.
- Status marks in this file and in `tasks.meta.json` are committed only at the checkpoint (task 12.1).
- **Changes outside `site/` and the repository root build files.** The `HERO_VIEW_OPTIONS` export line in `apps/city-run/src/views.ts` (K1, task 2.1, done) is the only one planned. Task 9.1 may add a `base: "./"` line to a Vite config of an application or the maker if it is missing; that is its own commit and is listed in the report. No other change inside `kit/`, `apps/` or `kit/maker/` is allowed except an export line (Requirement 12.4) or a kit defect fix (Requirement 12.3).
- Every property test runs alone in under 1 second and also in under 1 second while three suites run at the same time, with at least 100 generated cases. No test is skipped, no time limit raised, no threshold loosened (Requirement 18.8). A check that cannot pass is reported plainly (Requirement 18.9). Existing unit tests are updated only where the requirement changed, never loosened.
- The Default_Suite stays under 60 seconds and holds no browser checks. Playwright checks run as a separate command (`npm run test:e2e` in `site/`).
- Logic reads no system clock. Only `site/src/dom/frame-loop.ts` and `site/src/dom/main.ts` may read it.
- Shell use: one command per call, no chains, no pipes. Files are created and edited with file tools.
- No existing game or commercial product is named in any file written by these tasks, including tests. No list of such names is kept anywhere.
- No task in this plan is optional. Tests belong to the commit of the code they test.

## Tasks

- [x] 1. Spec amendment (to be done only after the reviewer approves decisions D1, D2 and D3)
  - [x] 1.1 Record the approved decisions in `requirements.md`, `design.md` and `tasks.md` in ONE commit. Do not start this task until the reviewer has replied to the decisions listed in the design under "Decisions made on the user's behalf". Amendments: **D1** replace "the kit's `mountTiltedView`" with "the kit's tilted full-map view" in Requirement 1.1 and 1.3 and in the glossary entries Hero and Live_Canvas (the One map three views Section keeps `mountTiltedView`; buildings in the Hero use the kit's default height factor). **D2** Requirement 6.1 becomes "the name of the place beside the street SHALL appear in the button label" (road `r-n-1-2-n-1-3`, place "Clock Hall"). **D3** check the closure line (`viewNotice` around the Engine's notice for the closed road) against Requirements 6.5 and 12.2 and record the result; if the reviewer wants a fixed City Run sentence instead, record that this needs its own amendment of Requirement 12.4. Also record **D4** (camera glide in `camera-return.ts`), **K1** (the export line), **K2** (destroy and remount on a Visibility_Gate loss) and the under-counting rule of the Counts scan, so the three documents agree. Run `validate_spec_format` on each document. Commit: `Spec: amend landing page for approved decisions`.
    - _Requirements: 1.1, 1.3, 6.1, 6.5, 12.2, 12.4_

- [x] 2. City Run export line (K1)
  - [x] 2.1 In `apps/city-run/src/views.ts` add one export line `export const HERO_VIEW_OPTIONS = { tiltAngleDegrees: TILT_ANGLE_DEGREES, blockDetail: BLOCK_DETAIL, playerMarker: "vehicle" } as const;`. Change no existing line. Add a test in `apps/city-run/tests/` that pins the shape: exactly the three keys, values equal to `TILT_ANGLE_DEGREES`, `BLOCK_DETAIL` and `"vehicle"`. Run `npm test` in `apps/city-run/`. Own commit, listed for every report. Commit: `City Run: export the Hero view options`.
    - _Requirements: 1.3, 1.4, 12.2, 12.4_

- [x] 3. Site scaffold
  - [x] 3.1 Create `site/` with `package.json` (scripts `build`, `dev`, `test`, `test:e2e`, `test:timing`, `typecheck`), `tsconfig.json` (strict), `vite.config.ts` (`base: "./"`, aliases `@kit` to `../kit/engine/src` and `@maker` to `../kit/maker/src`), `vitest.config.ts` (same aliases, Node environment), `playwright.config.ts` (projects for 1280 px and 375 px, Chromium), `index.html` (title only) and a smoke test that imports `Engine` through `@kit/index.js` and loads a tiny map. Commit: `Site: add project scaffold with kit aliases`.
    - _Requirements: 12.1, 16.2, 17.1_
  - [x] 3.2 Add `dist-site/` and `site/src/generated/` to the root `.gitignore` and add `site/tests/gitignore.test.ts`: both entries present, `.kiro` not ignored (read from the real `.gitignore`). Commit: `Site: ignore site build output and generated counts`.
    - _Requirements: 17.9_

- [x] 4. Page_Voice and palette
  - [x] 4.1 Add `site/src/core/palette.ts` (colour tokens, `textPairs`, `linePairs`, header band colour) and tests: every colour is a valid hex; every text pair is at least 4.5 to 1 and every line pair at least 3 to 1 using the engine's `contrastRatio`; header band relative luminance at most 0.1; every non-neutral hue is within 20 degrees of a hue in City Run's or Room Finder's palette (`palette-hue.test.ts`); no `site/src` file other than the palette holds a colour literal (names the file); no `@font-face` rule or font file in `site/`. Commit: `Site: add palette file with contrast and hue tests`.
    - _Requirements: 4.7, 13.3, 13.4, 13.5, 13.6, 13.9, 14.7_
  - [x] 4.2 Add `site/src/core/page-voice.ts` with the `PageVoice` functions listed in the design (headline of 1 to 6 words, one sentence of 1 to 25 words, no-destination line, street-open line, button labels, three-view labels, card sentences and alternatives, footer credits, skip link label). Tests: every sentence non-empty and within its word or character limits; no other `site/src` file holds a string equal to a Page_Voice entry (names the file and the entry); the page names no existing game or commercial product (a source scan that keeps no word list of such names; it checks that the file contains only text the Page_Voice produced); `no-copies.test.ts` scans for the literal `TILT_ANGLE_DEGREES = 50`. Commit: `Site: add Page_Voice file with source scans`.
    - _Requirements: 4.1, 4.2, 11.3, 11.4, 13.1, 13.2, 13.8, 12.2_

- [x] 5. Pure core and small DOM helpers for the Hero
  - [x] 5.1 Add `site/src/core/next-place.ts` (`pickNextPlace` with injected `canReach` and `rng`; no clock, no DOM). Unit tests: one place, two places, none reachable, the place just reached excluded. Same commit as 5.2. Commit: `Site: add next-place picker with property test`.
    - _Requirements: 2.1, 2.5, 2.7, 2.8, 18.1_
  - [x] 5.2 Write property test for the next place.
    - **Property 1: Next destination differs and is reachable**
    - Runs under 1 second alone and under 1 second with three suites at the same time; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 2.5, 18.2**
  - [x] 5.3 Add `site/src/core/lake-line.ts` (point in polygon over the `lake` blocked area read from `engine.getMap()`; returns `noWay("lake", message)` from City Run's voice). Unit tests on the real City Run map: a point in the lake gives the lake line, a point on a road does not. Same commit as 5.4. Commit: `Site: add lake line with property test`.
    - _Requirements: 4.6, 12.2_
  - [x] 5.4 Write property test for the lake click.
    - **Property 6: Lake click always gives the lake line**
    - Runs under 1 second alone and with three suites at once; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 4.6**
  - [x] 5.5 Add `site/src/dom/visibility-gate.ts` (`createVisibilityGate`, combining an `IntersectionObserver` entry and `document.visibilityState`; `isVisible`, `onChange`, `destroy`). Tests with a fake observer and a fake document: `isVisible` combines both, `onChange` fires once per transition, `destroy` unsubscribes. Commit: `Site: add visibility gate`.
    - _Requirements: 5.3, 5.4, 5.5, 7.4, 8.8, 15.5_
  - [x] 5.6 Add `site/src/core/announce-throttle.ts` (`announceThrottled(el, text, nowMs)`: at most one write per 2 seconds, none when the text is unchanged) and `site/src/dom/live-region.ts`. Tests: unchanged text, two changes within 2 seconds, a change after 2 seconds. Commit: `Site: add throttled live region announcements`.
    - _Requirements: 14.6, 6.11_
  - [x] 5.7 Add `site/src/dom/camera-return.ts` (D4): after 2 seconds without camera input, glide to the Vehicle in 1 second with `pan` calls, then `follow()`; a new gesture cancels the glide. Tests with a fake clock and a fake handle: starts after 2 s idle, cancels on new input, ends at `follow()` within 1 s. Commit: `Site: add camera return to the vehicle`.
    - _Requirements: 3.8, 3.9_

- [x] 6. Hero DOM
  - [x] 6.1 Add the page shell: `index.html` landmarks, skip link, header band, headline, sentence, Guidance_Line directly below the headline, the three buttons in the order "Play City Run", "Find a room", "Draw your own map" with relative links to `../city-run/`, `../room-finder/` and `../maker/` (a missing target shows the Page_Voice message in the Guidance_Line), `src/styles.css` (system fonts, 18 px body text, headline at least 32 px at 1280 and 24 px at 375, 44 px targets, visible focus marks, no sideways scroll at 375), `src/dom/frame-loop.ts` and `src/dom/main.ts` (the only files that read the clock). Tests on the built `index.html` text and styles: order of elements, button labels and order, relative links, no leading slash or scheme. Commit: `Site: add hero page shell with headline and buttons`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.7, 4.8, 13.7, 14.1, 14.2, 14.3, 14.4, 14.8, 16.2, 17.5_
  - [x] 6.2 Add `site/src/dom/hero.ts` mount: load the City Run map text with `?raw` into the Hero_Engine, call `mountFullMap(canvas, engine, { tilted: true, ...HERO_VIEW_OPTIONS })`, `follow()`. A `loadMap` error shows City Run's `mapLoadError` message in the Hero area with nothing drawn; a `ViewError` shows `viewError(message)` and leaves other Sections working. Tests with a fake `mountFullMap`: the options passed equal `HERO_VIEW_OPTIONS`, error routing for both failures, the map text is the same text City Run loads. Commit: `Site: mount the tilted hero view on the City Run map`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 12.1, 12.2, 12.6_
  - [x] 6.3 Add the Vehicle simulation in `hero.ts`: `FixedStepper`, `driveStep` and `autopilotControls` imported from City Run, one `feedPosition` per frame with a timestamp passed in by the frame loop, first destination set within one frame of the first draw, a new destination from `pickNextPlace` within one frame of arrival, the no-destination and nowhere-to-drive lines in the Guidance_Line. Tests with a fake frame loop and fake clock: one `feedPosition` per frame, arrival gives a new, different destination, the two error lines, no clock read outside `frame-loop.ts` and `main.ts` (a source scan). Commit: `Site: drive the hero vehicle with the autopilot`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_
  - [x] 6.4 Add Hero interaction: the full map's drag, wheel and pinch (no page scroll during a drag), click or tap on a place or road sets the destination, the Guidance_Line updates within one frame, a click with no route shows the Engine's no-way line through City Run's voice and keeps the earlier route for at least 3 seconds, a click on the lake shows the lake line within 100 ms and does not navigate, `camera-return.ts` wired in, keyboard keys (arrows, plus, minus, Tab between places, Enter), a visible focus indicator and the place name announced. Tests with a fake handle and fake engine: selection paths, no-way keeps the earlier route, lake line, announcement through the throttle. Commit: `Site: add hero interaction, lake line and keyboard`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.10, 3.11, 3.12, 4.6, 14.6_
  - [x] 6.5 Add reduced motion: read `prefers-reduced-motion` once in `main.ts`; when set, draw one still frame, do not run the Autopilot, show a keyboard-focusable Play button that starts the Autopilot and the follow within 1 second, and run no CSS animation or transition in the page chrome. Tests: still frame and no `feedPosition` before Play, Play by pointer, Enter and Space, the CSS has no animation under the media query. Commit: `Site: add reduced motion still frame and Play button`.
    - _Requirements: 1.8, 5.1, 5.2, 14.10_
  - [x] 6.6 Add visibility gating and resize: on a Visibility_Gate loss destroy the handle, draw 0 frames and advance 0 steps; on return remount on the same canvas, call `follow()`, and add no hidden time to the simulation (no reroute caused by the pause); a hidden tab loaded and then shown draws its first frame within 1 second; a `ResizeObserver` resizes the canvas within 500 ms and keeps the Vehicle and route. Tests with the fake gate and clock: no frames while hidden, first resumed frame advances by one normal step at most, no reroute, resize keeps position. Commit: `Site: pause hero when hidden and resize without reset`.
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 15.5_

- [x] 7. Early look (STOP)
  - [x] 7.1 Early_Look. Build the page, open it in a real Chromium window at 1280 by 800 and at 375 by 667, take screenshots into `site/docs/early-look/`, and write `site/docs/early-look.md` with what was seen: the live map drawn and the Vehicle moving, headline and sentence readable on the dark band, the three buttons, the camera following within the central 20 percent, building height (the kit's default factor, D1), touch targets, sideways scroll, and anything that looks wrong. Fix nothing beyond what blocks the look; list each finding with the task that will handle it. Report to the reviewer and **STOP: do not start any other Section until the reviewer has replied.** Commit: `Site: record early browser look with screenshots`.
    - _Requirements: 19.1, 19.8_

- [x] 8. Hero changes: full-bleed canvas, close zoom, vehicle row, no empty ground
  - [x] 8.1 Add `site/src/core/hero-framing.ts` (pure, no DOM, no clock): `blockWidthWorld(map)` (median distance between neighbouring parallel road nodes of the loaded map), `zoomForBlocks(canvasWidthPx, blockWidthWorld, blocks = 4)`, `cameraFor(vehicle, zoom, canvasSize, rowFraction = 0.60)` (camera centre that draws the Vehicle at the horizontal centre and at the given row under the kit's tilted projection) and `clampCamera(camera, canvasSize, mapBounds)` (limits the zoom-out and moves the centre to the nearest position at which the visible ground quad lies inside the City_Map bounds). Unit tests on the real City Run map at 1280 by 800 and 375 by 667: about four blocks across, Vehicle row within 0.55 to 0.65 measured with the kit's own tilted projection, clamp keeps every corner inside the bounds at each map corner. Same commit as 8.2. Commit: `Site: add hero framing core with clamp property test`.
    - _Requirements: 1.9, 1.11, 1.12, 2.4_
  - [x] 8.2 Write property test for the camera clamp.
    - **Property 7: Clamped camera never shows ground outside the map**
    - For all canvas sizes from 375 by 600 to 2560 by 1440, all camera centres and zooms, and all map bounds, `clampCamera` returns a camera whose visible ground quad lies inside the bounds, and clamping twice gives the same camera. Runs under 1 second alone and with three suites at once; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 1.11, 1.12**
  - [x] 8.3 Change the page layout to full bleed: in `index.html` and `src/styles.css` the Hero canvas becomes `position: absolute; inset: 0` in a Hero element of `min-height: 100svh` (with a `100vh` fallback) behind the header; the headline, sentence, Guidance_Line and the three buttons sit in a Hero_Band over the canvas, anchored to the bottom, with a dark vertical gradient from the palette file (band colour and lightest ground colour added to `palette.ts`). Page structure: `main` holds a list of Sections, each its own element (`hero`, `block-the-road`, `three-views`). Remove `aria-live` from the Guidance_Line element (the throttled live region stays the only announcement). Update the existing shell and style tests only where the requirement changed (canvas covers the First_Screen, the band over the map, no `aria-live` on the Guidance_Line); add a palette test that every text colour on the band is at least 4.5 to 1 against the band colour blended at its lowest opacity over the lightest ground colour. Commit: `Site: make the hero full bleed with a dark gradient band`.
    - _Requirements: 1.1, 1.10, 4.3, 4.7, 13.6, 14.6_
  - [x] 8.4 Wire the framing into `src/dom/hero.ts` and `camera-return.ts`: on mount and remount set the zoom with `zoomForBlocks` (about four blocks across, or the closest zoom the clamp allows, never under 2 Block_Widths visible), follow the Vehicle with `cameraFor` through `pan` calls (not `follow()`), pass every `pan`, `zoomAt` and follow step through `clampCamera`, limit the zoom-out, and end the camera return glide at the framed position instead of `follow()`. Update the existing hero, camera-return and interaction tests only where the old central-20-percent or `follow()` behaviour was pinned; add tests with a fake handle: zoom on mount, Vehicle row, a drag to every map edge never shows outside ground, return glide ends at the framed position. Commit: `Site: frame the hero close, vehicle low, camera inside the map`.
    - _Requirements: 1.9, 1.11, 1.12, 2.4, 3.8, 3.9_
  - [x] 8.5 Add the unit label and the keys: create the Hero_Engine with `new Engine({ distanceUnitLabel: DISTANCE_UNIT_LABEL })` using City Run's `DISTANCE_UNIT_LABEL`, as `apps/city-run/src/main.ts` does; keep the kit's `]`, `[` and Enter and remove any Tab handling on the canvas so Tab leaves the canvas. Update the existing keyboard tests only where Tab between places was pinned. Tests: the Guidance_Line text for a turn reads with " m" (for example "Turn right in 245 m" on a known route), Tab from the canvas moves focus to the next focusable element, `]` and `[` move the place focus, Enter sets the destination. Commit: `Site: show distances in m and keep the kit's place keys`.
    - _Requirements: 3.11, 4.3, 14.9_
  - [x] 8.6 Add `?test` probe to `src/dom/main.ts` (as City Run and Room Finder do: canvas size, Vehicle row, visible world width in Block_Widths, visible quad against the map bounds, route length) and `site/e2e/hero-framing.spec.ts` (separate command `npm run test:e2e`), at 1280 by 800 and 375 by 667: the canvas covers the First_Screen, no Hero element below the fold, the Vehicle row is within 0.55 to 0.65 of the canvas height, the visible width is between 3.5 and 4.5 Block_Widths at 1280 by 800 and at least 2 Block_Widths at 375 by 667 (the no-empty-ground clamp wins where it needs a closer zoom), no sideways scroll, no ground outside the map after a drag to each edge, and the contrast of the headline over the band (sampled from the rendered pixels and computed with the engine's `contrastRatio`) is at least 4.5 to 1. Commit: `Site: add browser check for hero framing at two sizes`.
    - _Requirements: 1.1, 1.9, 1.10, 1.11, 2.4, 4.7, 14.1_

- [x] 9. Build command and sub-path check
  - [x] 9.1 Add `scripts/build-site.ts` and the root `package.json` script `build:site` (with `vite-node` as a root dev dependency): build City Run, Room Finder, the maker and `site/` in turn, each with relative paths (`base: "./"`; add the line to a Vite config only where it is missing, as its own commit), assemble `dist-site/` with the page at the root and `city-run/`, `room-finder/`, `maker/` below it, verify each entry page exists, and on any failure print which build failed, exit non-zero and delete any partial `dist-site/`. A second run without source changes gives the same set of files. No source file outside build output is changed. Tests: a fake runner covering success, a failing build (no partial folder, non-zero exit), and the same file set on a second run; a test that each built `index.html` has no `src` or `href` starting with a slash or a scheme. Commit: `Build: add one-command site build with failure handling`.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.11_
  - [x] 9.2 Add `site/e2e/sub-path.spec.ts`: a Node `http.createServer` in `beforeAll` serves `dist-site/` under a prefix at least 2 folder levels deep (for example `/some/sub/path/`); the spec opens the landing page, City Run, Room Finder and the maker and asserts for each zero failed requests (error status or not completed) and zero uncaught page errors. Run it with `npm run test:e2e`. Commit: `Site: add sub-path browser check for all four pages`.
    - _Requirements: 16.2, 17.2, 17.10_

- [x] 10. Block the road
  - [x] 10.1 Add `site/src/core/street-closure.ts` (`CLOSED_ROAD_ID = "r-n-1-2-n-1-3"`, `CLOSURE_PLACE_ID = "clock-hall"`, `withStreetClosed(mapText)` adding one `wall` polygon across the middle of that road, x 94 to 106, y 290 to 310). Unit tests on the real City Run map: `getBlockedRoads()` lists exactly `CLOSED_ROAD_ID`, every place stays reachable from the depot, `clock-hall` exists. Same commit as 10.2. Commit: `Site: add street closure with round trip property test`.
    - _Requirements: 6.2, 6.3, 6.4, 6.10_
  - [x] 10.2 Write property test for the closure round trip.
    - **Property 2: Street closure round trip**
    - Runs under 1 second alone and with three suites at the same time; at least 100 cases. Write both times in the commit body.
    - **Validates: Requirements 6.2, 6.3, 6.10, 18.2**
  - [x] 10.3 Add `site/src/dom/block-the-road.ts` as its own Section (element id `block-the-road`, the skip link target): one button whose label names the place beside the street and says whether the next press closes or opens it (the place name read from `engine.getPlaces()`), `aria-pressed`, Enter and Space, visible focus. A press loads the changed map text (or the original text kept in a variable) within 100 ms, then feeds the Vehicle position and sets the previous destination again, because `loadMap` clears them. Closed line: `viewNotice(<message of the Engine notice for CLOSED_ROAD_ID>)`, read from `engine.getBlockedRoads()`, no new sentence typed. Open line: `pageVoice.streetOpen()`. No way after closing: `noWay("other", engineMessage)`, no route drawn, a new destination with a route set if one exists, the button stays usable. Every change announced in the polite live region. Tests: each line and its source, replan within 500 ms on a fake clock, the new route avoids the closed road, no way to the destination and no way to any place, repeated close and open ends with the original map. Commit: `Site: add block the road button with live lines`.
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.11, 6.12, 12.2_
  - [x] 10.4 Add `site/e2e/block-the-road.spec.ts`: real click and real Enter and Space on the button; the live region announces the line and the route length changes (read through the test probe); press again opens the street and the route length returns; the skip link moves focus to `#block-the-road`. Commit: `Site: add browser check for block the road`.
    - _Requirements: 6.2, 6.4, 6.6, 6.11, 6.12, 14.8, 18.5_

- [x] 11. One map, three views
  - [x] 11.1 Add `site/src/dom/three-views.ts` as its own Section (element id `three-views`): `mountMinimap`, `mountFullMap` (`tilted: false`) and `mountTiltedView` on three canvases, all on the same Hero_Engine, each labelled with its Page_Voice name and sentence as real text, gated by the Section's Visibility_Gate (0 frames and 0 simulation steps while hidden, resume within 1 frame), a plain no-way message and no route line when no way exists, one under the other at 375 px with no sideways scroll. Tests with fake mounts: all three read the same engine instance, labels are text, gate stops and resumes, no-way message. Commit: `Site: add one map three views section`.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8_

- [x] 12. Final short report (STOP and report)
  - [x] 12.1 Run the Default_Suite (`npm test` in `site/`, and the suites of `kit/engine`, `kit/`, `apps/city-run`, `apps/room-finder` and `kit/maker`, each as its own command), the browser checks as a separate command and `npm run build:site` from the root. Write `site/docs/final-report.md`, short: the commit list, test results (passed, failed and skipped counts and the run time in seconds), the real `git status` output, the changes inside the kit, the applications and the maker (the K1 export line and any `base` line, each its own commit), what is out of scope (built later by the owner) and everything "not done" or "not verified". A failing check is named plainly. Mark finished tasks in this file and in `tasks.meta.json` and commit the marks with the report. Budget: stop and report at 120 credits counted from the start of the amended plan, wherever the work is, with the tree clean and every commit passing its tests; the report says only that the stop happened if it did. No credit figures in the report. Commit: `Site: add final report and task status`.
    - _Requirements: 18.9, 19.3, 19.4, 19.8_

- [ ] 13. Last hero round: framing without a map clamp, opening frame, wheel and zoom controls
  - [ ] 13.1 Framing change. In `site/src/core/hero-framing.ts` remove `clampCamera`, `visibleQuad` and `ZOOM_MARGIN`; in `site/src/dom/hero-camera.ts` remove the `bounds` dependency and the `clampCamera` call in `settle` (the camera moves to `cameraFor(...)` and nothing else); in `site/src/dom/hero-interaction.ts` and `site/src/dom/hero.ts` remove the `framing.bounds` option; keep `mapBoundsOf` for the probe. In `site/src/dom/test-probe.ts` remove `quad` and `quadInsideBounds` (keep `bounds`, the distance to the map edge is still measured). Ground outside the map is the City_Map ground colour drawn by the kit (map style `ground` from City Run's palette): confirm with a screenshot at both sizes with the camera dragged past the map edge; if the canvas is unpainted anywhere below the horizon, add `palette.hero.ground` (hue within 20 degrees of City Run's ground colour, `--hero-ground` in `palette-vars.ts`) as the `.hero-canvas` background, and say in the commit body which case it was. The zoom-out lower limit is the kit's own. Tests (same commit): in `site/tests/hero-framing.test.ts` remove the clamp cases and the "limits the zoom-out to the map" and "bounds too small" cases, keep every `cameraFor` row and four-block example, and add the Vehicle at each map corner at 1280 by 800 and 375 by 667 (row 0.55 to 0.65, 5% margin); in `site/tests/hero-camera.test.ts` and `site/tests/hero-interaction.test.ts` remove the `insideMap` and `clampCamera`/`mapBoundsOf` set-up and the edge-drag and zoom-out outside-ground cases, keep every Vehicle-row, glide and `follow` count case; in `site/tests/test-probe.test.ts` drop `quad`; in `site/e2e/hero-framing.spec.ts` remove "a real drag to each of the four edges never shows ground outside the map" and the `outside` assertion of "the vehicle stays on the canvas, and the ground inside the map, while it drives", keep every Vehicle-row, blocks-across, drawn-vehicle and no-sideways-scroll check unchanged, and add the canvas-corner pixel check (City_Map ground colour past the map edge) and the 5% margin check. Replace `site/tests/hero-framing.property.test.ts` with **Property 7: The camera always puts the Vehicle on the Vehicle_Row and inside the canvas** (comment `Feature: landing-page, Property 7: ...`, canvas 375 by 600 to 2560 by 1440, Vehicle positions including the map corners, zooms in the Follow_Range, at least 100 cases, under 1 second alone and under 1 second with three suites at once; write both times in the commit body). Update the Hero wording that mentioned the clamp in code comments only. Run `npm test` and `npm run typecheck` in `site/` and the framing spec with `npm run test:e2e -- hero-framing`. Commit: `Site: drop the map clamp, keep the vehicle on its row`.
    - **Property 7: The camera always puts the Vehicle on the Vehicle_Row and inside the canvas**
    - **Validates: Requirements 1.9, 1.11, 1.12, 2.4**
    - _Requirements: 1.9, 1.11, 1.12, 2.4, 13.4_
  - [ ] 13.2 Opening frame. In `site/src/dom/hero.ts` feed the Vehicle position to the engine before `mountView()` mounts the kit view and set the framing in `attach()` before any animation frame; in `site/src/dom/hero-camera.ts` compute the first camera from the fit of the map into the canvas when `read()` finds no ground point, and report the framed state through a new `onFramed` callback after the read-back shows zoom in the Follow_Range and the Vehicle row from 0.55 to 0.65; add the Framed_Gate (`data-framed` on `#hero-canvas`, `false` from mount and from `destroy()`, `.hero-canvas[data-framed="false"] { visibility: hidden; }` in `site/src/styles.css`); add `framed` to the probe state in `site/src/dom/test-probe.ts`. Reduced motion uses the same steps with the vehicle on the depot. State in the commit body whether the fall-back camera was needed or the gate alone carried the requirement. Tests (same commit): new `site/tests/hero-opening.test.ts` (fake kit mount that records the camera at each draw: first draw, after `destroy()` then `remount()`, and still frame, are at the Follow_Range with the Vehicle on the row; the gate stays `false` while the fake `select` finds no ground), update `site/tests/hero.test.ts`, `site/tests/hero-gating.test.ts` and `site/tests/reduced-motion.test.ts` only where the order of mount and framing changed; new `site/e2e/hero-opening.spec.ts` (first framed draw after load, after a load with `document.visibilityState` forced to hidden then shown, and after a hide and a show again; each read through the probe at the first draw on `#hero-canvas` while `data-framed` is `"true"`; blocks across 2 to 4.5, and 3.5 to 4.5 at 1280 by 800; row 0.55 to 0.65; first frame after being shown within 1 second). Run `npm test` in `site/` and `npm run test:e2e -- hero-opening`. Commit: `Site: open the hero close on the vehicle from the first frame`.
    - _Requirements: 1.13, 1.14, 5.3, 5.4, 5.5, 5.6, 18.5, 18.6_
  - [ ] 13.3 Wheel and zoom controls. New `site/src/core/hero-zoom.ts` (`wheelAction`: plain wheel gives scroll, Ctrl+wheel gives a factor `clamp(2^(-delta/100), 0.5, 2)` with line-mode deltas converted; `ZOOM_BUTTON_FACTOR`; `createHintRule`) and new `site/src/dom/hero-zoom.ts` (Wheel_Guard: capturing, non-passive `wheel` listener on the Hero section that stops the event before the kit's listener, never calls `preventDefault` on a plain wheel, calls it and `handle.zoomAt` on Ctrl+wheel with the pointer anchor, then `visitorInput` and `noteInput`; the two Zoom_Buttons call `zoomAt` at the canvas centre; the Wheel_Hint with an injected `schedule`). Remove the `["wheel", note]` entry from `bindInput` in `site/src/dom/hero-interaction.ts`. Add the buttons to `renderShell` in `site/src/core/shell.ts` (`#hero-zoom-in`, `#hero-zoom-out`, 44 px, top right, clear of the headline, the three buttons, the Play button and the hint), the hint element, their CSS, and the Page_Voice entries `zoomInLabel`, `zoomOutLabel`, `zoomInSymbol`, `zoomOutSymbol`, `zoomHint`; change `heroCanvasLabel` so it names the Zoom_Buttons and the keys and no longer says the plain wheel zooms; `main.ts` reads `any-pointer: fine` once and wires the guard. Tests (same commit): new `site/tests/hero-zoom.test.ts` as listed in the design; update `site/tests/hero-interaction.test.ts` (wheel listener count, camera-return inputs), `site/tests/hero-camera.test.ts` (a plain wheel does not stop following), `site/tests/shell.test.ts`, `site/tests/page-voice.test.ts`, `site/tests/palette-files.test.ts` only where the requirement changed; new `site/e2e/hero-wheel.spec.ts` (real mouse wheel over the Hero: `scrollY` changes and the probe zoom does not; Ctrl+wheel: zoom changes, `scrollY` does not, point under the pointer within 2 px; both Zoom_Buttons by click, Enter and Space; 44 px; no overlap with the headline, sentence, Guidance_Line and three buttons at 1280 by 800 and 375 by 667; hint shown once on desktop, never on the phone project). Run `npm test` and `npm run typecheck` in `site/` and `npm run test:e2e -- hero-wheel`. Commit: `Site: scroll on plain wheel, zoom with Ctrl and two buttons`.
    - _Requirements: 3.2, 3.3, 3.13, 3.14, 3.15, 13.1, 14.2, 14.5, 18.5_
  - [ ] 13.4 Measurement tools. Add `site/scripts/timing.ts` (reuses `kit/maker/scripts/timing-core.ts` by relative import and points it at `site/tests`, so `npm run test:timing` works; today the script file does not exist) and `site/e2e/frame-time.spec.ts` (follows `apps/city-run/e2e/frame-time.spec.ts`: at least 60 warm-up frames then at least 300 consecutive `requestAnimationFrame` gaps at 1280 px and at 375 px, writes the median, p95, max and mean to a JSON file under `site/test-results/`, asserts `median <= 17` per width, no raised limit). Tests: run both once and quote the numbers in the commit body. Commit: `Site: add property timing script and hero frame-time check`.
    - _Requirements: 15.1, 15.2, 15.3, 15.7, 18.3, 18.4_
  - [ ] 13.5 Final run and report (STOP). From `site/` run the whole browser suite in full with `npm run test:e2e` (every check of the earlier suite, which was 28 checks, plus the new hero-opening, hero-wheel and frame-time checks, must pass; none skipped; no limit raised and no threshold loosened; a failing check is named plainly), run the Default_Suite of `site/` (`npm test`) and of `kit/engine`, `kit`, `apps/city-run`, `apps/room-finder` and `kit/maker`, each as its own command, run `npm run test:timing` in `site/` (each property test alone under 1 second and with three suites at once under 1 second), and run `npm run build:site` from the repository root. Write `site/docs/hero-round-report.md`: the real `git status` output (tree clean), the commit list of this round, the test results (passed, failed and skipped counts and the run time in seconds, for the Default_Suite and for the browser suite), the measured Hero frame-time median and the number of frames at 1280 px and at 375 px (each median at most 17 ms; a width that fails is named with its value and the limit is not raised), the property timing numbers, the list of changes inside the kit, the applications and the maker (none expected), and everything "not done" or "not verified", each marked so. State plainly that the touch single-finger drag still does not scroll the page, and which of the two cases of 13.1 (kit ground colour or new palette token) and 13.2 (fall-back camera or gate alone) applied. No credit figures. Mark the finished sub-tasks of task 13 in this file and in `tasks.meta.json` and commit the marks with the report. Then **STOP and report to the reviewer.** Commit: `Site: add hero round report and task status`.
    - _Requirements: 15.6, 15.7, 18.7, 18.8, 18.9, 19.3, 19.4, 19.8_

## Notes

- Property tests are separate sub-tasks, each annotated with its property number, and share the commit of the code they test. Each runs under 1 second alone and under 1 second with three suites at once.
- Property 1 is in 5.2, Property 6 in 5.4, Property 7 in 8.2 (clamp version, replaced by the Vehicle-row version in 13.1), Property 2 in 10.2. Properties 3, 4 and 5 (Replay and counts) belong to the out-of-scope sections.
- Out of scope, built later by the owner as further sections: the two app cards, Draw your own, In the box with the counts script, the Footer, the frame-time and input-handling measurements, the timing harness and the final measurements. The owner adds a section as one new module and one new entry in the list of Sections in `main`.
- If a kit defect is found anywhere, fix it in its own commit with its tests, list it in the report, and do not weaken any test.
- Budget constraint, repeated: stop and report at 120 credits counted from the start of the amended plan, wherever the work is, with the tree clean and every commit passing its tests.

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
    { "id": 24, "tasks": ["8.5"] },
    { "id": 25, "tasks": ["8.6"] },
    { "id": 26, "tasks": ["9.1"] },
    { "id": 27, "tasks": ["9.2"] },
    { "id": 28, "tasks": ["10.1"] },
    { "id": 29, "tasks": ["10.2"] },
    { "id": 30, "tasks": ["10.3"] },
    { "id": 31, "tasks": ["10.4"] },
    { "id": 32, "tasks": ["11.1"] },
    { "id": 33, "tasks": ["12.1"] },
    { "id": 34, "tasks": ["13.1"] },
    { "id": 35, "tasks": ["13.2"] },
    { "id": 36, "tasks": ["13.3"] },
    { "id": 37, "tasks": ["13.4"] },
    { "id": 38, "tasks": ["13.5"] }
  ]
}
```

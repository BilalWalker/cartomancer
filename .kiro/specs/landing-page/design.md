# Design Document

## Overview

The Landing_Page is a static page in `site/`, built with Vite and TypeScript (strict), that
mounts the kit's real views on a real `Engine` loaded with the real City Run map, and reuses
City Run's own driving, voice and view-option code by import. It adds a small, pure core (no
DOM, no clock) under `site/src/core/` and a thin DOM layer under `site/src/dom/` that follows the
same split as City Run and Room Finder (`frame-loop.ts`/`main.ts` are the only files that read
the clock or the browser globals).

Found in the code (details in "Kit and application support"):

- City Run exports `TILT_ANGLE_DEGREES` and `BLOCK_DETAIL` from `apps/city-run/src/views.ts`.
  The player marker `"vehicle"` and the building height factor are inline literals there. One
  new export line collects the options the Hero needs (Decision K1).
- Pan, zoom, click-to-select and keyboard camera control exist only on the full map
  (`mountFullMap`). `mountTiltedView` has none of them: its handle offers `setTiltAngle`,
  `setHeightFactor`, `resize` and `destroy`. The Hero therefore mounts the full map with
  `tilted: true` (Decision D1). City Run's own full-map overlay mounts it the same way
  (`apps/city-run/src/views.ts`, `mountFullMap` call with `tilted: true`).
- The kit has no "pause" call. A mounted view stops drawing only through `destroy()`, and a
  view whose engine is not fed draws nothing new (Decision K2).
- The kit's input binding (`kit/engine/src/views/input-binding.ts`) registers a `wheel` listener on
  the canvas with `passive: false` that calls `preventDefault()` on every wheel event, and its
  state machine turns every wheel event into a zoom (factor `2^(-deltaY/100)`, held between 0.5
  and 2). A plain wheel over the Hero therefore traps the page today. The kit has no option to
  turn this off, and this round changes no kit file, so the site stops the event before it reaches
  the kit (Decision D10). The same binding sets `touchAction = "none"` inline, treats the pointer
  events of one finger as a drag and calls `preventDefault()` on every touch event, so one finger
  pans the map and the page cannot scroll over the Hero today; the site stops those events the
  same way (Touch_Guard, below).
- The kit's `mountFullMap` has no initial-camera option. It draws only on an animation frame
  (`schedule()` in `kit/engine/src/views/mount.ts` runs once at the end of the mount and after
  each frame; no frame is drawn synchronously) and `runFrame` draws nothing while the engine has
  no position. The Hero's `attach()` (in `hero-interaction.ts`) already calls `heroCamera.frame()`
  right after the mount, but when the camera cannot be read from the view yet (`read()` finds no
  ground point, which happens on the whole-city view of a narrow canvas) the framing waits for a
  later frame, and the kit's first draw is a whole-city frame (Decision D11).
- The kit's tilted view fills the ground under the whole canvas below the horizon with the map
  style's `groundColor` (`drawTiltedGround` in `kit/engine/src/views/tilted-ground.ts`, which
  fills the unprojected canvas footprint, not the map bounds). City Run's map builder writes its
  palette `colors.ground` (`#dfe8d2`, `apps/city-run/src/palette.ts`) into the map file's style.
  So ground outside the City_Map is already drawn in the City_Map's ground colour, and no kit
  view option and no page palette token is needed for it (Decision D12).
- The street closure is a `wall` polygon added to the map text, built like the `lake` and
  `ridge` areas in `city-layout.ts`, and loaded with `engine.loadMap(text)`.
- One `Engine` and one simulated vehicle serve the Hero, Block the road and One map three views.
  They read the same engine instance, which `kit/engine/docs/views-api.md` documents as
  supported. Card previews and the Replay use their own small engines.
- The maker's pure model files (`kit/maker/src/model/*.ts`) import only `@kit/index.js` and
  `./`-relative siblings (no DOM, `window`, `document` or `localStorage`), and
  `kit/maker/package.json` has no `"exports"` field. `site/` imports them by relative source
  path, through its own `@maker` alias, without any maker change.

## Glossary (design additions; `requirements.md` is authoritative)

- **Hero_View_Options**: `{ tiltAngleDegrees, blockDetail, playerMarker }`, imported by the
  Landing_Page from City Run (Decision K1). The building height factor is not part of it
  because `mountFullMap` has no such option.
- **Core**: the pure logic under `site/src/core/` (no DOM, no clock; runs in Node).
- **Dom**: the thin layer under `site/src/dom/` that touches canvases, elements and events.
- **Sim_Vehicle**: the plain `{ x, y, headingDegrees }` object that the Hero, One map three
  views and Block the road Sections drive through City Run's `autopilotControls` and
  `driveStep`, fed to the shared Hero_Engine every frame.
- **Visibility_Gate**: the module that combines an `IntersectionObserver` entry and
  `document.visibilityState` into one boolean per Section ("may this Section's views draw and
  may its simulation advance").
- **Follow_Range, Opening_Frame, Zoom_Buttons, Wheel_Hint, Touch_Hint, Hero_Ground**: as in `requirements.md`.
- **Touch_Guard**: the capturing touch and touch-pointer listeners that `dom/hero-zoom.ts` puts on
  the Hero section element. They see every touch event aimed at the canvas before the kit's own
  listeners and decide between "leave to the browser" (one finger scrolls the page) and "pan and
  zoom the map ourselves" (two fingers).
- **Wheel_Guard**: the capturing `wheel` listener that `dom/hero-zoom.ts` puts on the Hero section
  element. It sees every wheel event aimed at the canvas before the kit's own listener and decides
  between "leave to the browser" (plain wheel) and "zoom the map ourselves" (Ctrl+wheel).
- **Framed_Gate**: the `data-framed` attribute on the Hero canvas. CSS keeps the canvas
  `visibility: hidden` while it is `"false"`; `hero-camera.ts` sets it to `"true"` once the view's
  camera has been read back at the Follow_Range with the Vehicle on the Vehicle_Row.
- **Mount_Group**: the Hero's mounted views. It is one handle, the tilted full map. When the
  Visibility_Gate reports a loss, that handle is destroyed, and when it reports a return, a new
  one is mounted on the same canvas.

## Architecture

```
site/
  index.html
  vite.config.ts            # base: "./"; aliases @kit -> ../kit/engine/src, @maker -> ../kit/maker/src
  vitest.config.ts          # same aliases
  playwright.config.ts
  package.json               # scripts: build, dev, test, test:e2e, typecheck
  src/
    core/                    # pure: no DOM, no clock (Node-testable)
      page-voice.ts          # every visible sentence/label of the Landing_Page
      palette.ts             # the one site/ colour file
      next-place.ts          # Requirement 2.5/2.7/2.8: choose a reachable place != last
      hero-framing.ts        # blockWidthWorld, zoomForBlocks, cameraFor (clampCamera removed in task 13.1)
      hero-zoom.ts           # wheelAction (plain = scroll, Ctrl = zoom factor), touchAction (two-finger move and pinch), button factor, hint rule (task 13.3)
      street-closure.ts      # Requirement 6: build the wall polygon over one road
      lake-line.ts           # Requirement 4.6: the lake line, reusing voice.ts
      replay-script.ts       # Requirement 9: fixed list of maker-core steps
      replay-runner.ts       # drives Maker_Core through the script, pure
      code-sample.source.ts  # the eight-line sample (Requirement 10); a real module
      counts-types.ts        # the shape of the Counts_File
    dom/
      visibility-gate.ts     # IntersectionObserver + document.visibilityState -> boolean
      hero-zoom.ts           # Wheel_Guard, Touch_Guard, Zoom_Buttons wiring, Wheel_Hint, Touch_Hint (task 13.3)
      hero.ts                # mounts/destroys the Hero full map, drives Sim_Vehicle
      camera-return.ts       # Requirement 3.8/3.9: 2 s idle -> glide back to vehicle over 1 s
      three-views.ts         # mounts minimap + flat full map + tilted view on Hero_Engine
      cards.ts               # city-run / room-finder preview mounts
      replay-view.ts         # DOM glue for the Replay (canvas, buttons)
      block-the-road.ts      # the Street_Closure button and live line
      skip-link.ts, focus-outline.ts, live-region.ts
      frame-loop.ts          # the only module (with main.ts) that reads performance.now()
      main.ts                # entry point; wires everything; reads window/document
    generated/               # counts.json written by the Site_Build; git-ignored
    styles.css
  scripts/
    counts-scan.ts           # the one scan function (test files, spec folders)
    counts.ts                # Counts_Script; vite-node; writes src/generated/counts.json
  tests/                     # Vitest + fast-check, Node, < 1 s per file
  e2e/                       # Playwright, real browser
scripts/
  build-site.ts              # repository-root Site_Build command (`npm run build:site`)
```

`site/src/core/` never imports `site/src/dom/`; a dependency-direction test enforces this.
`site/src/dom/*` imports City Run's modules (`apps/city-run/src/*`), the kit (`@kit/index.js`)
and `site/src/core/*`.

### Reused modules, by import path

| Landing_Page needs | Imported from | Kind |
| --- | --- | --- |
| `HERO_VIEW_OPTIONS` (new, Decision K1), `TILT_ANGLE_DEGREES`, `BLOCK_DETAIL` | `apps/city-run/src/views.js` | named export |
| `autopilotControls` | `apps/city-run/src/autopilot.js` | named export |
| `driveStep`, `makeDriveWorld` | `apps/city-run/src/driving/world-step.js` | named export |
| `FixedStepper` | `apps/city-run/src/driving/stepper.js` | named export |
| `noWay`, `viewError`, `viewNotice`, `rerouteNotice`, `DISTANCE_UNIT_LABEL` | `apps/city-run/src/voice.js` | named export |
| `classifyNoWayCause`, `roadSegments` | `apps/city-run/src/no-way-cause.js` | named export |
| `palette` (City Run), `palette` (Room Finder) | `apps/city-run/src/palette.js`, `apps/room-finder/src/palette.js` | named export, hue check only |
| City Run map text | `apps/city-run/maps/city.map.json?raw` (Vite raw import) | data |
| Room Finder floor plan picture, map text, rooms | `apps/room-finder/assets/clinic-floor-plan.svg?url`, `apps/room-finder/maps/clinic.map.json?raw`, `apps/room-finder/src/map/clinic-layout.js` (`ENTRANCE_ID`); rooms via `Engine.getPlaces()` | data + named export |
| `mountMinimap`, `mountFullMap`, `mountTiltedView`, `Engine`, view and engine types | `@kit/index.js` (alias of `kit/engine/src/index.ts`) | named export |
| `addRoadPath`, `joinCrossings`, `blankDocument`, `addPlace` | `kit/maker/src/model/{junction,blank,places}.js` (via `@maker`) | named export |

No file under `site/src` defines its own copy of a palette colour, a voice sentence, the tilt
angle, the Autopilot algorithm or the driving step. `tests/no-copies.test.ts` scans `site/src`
for the literal `TILT_ANGLE_DEGREES = 50` and, per Requirement 13.2, for each `Page_Voice`
entry's exact text outside the Page_Voice file.

## Components and Interfaces

### Hero (`dom/hero.ts`)

The Hero needs drag, Ctrl+wheel and pinch zoom, click-to-destination and keyboard camera control
(Requirement 3). The kit provides all of these on the full map only, so **Decision D1** is:
the Hero mounts `mountFullMap(canvas, engine, { tilted: true, ...HERO_VIEW_OPTIONS })`. The full
map with `tilted: true` draws the same tilted, raised-block picture as `mountTiltedView`, and
`follow()` keeps the camera on the vehicle. Two consequences:

- Requirements 1.1 and 1.3 (which name `mountTiltedView`) and the glossary entries Hero and
  Live_Canvas are amended to say "the kit's tilted full-map view" as part of this same spec
  amendment (listed under "Decisions made on the user's behalf").
- The One map three views Section still uses `mountTiltedView` for its tilted view, because it
  needs no interaction.

`FullMap` ignores `heightFactors`, so Hero buildings use the kit's default height factor, not
City Run's `building: 1.2`. This is a small visual difference (reported at the Early_Look, which is done).

### Hero framing (amendment; replaces the old "central 20 percent" rule)

- **Full-bleed canvas.** The Hero canvas is `position: absolute; inset: 0` inside a Hero element of
  `min-height: 100vh` (with `100svh` as the first value so the mobile address bar does not push
  content below the fold), behind the header. The headline, sentence, Guidance_Line and the three
  buttons sit in a Hero_Band element anchored to the bottom of the First_Screen, over the canvas,
  with a dark vertical gradient (transparent at the top, the dark band colour from the palette file
  at the bottom). Nothing of the Hero is below the fold at 1280 by 800 and 375 by 667 (Requirement
  1.10). The band's text pairs are checked against the lightest map colour the band can lie over
  (Requirement 4.7): the palette file holds the band colour and the lightest ground colour, and
  `palette.test.ts` asserts at least 4.5 to 1 between each text colour and the band colour blended
  at the band's lowest opacity over that ground colour.
- **Close zoom.** On mount and on every remount the Hero sets the zoom so that the canvas width
  spans about four Block_Widths: `zoom = canvasWidthPx / (4 * blockWidthWorld)`, with
  `blockWidthWorld` read from the loaded City_Map (the median distance between neighbouring
  parallel road nodes, a pure function in `core/hero-framing.ts`), then held within the kit's own
  zoom limits (`MIN_ZOOM` and `MAX_ZOOM` in `zoomForBlocks`). The Follow_Range is 2 to 4.5
  Block_Widths across (Requirement 1.9) and the Hero aims at 4 at every width. The map bounds no
  longer limit the zoom (round amendment, Decision D12): the earlier clamp forced about 2.3 blocks
  across at 375 by 667 so that the whole canvas stayed inside the 810-unit-deep City_Map. That
  limit is gone, so the zoom at 375 px now follows the 4-block rule like the other widths.
- **Vehicle at about 60 percent of the height.** The camera follows the Vehicle with a vertical
  offset: the Vehicle is drawn at 0.60 of the canvas height and at the horizontal centre, so the
  view looks ahead. `follow()` of the kit centres the Vehicle, so `core/hero-framing.ts` computes
  the camera centre for a Vehicle position and a canvas size (`cameraFor(vehicle, zoom,
  canvasSize)`), and `camera-return.ts` and the Hero's per-frame follow use it through `pan`
  calls instead of `follow()` (Requirement 2.4). If the tilted projection moves the row of the
  Vehicle, the pure function is tested against the kit's own `projectTilted` so the drawn row is
  within 0.55 to 0.65.
- **Outside ground is drawn, not hidden (round amendment, replaces "No empty ground, ever").**
  The map-bounds clamp is removed: `clampCamera`, `visibleQuad`, `ZOOM_MARGIN` and the
  `MapBounds`-based clamp in `core/hero-framing.ts`, the `bounds` dependency of `hero-camera.ts`
  (`HeroCameraDeps.bounds`, the `clampCamera` call in `settle`) and the `framing.bounds` option of
  `createHeroInteraction` / `mountHero`. `mapBoundsOf` stays, because the Test_Probe uses it for
  the distance of the Vehicle to the map edge (a measurement only). The camera is now
  `cameraFor(vehicle, zoom, canvasSize)` and nothing else; a drag, a zoom or a Vehicle at a map
  corner can show ground beyond the City_Map. That ground is the Hero_Ground colour: the kit's
  `drawTiltedGround` fills the whole canvas below the horizon with the map style's `groundColor`,
  and City Run's map builder puts its palette `colors.ground` there. No view option exists or is
  needed, and `site/` defines no ground colour of its own (the palette test that forbids colour
  literals stays). The part of the canvas above the horizon is the kit's own sky; the framing
  test at both sizes reads one canvas pixel from the lower-left and lower-right corners at a
  camera moved past the map edge and asserts it equals the City_Map ground colour.
  If a screenshot shows the kit leaves the canvas unpainted above the horizon, the fix is a
  `.hero-canvas` CSS `background` set from a new page palette token (`palette.hero.ground`,
  exposed as `--hero-ground` by `core/palette-vars.ts`, checked by the hue test of Requirement
  13.5 against City Run's ground colour). `palette.band.lightestGround` is not that colour: it is
  City Run's label ground (`#fffaf0`), used for the band contrast check. Task 13.1 states in its
  commit body which of the two cases it found.
- **The Vehicle comes first.** While the camera follows, `cameraFor` puts the Vehicle on the
  Vehicle_Row (0.55 to 0.65 of the canvas height; the Hero aims at 0.60) and at the horizontal
  centre, at every Vehicle position including the four corners of the City_Map, at 1280 by 800
  and 375 by 667. The Vehicle stays inside the canvas with a margin of 5% of the canvas width and
  height. That margin is met by the row band and the column (centre within 10% of the width) with
  room to spare: the extreme values 0.55 to 0.65 and 0.40 to 0.60 are 0.05 or more inside the
  canvas. The new Property 7 checks it over all canvas sizes, positions and Follow_Range zooms.
- **Unit label.** The Hero's Engine is created as `new Engine({ distanceUnitLabel:
  DISTANCE_UNIT_LABEL })` with City Run's `DISTANCE_UNIT_LABEL` ("m") imported, exactly as
  `apps/city-run/src/main.ts` does. The Guidance_Line then reads "Turn right in 245 m".
- **Keys.** The kit's keys stay: `]` and `[` move the focus between places and Enter sets the
  destination. The Landing_Page adds no Tab handling on the canvas, so Tab leaves the canvas
  (no focus trap, consistent with Requirement 14.9). The earlier plan to use Tab between places
  is dropped.
- **Guidance_Line is not a live region.** The `aria-live` attribute is removed from the
  Guidance_Line element (decision accepted by the reviewer). The text is announced only through
  the one throttled polite live region (`announceThrottled`, at most one change per 2 seconds),
  so a screen reader does not read every frame's distance change.

### Opening_Frame (round amendment, Decision D11)

What the code does today: `mountHero.mountView()` mounts the kit view and calls
`heroInteraction.attach(handle, canvas)`, which calls `heroCamera.frame()` once. `frame()` reads
the camera back from the view (`read()`, two ground probes through the kit's `select`), applies
`zoomForBlocks` once (`needZoom`) and moves the view with `zoomAt` and `pan`. The kit draws on the
next animation frame and only when the engine has a position. Two gaps:

1. If `read()` finds no ground point at mount (the whole-city view on a narrow canvas, because
   the kit refuses a selection more than 100 units from a road), `frame()` returns and the
   framing happens on a later frame, after the kit may already have drawn the whole city.
2. In the normal (not still) mode the engine has no position until the first `sim.frame`, so
   whether the kit's first draw comes before or after the first framed frame depends on the order
   of two animation-frame callbacks.

The design closes both, in this order of preference, and keeps the second as a guard that always
exists:

- **Frame before the first draw.** `mountHero.mountView()` feeds the Vehicle's position to the
  engine (`engine.feedPosition` with `sim.getVehicle()` and the frame's time, the same call the
  simulation makes, without stepping the simulation) before it mounts, so the kit never draws a
  frame without a Vehicle, and the camera is set synchronously in `attach()` before any
  animation frame. For the read-back, `read()` falls back to the kit's known first camera (the
  whole-map fit it computes: `fit()` is already what the view starts with, so the camera is the
  fit of the map bounds into the canvas, which `hero-camera.ts` can compute with the kit's own
  `createCamera` and the map bounds from `mapBoundsOf`) when no ground point is found, then sets
  the Follow_Range zoom and the Vehicle row from that camera. After the move, the existing
  `verify` pass reads the camera back once more. I have not run this fall-back; if task 13.2
  finds that it cannot reproduce the kit's first camera exactly, the Framed_Gate below alone
  satisfies Requirement 1.13 (the canvas stays hidden until the read-back succeeds), and the
  commit body of 13.2 says which of the two was needed.
- **Framed_Gate (guard, Requirement 1.14).** The canvas carries `data-framed="false"` from mount;
  `styles.css` has `.hero-canvas[data-framed="false"] { visibility: hidden; }`. `hero-camera.ts`
  sets `"true"` only after a read-back shows zoom within the Follow_Range and the Vehicle row
  within 0.55 to 0.65 (the same numbers the probe reports). `HeroCameraDeps` gets a small
  `onFramed(): void` callback for this, which `hero-interaction.ts` passes through to a
  `setFramed(boolean)` that `mountHero` binds to the canvas attribute. `destroy()` sets it back to
  `"false"`, so a remount (hidden then shown, off-screen then back) never shows the previous
  camera or a fit-the-city frame. The kit may draw a frame while the canvas is hidden; no
  visitor sees it. In reduced motion, the still frame uses the same two steps with the vehicle on
  the depot.
- The Test_Probe adds `framed: boolean` (the attribute) to `HeroProbeState`, and
  `main.ts` leaves the rest as is.

### Wheel, touch, zoom buttons and hints (round amendment, Decision D10)

- **Wheel_Guard (`dom/hero-zoom.ts`).** A listener `wheel` on the Hero section element with
  `{ capture: true, passive: false }`. For an event whose target is the canvas it calls
  `event.stopPropagation()` so the kit's listener (which would `preventDefault()` and zoom) never
  runs, then asks the pure `wheelAction(event)` in `core/hero-zoom.ts`:
  - `{ kind: "scroll" }` for a plain wheel (no `ctrlKey`): the guard does nothing more, calls no
    `preventDefault`, so the browser scrolls the page. It does not call the camera's
    `visitorInput` and does not reset the 2-second return timer (Requirement 3.13). It offers the
    event to the Wheel_Hint.
  - `{ kind: "zoom", factor }` for `ctrlKey`: the guard calls `preventDefault()` (so the browser
    does not zoom the page) and `handle.zoomAt({ x, y }, factor)` with the pointer position in
    canvas CSS pixels, then `visitorInput()` and `returning.noteInput(nowMs)` as the old wheel
    path did. `factor` is `clamp(2^(-delta / 100), 0.5, 2)`, the kit's own wheel formula, with
    `deltaMode` lines converted to pixels (16 px per line) so a mouse notch and a trackpad pinch
    (small `deltaY` per event, `ctrlKey` set by the browser) both work. The kit's `zoomAt` holds
    the ground point under the anchor under the tilted projection, which keeps it within 2 px
    (Requirement 3.2), and limits the zoom to the kit's limits (3.3).
  - The old `["wheel", note]` entry in `bindInput` (`hero-interaction.ts`) is removed, and the
    `wheel` count in the "removes its input listeners" test changes accordingly.
- **Keys.** `+`, `=`, `-`, `_` already reach the kit and `note()` (the `CAMERA_KEYS` set); they
  stay as they are.
- **Touch today, and Touch_Guard (`dom/hero-zoom.ts`).** What the code does today: the kit's
  `bindInput` writes `canvas.style.touchAction = "none"` inline (so the `touch-action: none` of
  `.hero-canvas` in `styles.css` and any page CSS lose to it), treats the pointer events that a
  one-finger touch produces as a drag, and calls `preventDefault()` on every `touchstart`,
  `touchmove`, `touchend` and `touchcancel` (`passive: false`). So today one finger pans the map and
  the page cannot scroll over the Hero; `hero-interaction.ts` only observes this (`["touchmove",
  note]` and the pointer drag). The kit cannot be told to behave differently and this round changes
  no kit file, so, like the Wheel_Guard, the Touch_Guard listens on the Hero section element with
  `{ capture: true, passive: false }` for `touchstart`, `touchmove`, `touchend`, `touchcancel` and
  for `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, and for an event aimed at the
  canvas (touch events, and pointer events whose `pointerType` is `"touch"`) it calls
  `event.stopPropagation()` so the kit's listeners never run. Mouse and pen pointer events are not
  touched and reach the kit as before, so a mouse drag pans (Requirement 3.1). Then:
  - **One finger** (`touches.length === 1`): the guard calls no `preventDefault`, calls no `pan`,
    and does not call `visitorInput` or `noteInput` (Requirement 3.16). The browser scrolls the
    page because the canvas allows vertical panning: after every mount and remount the Hero sets
    `canvas.style.touchAction = "pan-y"` (the kit's `destroy` restores its remembered value, and the
    new mount writes `"none"` again, so this runs in `attach()` after each mount). The CSS
    `touch-action: none` on `.hero-canvas` becomes `pan-y` too, for the time before the first
    mount. A one-finger move offers the event to the Touch_Hint. A one-finger press and release
    that moves under `CLICK_MAX_MOVE_PX` (5 px) is a tap: since the kit no longer sees that
    pointer, the guard calls the handle's `select({ x, y })` with the canvas-local point on
    `touchend`, and the existing `onSelect` path sets the destination (Requirements 3.4, 3.5, 3.7).
  - **Two fingers** (`touches.length === 2`): the guard calls `preventDefault()` on `touchstart` and
    `touchmove` (they are cancelable before the browser has taken the gesture over; the page then
    neither scrolls nor zooms), and from the previous and the current positions of the two touches
    the pure `touchAction` in `core/hero-zoom.ts` returns the midpoint move `(dx, dy)` and the pinch
    factor `distance / previousDistance`, held between 0.5 and 2. The guard calls `handle.pan(dx,
    dy)` (the map moves with the midpoint, so the grabbed point stays within 2 px, Requirement 3.17)
    and then `handle.zoomAt(midpoint, factor)` (the point under the midpoint stays within 2 px, and
    the kit's own limits hold, Requirements 3.2, 3.3), then `visitorInput()` and
    `returning.noteInput(nowMs)`. `touchend` with fewer than two fingers ends the gesture; a finger
    that stays down does not start a pan, it starts a one-finger scroll again.
  - The old `["touchmove", note]` entry in `bindInput` (`hero-interaction.ts`) is removed, like the
    wheel entry. The pointer drag entries there stay for the mouse.
  - Stated limit, not verified until the browser check runs: if one finger has already started a
    page scroll and a second finger then lands, the browser may have taken the gesture over and
    reports the later `touchmove` events as not cancelable. The guard then calls no `preventDefault`
    and no `pan`, and a new two-finger gesture started from a rest works.
- **Zoom_Buttons.** `renderShell` (`core/shell.ts`) adds a `<div class="zoom-controls">` after the
  canvas with two `<button type="button">` (`#hero-zoom-in`, `#hero-zoom-out`), each with an
  `aria-label` from `pageVoice.zoomInLabel()` and `zoomOutLabel()`, and a visible symbol from
  `zoomInSymbol()` and `zoomOutSymbol()` (Page_Voice entries too, because Requirement 13.1 holds
  every visible string). CSS: `position: absolute; top: 56px; right: 16px; z-index: 3`, each
  button `min-width: 44px; min-height: 44px`, stacked in a column, so they sit at the top right
  below the header, away from the Hero_Band at the bottom and from the Play button and error slot
  at the top left. A press calls `handle.zoomAt({ x: width / 2, y: height / 2 }, ZOOM_BUTTON_FACTOR)`
  (1.5 in, its inverse out), then `visitorInput()` and `noteInput`. They are in tab order after
  the canvas and before the Hero_Band buttons. Enter and Space work because they are `<button>`.
- **Wheel_Hint and Touch_Hint.** `core/hero-zoom.ts` has `createHintRule({ enabled })` returning
  `shouldShow(): boolean` true on the first call only, and only when `enabled` is true. `main.ts`
  reads `matchMedia("(any-pointer: fine)")` and `matchMedia("(any-pointer: coarse)")` once and makes
  two rules: the wheel rule is enabled when a fine pointer exists; the touch rule is enabled when a
  coarse pointer exists and no fine pointer does. `dom/hero-zoom.ts` calls the wheel rule on the
  first plain-wheel event and the touch rule on the first one-finger `touchmove`, then writes
  `pageVoice.zoomHint()` or `pageVoice.touchHint()` into the same `<p class="wheel-hint"
  aria-hidden="true" hidden>` (top: 112px, left: 16px, `pointer-events: none`, clear of the
  header, the Play button, the Zoom_Buttons and the band) and announces the same text through the
  Hero's existing throttled polite live region (`announceThrottled`), so a screen reader hears it
  once. Each rule shows at most once per page load. `main.ts` passes a `schedule(ms, fn)`
  (`window.setTimeout`) so the hint hides after 5 seconds without a clock read in the module; a
  test passes a fake `schedule`.
- **Page_Voice.** New entries: `zoomInLabel`, `zoomOutLabel`, `zoomInSymbol`, `zoomOutSymbol`,
  `zoomHint` (for example "Hold Ctrl and scroll to zoom the map."), `touchHint` ("Use two fingers
  to move the map, pinch to zoom."). `heroCanvasLabel` changes from
  "...Drag to pan, scroll to zoom, click a place to go there." to a sentence that says: with a
  mouse drag to pan; with a finger, one finger scrolls the page, two fingers move the map and a
  pinch zooms; hold Ctrl and scroll or press plus and minus or use the two zoom buttons to zoom,
  arrow keys to move, `]` and `[` and Enter to pick a place (Requirement 14.5). The existing
  `page-voice.test.ts` entries list gets the new entries.

```ts
export interface HeroDeps {
  engine: Engine;                    // the shared Hero_Engine
  canvas: HTMLCanvasElement;         // Live_Canvas of the Hero
  liveRegion: HTMLElement;
  guidanceLine: HTMLElement;
  services?: Partial<MountServices>; // tests pass fake requestFrame etc.
  reducedMotion: boolean;
}
export interface HeroHandle {
  destroy(): void;  // called on a Visibility_Gate loss
  remount(): void;  // mounts again on the same canvas, then calls follow()
}
export function mountHero(deps: HeroDeps): HeroHandle;
```

```ts
// core of mountHero
const handle = mountFullMap(deps.canvas, deps.engine, {
  tilted: true,
  tiltAngleDegrees: HERO_VIEW_OPTIONS.tiltAngleDegrees,
  blockDetail: { ...HERO_VIEW_OPTIONS.blockDetail },
  playerMarker: HERO_VIEW_OPTIONS.playerMarker,
  onSelect: (selection) => handleSelection(selection), // sets the destination or shows the lake/no-way line
  liveRegion: deps.liveRegion,
  services: deps.services,
});
if (isViewError(handle)) { showHeroError(viewError(handle.message)); return inertHandle; }
handle.follow();
```

`camera-return.ts` (Decision D4) wraps the handle's `pan` and `zoomAt` calls. After 2 s without
camera input it glides the camera to the vehicle over 1 s by repeated `pan` calls with shrinking
deltas, then calls `follow()` once the distance is under 1 px. A new gesture cancels the glide.
`follow()` alone is not used for the glide because it recentres instantly.

### Vehicle simulation (`core/next-place.ts`, `dom/hero.ts`)

```ts
export interface NextPlaceInput {
  places: readonly PlaceData[];
  currentPlaceId: string | undefined;     // the place just reached
  canReach: (place: PlaceData) => boolean; // injected engine probe
  rng: () => number;                       // injected, so tests are deterministic
}
export function pickNextPlace(input: NextPlaceInput): PlaceData | undefined;
```

The Landing_Page has its own small picker instead of City Run's `pickDestination`.
`pickDestination` skips every place closer than `DEFAULT_MIN_DISTANCE = 200` world units to the
car (verified in `apps/city-run/src/run/picker.ts`); the Landing_Page only needs "a different
place with a route", and the picker lives in `site/src/core` because it is page logic, not an
application change.

`dom/hero.ts` per frame, called from `frame-loop.ts`:

```ts
for (const stepMs of stepper.advance(dtMs)) {
  vehicle = driveStep(world, vehicle, autopilotControls(vehicle, engine.getRemainingRoute()), stepMs);
}
engine.feedPosition(vehicle, nowMs);
if (engine.getGuidance().arrived) {
  const next = pickNextPlace({ places: engine.getPlaces(), currentPlaceId: lastPlaceId, canReach, rng });
  if (next) { engine.setDestination({ placeId: next.id }); lastPlaceId = next.id; }
  else showGuidanceLine(pageVoice.noDestination());  // Req 2.7
}
```

### Visibility_Gate (`dom/visibility-gate.ts`)

```ts
export interface VisibilityGate {
  isVisible(): boolean;
  onChange(cb: (visible: boolean) => void): () => void; // returns unsubscribe
  destroy(): void;
}
export function createVisibilityGate(
  element: Element,
  services?: { observeIntersection?: typeof IntersectionObserver; doc?: Document },
): VisibilityGate;
```

`isVisible()` is `intersectionRatio > 0 && document.visibilityState === "visible"`. Each Section
has its own gate on its own container, so Requirements 5.3/5.4, 7.4/7.5, 8.8 and 9.10 are
independent per Section. The Hero destroys and remounts its handle (Decision K2). The other
Sections stop calling `feedPosition` and `advance` while hidden.

### Street_Closure (`core/street-closure.ts`, `dom/block-the-road.ts`)

City Run's streets carry no names (`city-layout.ts`: "Streets carry no names"). The map has a
real place named "Clock Hall" (`id: "clock-hall"`, at x 108, y 242), beside node `n-1-2`. The
closed street is the road `r-n-1-2-n-1-3` (a `side` road from `n-1-2` at 100, 250 to `n-1-3` at
100, 350, present in `city.map.json`). The button names the street by the place beside it
(Decision D2): "Close the street by Clock Hall".

```ts
export const CLOSED_ROAD_ID = "r-n-1-2-n-1-3";
export const CLOSURE_PLACE_ID = "clock-hall";
export function withStreetClosed(mapText: string): string; // adds one wall polygon
```

`withStreetClosed` parses the text, appends one `blockedAreas` entry `{ id: "street-closure",
kind: "wall", polygon }` where the polygon is a rectangle x 94 to 106, y 290 to 310 across the
middle of `CLOSED_ROAD_ID`, and returns `JSON.stringify(parsed, null, 2)`. The rectangle crosses
only that road. Opening the street loads the original text, which `dom/block-the-road.ts` keeps
in a variable, so the round trip of Requirement 6.10 holds exactly.

`engine.loadMap` clears the route and the position (`getPosition()` is empty after a load), so
after each load `block-the-road.ts` asks the Hero to call `feedPosition` with the Sim_Vehicle and
`setDestination` with the previous destination before the next frame.

**Which line is shown.** City Run's `voice.ts` has no function that says a street is closed or
open. Its functions are `rerouteNotice()` ("Wrong turn, no drama. New route found. Keep going."),
`noWay(cause, engineMessage)`, `viewNotice(message)` ("Dispatch notes: ..."), and the run, result
and help lines. The mapping is:

| Situation | Line | Source |
| --- | --- | --- |
| Street closed (Req 6.5) | `pageVoice.streetClosed(placeName)`: "The street by Clock Hall is closed. The route now goes round it." | Page_Voice (owner decision 1 in `requirements.md`). Until then: `viewNotice(notice.message)` with the Engine's notice for `CLOSED_ROAD_ID` |
| Street open (Req 6.6) | `pageVoice.streetOpen()` | Page_Voice; Requirement 6.6 does not limit this line to City Run lines |
| No way after closing (Req 6.7, 6.8) | `noWay("other", engineMessage)` | City Run voice, with the Engine's no-way message |
| Route replanned, still reachable | none beyond the closed line | `rerouteNotice()` is not used: it says the driver took a wrong turn, which is untrue here |

This satisfies Requirement 6.5 and 12.2 without a new sentence in City Run's voice and without
a change to `voice.ts`. The closed line is a Page_Voice sentence that names the place the street
is by (the name of `CLOSURE_PLACE_ID`, read from the engine) and says that the route goes round
it. The line is shown only when the engine reports the road as blocked, so the sentence is never
shown for a closure that did not take effect (Decision D13, which replaces D3 for this line).

### Lake line (`core/lake-line.ts`)

A click on the lake is detected by testing the click point against the `lake` blocked area read
from the loaded map (`engine.getMap().blockedAreas`), and the line is `noWay("lake",
engineMessage)` with the engine's own message passed through. The joke text ("The lake
disagrees.") already lives in `voice.ts` and is reused unchanged.

### Three views (`dom/three-views.ts`)

```ts
export function mountThreeViews(deps: {
  engine: Engine;   // the SAME Hero_Engine instance (Requirement 7.2)
  canvases: { mini: HTMLCanvasElement; flat: HTMLCanvasElement; tilted: HTMLCanvasElement };
  liveRegion: HTMLElement;
  gate: VisibilityGate;
}): { destroy(): void };
```

The three mounts are `mountMinimap`, `mountFullMap` (`tilted: false`) and `mountTiltedView`. They
read the same engine and each redraws when the engine's versions change, so position, route and
destination stay equal across views (Requirements 7.2, 7.3). A click on the flat full map sets
the destination on the engine in the normal way.

### Cards (`dom/cards.ts`)

- City Run card: a small `Engine` loaded with the City Run map text, `mountTiltedView`, and one
  fixed Sim_Vehicle position. It shows ground, roads and the player marker (Requirement 8.2).
- Room Finder card: a small `Engine` loaded with `clinic.map.json`, `mountFullMap` with the
  floor plan picture decoded by `decodePicture` from `apps/room-finder/src/picture.ts`, and a
  fixed destination from `ENTRANCE_ID` to one room, so the preview shows the picture, one route
  line and one room name (Requirement 8.3).

Both previews are gated by the Visibility_Gate. If time is short they draw one static frame
(see "What to cut first").

### Replay (`core/replay-script.ts`, `core/replay-runner.ts`, `dom/replay-view.ts`)

```ts
export interface ReplayRoadStep { kind: "road"; points: Array<{ x: number; y: number }>; roadKind: RoadKind }
export interface ReplayPlaceStep { kind: "place"; at: { x: number; y: number }; name: string; category: string }
export type ReplayStep = ReplayRoadStep | ReplayPlaceStep;
export const REPLAY_SCRIPT: readonly ReplayStep[]; // hand-written, at most 6 roads and 2 places

export function applyReplayStep(doc: MakerDocument, step: ReplayStep): MakerDocument;
export function runReplayScript(blankSize: { width: number; height: number }): MakerDocument[]; // one Document per step
```

A `"road"` step calls `addRoadPath` then `joinCrossings`; a `"place"` step calls `addPlace`. Each
resulting `Document` is serialized with the kit's `saveMap`, loaded into a small Replay `Engine`
with `loadMap`, and drawn with a flat `mountFullMap`. A `LoadResult` with `errors` stops the
Replay and shows the last good map as a still (Requirement 9.7). No `Date.now`, `Math.random` or
DOM call is in `runReplayScript`'s call graph, so two runs give byte-identical text
(Requirement 9.8).

### Counts (`scripts/counts-scan.ts`, `scripts/counts.ts`, `core/counts-types.ts`)

```ts
export interface Counts { testCount: number; specCount: number; }
```

The universe is one function, `scanRepository(root): Counts`, in `scripts/counts-scan.ts`. Both
`scripts/counts.ts` and `tests/counts-match.test.ts` call it, so the two cannot drift.

- **Test files**: every `*.test.ts` file under the repository root, skipping `node_modules`,
  `dist`, `dist-site` and `.work`. These are the real locations today: `apps/city-run/tests`,
  `apps/room-finder/tests`, `kit/engine/tests` (with `helpers` and `views`), `kit/maker/tests`,
  `kit/demo/tests`, `kit/scripts`, `kit/scripts/hooks` and `scripts/hooks`. Playwright files
  (`e2e/*.spec.ts`) are not counted, because they are not part of the default suite.
- **Counting rule (conservative)**: a case is one call to `it(` or `test(`. A call to
  `it.each(` or `test.each(` counts the rows of its argument when that argument is a literal
  array, and 1 otherwise. The scan never counts more than the cases that really exist.
- **Spec count**: folders directly under `.kiro/specs/` that contain `requirements.md`,
  `design.md` and `tasks.md`.

`scripts/counts.ts` writes `site/src/generated/counts.json`. `dist-site/` and
`site/src/generated/` are added to the root `.gitignore` (today it lists `node_modules/`,
`dist/`, `.work/`, `test-results/`, `playwright-report/`). `dom/main.ts` does a static
`import counts from "../generated/counts.json"`, which Vite inlines, so the page makes no
request for it (Requirement 16.3). `site/` `npm test` and `npm run build` fail with a plain
message when the file is missing; `npm run build:site` creates it first.

`tests/counts-match.test.ts` calls `scanRepository` itself and asserts that the rendered page
text contains exactly those two numbers, naming the figure that differs (Requirement 10.7).

### Code_Sample (`core/code-sample.source.ts`)

The sample is a real module of exactly eight lines. It imports from `@kit/index.js`, the
specifier City Run, Room Finder and the maker use for the kit's public entry (`kit/engine/src/index.ts`,
mapped by the alias in each `vite.config.ts` and `vitest.config.ts`). It reads no clock and
passes timestamp `0`. The methods are the ones documented in `kit/engine/docs/api.md`:
`loadMap`, `feedPosition`, `setDestination`, `getRoute`.

```ts
import { Engine } from "@kit/index.js";
export function findRoute(mapText: string, placeId: string) {
  const engine = new Engine();
  if ("errors" in engine.loadMap(mapText)) return undefined;
  engine.feedPosition({ x: 0, y: 0, headingDegrees: 0 }, 0);
  engine.setDestination({ placeId });
  return engine.getRoute();
}
```

The page shows the raw text of this file (`import sample from "../core/code-sample.source.ts?raw"`
in `dom/main.ts`). `tests/code-sample.test.ts` does three things:

1. imports the same file as a module (the Vitest alias resolves `@kit`) and calls
   `findRoute(cityMapText, "clock-hall")`, asserting that it returns a `Route`, and that
   `findRoute("not a map", "clock-hall")` returns `undefined`;
2. imports the same file with `?raw`, asserts it has exactly eight lines and imports only from
   `@kit/index.js` (Requirement 10.9);
3. asserts that the code block on the built page equals that raw text character for character.

Because the page text and the executed code are one file, they cannot differ.

### Page_Voice and Palette (`core/page-voice.ts`, `core/palette.ts`)

Same shape as City Run's `voice.ts` and `palette.ts`: one object of named functions for every
sentence, and one object of colour tokens plus `textPairs` and `linePairs` arrays that the
contrast test iterates (the pattern in `apps/room-finder/src/palette.ts`).
`tests/palette-hue.test.ts` converts each non-neutral hex to HSL and checks a circular hue
distance of at most 20 degrees to one hue in either application palette (Requirement 13.5).

### Accessibility and reduced motion

- `skip-link.ts`: the first focusable element; `href="#block-the-road"`; moves focus with
  `tabindex="-1"` and `.focus()` (Requirement 14.8).
- `live-region.ts`: one `aria-live="polite"` element per Section that needs one (never the
  Guidance_Line itself, see "Hero framing"). A pure helper
  `announceThrottled(el, text, nowMs)` in `core/announce-throttle.ts` decides whether to write:
  at most one change per 2 seconds, and none when the text is unchanged (Requirement 14.6).
- `focus-outline.ts` reads the kit's `FOCUS_INDICATOR` values (colour, width, offset) from
  `accessibility.ts` and applies them as CSS custom properties.
- Reduced motion is read once in `dom/main.ts` with `matchMedia("(prefers-reduced-motion:
  reduce)")` and passed down as a boolean.

## Data Models

No new persisted data model. The Landing_Page reads the kit's `EngineMap`, `PlaceData` and
`Route` types, City Run's `Palette`, and Room Finder's room data, all unchanged. The only new
build artifact is `Counts`, and `REPLAY_SCRIPT` is an in-memory literal.

```ts
// core/page-voice.ts shape (illustrative)
export interface PageVoice {
  heroHeadline(): string;
  heroSentence(): string;
  noDestination(): string;
  streetOpen(): string;
  closeButtonLabel(): string;   // "Close the street by Clock Hall"
  openButtonLabel(): string;
  threeViewsLabel(view: "minimap" | "flat" | "tilted"): string;
  cardSentence(app: "cityRun" | "roomFinder"): string;
  cardAlt(app: "cityRun" | "roomFinder"): string;
  footerCredits(): string;
  skipLinkLabel(): string;
}
```

The place name in the button labels comes from the map (`engine.getPlaces()`), not from a typed
copy.

## Kit and application support

| # | Question | Finding | Action |
| --- | --- | --- | --- |
| 1 | Hero view options exported? | `TILT_ANGLE_DEGREES` and `BLOCK_DETAIL` are exported from `apps/city-run/src/views.ts`. `"vehicle"` is an inline literal in several mount calls. | **K1**: add one line `export const HERO_VIEW_OPTIONS = { tiltAngleDegrees: TILT_ANGLE_DEGREES, blockDetail: BLOCK_DETAIL, playerMarker: "vehicle" } as const;`. No existing code is changed. Its own commit with a test pinning the shape. |
| 2 | Pause a mounted view? | No pause or resume on any handle. `destroy()` removes the frame loop. A view only redraws when an engine version changes. | **K2**: the Hero destroys its handle on a Visibility_Gate loss and mounts a new one on return, then calls `follow()`. Other Sections stop feeding their engine, so their views draw no new frames. No kit change. |
| 3 | Camera, click and keyboard from the public API? | Only the full map has `pan`, `zoomAt`, `fit`, `follow`, `isFollowing`, `onSelect` and built-in pointer, wheel, touch and key bindings. | **D1** and **D4** above. No kit change. |
| 4 | Street closure and lake line sourcing? | `blockedAreas` entries are plain `{ id, kind, polygon }`. The `lake` area has `kind: "water"`. `classifyNoWayCause` and `voice.noWay` exist. The engine returns a `Notice` (`roadId`, `blockedAreaId`, `message`) for each road left out. | Reused as described above. No change. |
| 5 | One engine for several views? | `MinimapEngine` and `FullMapEngine` are read interfaces. Several mounts on one engine are documented. | No change. |
| 6 | Counts definition and location? | Test files sit in the folders listed under "Counts". | New scripts as described above. |
| 7 | Maker model importable by source path? | Yes (see Overview). | `@maker` alias in `site/` config only. |
| 8 | Eight-line Code_Sample as a tested source file? | `?raw` imports of repository data files are already used. | `core/code-sample.source.ts` as described above. |
| 9 | Sub-path serving? | `city-run`, `room-finder` and `maker` each use `base: "./"`. | `site/vite.config.ts` uses `base: "./"`. |
| 10 | Module layout, voice, palette, accessibility conventions? | Set by City Run and Room Finder. | Followed. |
| 11 | Test conventions? | `fc.assert(fc.property(...), { numRuns: 100 })`; Playwright `projects` split desktop and phone; `apps/city-run/e2e/frame-time.spec.ts` collects frame gaps and writes JSON; `kit/maker/scripts/timing.ts` is the three-at-once timing harness. | Followed; see "Testing Strategy". |

## Site build (`scripts/build-site.ts`, root `package.json`)

```ts
// scripts/build-site.ts (run with `npm run build:site` from the repository root)
// 1. build city-run, room-finder, maker, then site, each with base "./" (relative paths),
//    each with `npm run build --prefix <path>`
//    - on any failure: print which build failed, exit 1, delete any partial dist-site/ (Req 17.6, 17.7)
// 2. assemble dist-site/: site dist at the root, then city-run/, room-finder/, maker/ (Req 17.2, 17.3)
// 3. verify every entry page landed; otherwise exit 1 (Req 17.7)
```

The Counts_Script is out of scope (built later by the owner with the In the box Section); the
build has no counts step.

The root `package.json` (today only `test:hooks`) gains `"build:site": "vite-node
scripts/build-site.ts"` and a root dev dependency on `vite-node`. The task checks that the Vite
config of each of the three apps and of `site/` sets `base: "./"`, and fixes it where it does not
(a config line, tested by reading the built `index.html` for relative `src` and `href` values).

`site/e2e/sub-path.spec.ts` starts its own Node `http.createServer` in `beforeAll`, serving
`dist-site/` under a prefix such as `/demo/kit/`, and asserts that the four entry pages load with
zero failed requests and zero page errors (Requirements 16.2, 17.10).

## Error Handling

- Hero mount refusal (`ViewError`): shown with City Run's `viewError(message)` in the Hero's
  error slot; other Sections mount independently (Requirement 1.7).
- Map load failure (`loadMap` returns `{ errors }`): shown with `mapLoadError` (City Run's
  voice); the Hero draws nothing and the other Sections stay readable (Requirement 1.6).
- No route to the next place: a Page_Voice line in the Guidance_Line, no `setDestination`, the
  vehicle stays put (Requirement 2.7). Fewer than 2 places: a Page_Voice line and no
  `setDestination` call (Requirement 2.8).
- Street closure leaves no way: the `noWay("other", ...)` line, no route drawn, the button
  stays usable (Requirements 6.7, 6.8).
- Card picture or map load failure: the card's Text_Alternative replaces the canvas, using the
  hide/show pattern of `apps/room-finder/src/page-shell.ts` (Requirement 8.5).
- Replay step rejected by the Engine: the timer stops, the last good map is shown as a still, and
  a Page_Voice message says the Replay could not play (Requirement 9.7).
- Counts script failure: `build-site.ts` prints the script's message and exits 1 before any
  other build (Requirements 10.8, 17.4).
- Missing link target (Requirement 4.8): the Site_Build verifies that every linked entry page
  exists. At run time the button handler only shows a Page_Voice message if navigation fails.

## Testing Strategy

**Unit and property split.** Unit tests cover examples, edge cases and DOM wiring. Property
tests (fast-check, `numRuns: 100`) cover the seven properties below (Properties 3, 4 and 5 belong to out-of-scope sections). Property files are
`site/tests/*.property.test.ts`. Each property test carries the comment
`Feature: landing-page, Property N: <title>`.

### Acceptance criteria prework

Most criteria of Requirements 1 to 17 are DOM, visual or timing criteria (mount wiring, layout,
contrast, frame time) and are covered by unit tests or Playwright checks. The criteria that hold
"for all inputs" are the four in Requirement 18.2 and two more: the lake-click line, and the
counts scan never overstating.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of
a system — essentially, a formal statement about what the system should do. Properties serve as
the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Next destination differs and is reachable

For all non-empty lists of places with at least one other place reachable from the current
position, and any place just reached, `pickNextPlace` returns a place whose id differs from the
place just reached and for which `canReach` returns true.

**Validates: Requirements 2.5, 18.2**

### Property 2: Street closure round trip

For all valid map texts (the City Run map and generated variants of it), loading the text
produced by `withStreetClosed` and then loading the original text again into the same engine
gives a map deep-equal to loading the original text directly, and the closed map leaves out
`CLOSED_ROAD_ID` while the original does not.

**Validates: Requirements 6.2, 6.3, 6.10, 18.2**

### Property 3: Every Replay step yields a loadable map

For all prefixes of `REPLAY_SCRIPT` (length 1 to the full script), the `Document` produced by
`runReplayScript` after that prefix, serialized and given to `engine.loadMap`, loads without
errors.

**Validates: Requirements 9.6, 18.2**

### Property 4: Replay determinism

For two independent calls to `runReplayScript` with the same blank size, the lists of `Document`s
are deep-equal at every index, and the serialized text of each is byte-identical.

**Validates: Requirements 9.8, 18.2**

### Property 5: Counts scan never overstates

For all synthetic test-file texts built with a known number of `it(`, `test(` and
`it.each([...])` calls, the scan's count is at most the true number of cases, and equal when
every `it.each` argument is a literal array.

**Validates: Requirements 10.5**

### Property 6: Lake click always gives the lake line

For all points inside the `lake` polygon, the click handler returns `noWay("lake", message)`,
and for all points outside the polygon's bounding box it does not return a lake line. Points
are sampled by rejection against a point-in-polygon test.

**Validates: Requirements 4.6**

### Property 7: The camera always puts the Vehicle on the Vehicle_Row and inside the canvas

For all canvas sizes from 375 by 600 to 2560 by 1440, all Vehicle positions (generated over the
City_Map bounds widened by one Block_Width, plus the four corners of the City_Map bounds and the
four midpoints of its edges as fixed examples in the same property run) and all zooms in the
Follow_Range (from `zoomForBlocks(width, blockWidth, 4.5)` to `zoomForBlocks(width, blockWidth, 2)`),
the camera returned by `cameraFor` draws the Vehicle, projected with the kit's `projectTilted` at
the Hero's tilt, at a row between 0.55 and 0.65 of the canvas height, at a column within 10% of the
canvas width of the centre, and inside the canvas with a margin of at least 5% of the canvas width
and height on every side.

This replaces the earlier property "Clamped camera never shows ground outside the map"
(`site/tests/hero-framing.property.test.ts`, which tested `clampCamera`, now removed). Runs under
1 second alone and with three suites at once; at least 100 cases.

**Validates: Requirements 1.9, 2.4**

**Retired text.** The earlier Property 7 ("Clamped camera never shows ground outside the map", validating
Requirements 1.11 and 1.12 as they stood before the last hero round) is retired with the clamp.
The task list keeps its completed task 8.2 as it was; task 13.1 replaces its test.

### Testing Strategy (continued)

**Timing budget** (Requirements 18.3, 18.4): `site/tests` runs under Vitest with
`environment: "node"`. The one-second budget alone and with three suites at once is checked the
way `kit/maker/scripts/timing.ts` checks it. `site/scripts/timing.ts` reuses
`kit/maker/scripts/timing-core.ts` by relative import and points it at `site/tests`
(`npm run test:timing` in `site/`). Found in the code: `site/package.json` already has the
`test:timing` script, but `site/scripts/timing.ts` does not exist yet (the timing harness was out
of scope), and `site/e2e/` has no `frame-time.spec.ts`. Task 13.4 adds both, because task 13.5
must run and report them.

**Unit tests**:
- Hero mount refusal message routing (fake `mountFullMap` returning a `ViewError`), and the
  Hero mount call receiving `tilted: true` plus the `HERO_VIEW_OPTIONS` values.
- `withStreetClosed` on the real City Run map: `getBlockedRoads()` lists exactly
  `CLOSED_ROAD_ID`, every place is still reachable from the depot, and `clock-hall` exists in
  the map with the name the button label uses.
- Street lines: the closed line equals `viewNotice(<engine notice message>)`; the no-way line
  equals `noWay("other", ...)`; no sentence is typed in `site/` for the closed line.
- Counts: a fixed, hand-counted sample set of test files matches the scanner exactly; the
  scanner's universe equals the folders listed under "Counts".
- Code_Sample: the three checks listed under "Code_Sample".
- Page_Voice scan, palette scan and no-copies scan, following City Run's `voice.test.ts`
  pattern.
- `camera-return.ts`: starts after 2 s idle, cancels on new input, ends at `follow()` within 1 s
  of fake-clock time.
- Visibility_Gate: fake `IntersectionObserver` and fake `document.visibilityState`; `isVisible()`
  combines both and `onChange` fires once per transition.
- `.gitignore` contains `dist-site/` and `site/src/generated/` and does not ignore `.kiro`.
- Last hero round, existing files changed only where the requirement changed:
  `site/tests/hero-framing.test.ts` (the clamp examples, the "limits the zoom-out to the map" and
  "reports bounds too small" cases go; the `cameraFor` row examples and the four-block examples
  stay; a new example per canvas size puts the Vehicle at each map corner and checks row and
  margin), `site/tests/hero-camera.test.ts` (the `insideMap` assertions, the edge-drag and
  zoom-out-never-shows-outside-ground cases go; the rig's Vehicle-row, return-glide and `follow`
  count cases stay; the `fire("wheel")` calls that stood for "the visitor moved the camera" become
  a drag or a Zoom_Button call; a new case: a plain wheel does not stop following),
  `site/tests/hero-interaction.test.ts` (the `clampCamera`/`mapBoundsOf` set-up at lines 272 to
  273 goes; the `wheel` and `touchmove` listener counts become 0 on the canvas and the camera-return
  cases use a mouse drag, a Ctrl+wheel or a key; its mouse pointer cases fire events without
  `pointerType` touch and are not changed), `site/tests/test-probe.test.ts` (no `quad` or `quadInsideBounds`),
  `site/tests/page-voice.test.ts` and `site/tests/shell.test.ts` (new entries and the Zoom_Buttons).
- New: `site/tests/hero-zoom.test.ts` (pure `wheelAction`: plain wheel gives scroll and no factor;
  Ctrl+wheel gives a factor between 0.5 and 2, below 1 for a positive `deltaY`; line-mode deltas;
  pure `touchAction`: two touches that move together give the midpoint move and factor 1, two that
  move apart give a factor above 1 held at 2, two that close give a factor below 1 held at 0.5; the
  hint rule shows once, never when not enabled; a fake `schedule` hides the hint; the Touch_Guard
  on a fake section element and a fake kit handle: touch events and `pointerType` touch pointer
  events are stopped, mouse pointer events are not; one finger never calls `preventDefault`,
  `pan` or `zoomAt`; two fingers call `preventDefault`, `pan` with the midpoint move and `zoomAt`
  at the midpoint with the factor; a one-finger tap under 5 px calls `select` once with the
  canvas-local point and a longer move does not; `touchAction` is `"pan-y"` after a mount and after
  a remount; the Touch_Hint shows once on the first one-finger move when the device is coarse-only
  and never otherwise; the
  Wheel_Guard on a fake section element never calls `preventDefault` for a plain wheel, calls it
  once for Ctrl+wheel, calls `stopPropagation` for both, and the fake kit handle's `zoomAt`
  receives the pointer anchor; the buttons call `zoomAt` with the canvas centre) and
  `site/tests/hero-opening.test.ts` (a fake kit mount that records the camera at each of its
  draws: the first draw after mount, after `destroy()` then `remount()`, and in reduced motion is
  at the Follow_Range with the Vehicle on the row; `data-framed` is `"false"` until the read-back
  succeeds, with a fake handle whose `select` finds no ground at first).

**Playwright checks** (`site/e2e/`, separate command `npm run test:e2e`):
- `drag-and-zoom.spec.ts`: real mouse drag and wheel; the grabbed point stays within 2 px.
- `click-place.spec.ts`: real click on a place; the Guidance_Line updates within one frame.
- `block-the-road.spec.ts`: real click; the live region announces the line and the route length
  changes (read through a test probe, as in `apps/city-run/e2e`).
- `reduced-motion-play.spec.ts`: `reducedMotion: 'reduce'`; still frame and Play button; the
  Hero starts only on activation.
- `hidden-then-shown.spec.ts`: page visibility override through the DevTools protocol; the first
  frame after showing is drawn within 1 second (Requirement 18.6).
- `hero-buttons.spec.ts`: each of the three buttons by click, tap and Enter or Space.
- `sub-path.spec.ts`: as described under "Site build".
- `hero-framing.spec.ts` (new): at 1280 by 800 and 375 by 667 it measures that the canvas covers
  the First_Screen, that no Hero element lies below the fold, that the Vehicle row is within 0.55
  to 0.65 of the canvas height (read through the test probe), that the visible width is about four
  Block_Widths (3.5 to 4.5, read through the test probe), that the document has no sideways scroll,
  that the Vehicle stays on the canvas with the 5% margin and on the Vehicle_Row while it drives,
  that a camera dragged past the map edge draws the City_Map ground colour in the canvas corners
  below the horizon (one pixel read, the colour from City Run's palette), and the contrast of the
  headline over the band. The test "a real drag to each of the four edges never shows ground
  outside the map" is removed (the camera is not limited by the map any more), and the
  `outside`/`quadInsideBounds` assertion in "the vehicle stays on the canvas, and the ground
  inside the map, while it drives" is removed; every Vehicle-row, Vehicle-column, blocks-across
  and drawn-vehicle pixel check stays as it is.
- `hero-opening.spec.ts` (new, task 13.2): an `addInitScript` wraps `CanvasRenderingContext2D.prototype.fill`
  and records `window.__test.getState()` at the first draw on `#hero-canvas` made while
  `data-framed` is `"true"`; the check passes only if that state has `blocksAcross` in the
  Follow_Range (2 to 4.5, and 3.5 to 4.5 at 1280 by 800), `vehicleRow` from 0.55 to 0.65, and
  `framed` true. It runs three ways: after load; after a load with `document.visibilityState`
  forced to `"hidden"` and then to `"visible"` with a `visibilitychange` event (first frame after
  being shown, within 1 second, Requirement 5.6); and after a hide and a show again (destroy and
  remount). It also asserts that `data-framed` is `"false"` and the canvas is not visible before
  the first framed state.
- `hero-wheel.spec.ts` (new, task 13.3): with a real mouse (`page.mouse.wheel`) over the Hero
  canvas and the page tall enough to scroll, a plain wheel changes `window.scrollY` and leaves the
  probe's `zoom` unchanged; with Ctrl held (`page.keyboard.down("Control")` then the wheel) the
  probe's `zoom` changes, `scrollY` does not, and the point under the pointer stays within 2 px
  (the probe's `getPlaces` screen position of the nearest place, before and after, after allowing
  for the zoom). It also presses both Zoom_Buttons by click and by Enter and Space (zoom goes up
  and down and stays inside the kit's limits), checks their 44 px size and that they do not
  overlap the headline, the sentence, the Guidance_Line or the three buttons (bounding boxes) at
  1280 by 800 and 375 by 667, and checks that the Wheel_Hint appears once after the first plain
  wheel on the desktop project and not at all on the phone project (touch, no fine pointer).
- `hero-touch.spec.ts` (new, task 13.3, phone project, a `hasTouch` context at 375 px; touch
  points sent with CDP `Input.dispatchTouchEvent`, as the Dragger of `hero-framing.spec.ts` does):
  one finger moving up or down over the Hero canvas changes `window.scrollY` and leaves the
  probe's camera unchanged; two fingers moving together move the probe camera with the grabbed
  point within 2 px and `scrollY` unchanged; two fingers moving apart zoom the map with the point
  under the midpoint within 2 px, inside the kit's limits, `scrollY` unchanged; a one-finger tap on
  a place sets the destination (the probe's destination changes within one frame); the Touch_Hint
  shows once after the first one-finger move. This check is also where the stated limit of the
  Touch_Guard (a second finger landing after a scroll has started) is looked at; if the browser
  does not behave as designed there, the report says so.
- `frame-time.spec.ts`: follows `apps/city-run/e2e/frame-time.spec.ts` (collect
  `requestAnimationFrame` gaps, drop the first, report median, p95, max, mean, write JSON) at
  1280 px and 375 px, at least 300 frames after at least 60 warm-up frames. Unlike City Run's
  measurement-only test, this one asserts `median <= 17` per width (Requirements 15.2, 15.3);
  a failing width is reported plainly and the limit is not raised.

**Default suite budget**: `site`'s own `npm test` runs a small pure core and is expected to take
a few seconds; the repository default suite stays under 60 seconds.

## Scope after the amendment

In scope: the Hero (with the framing above), the root Site_Build with the sub-path browser check,
the Block the road Section and the One map three views Section. Out of scope, added later by the
owner as further sections: the two app cards (Requirement 8), Draw your own and the Replay
(Requirement 9), In the box with the Counts_Script, Counts_File and Code_Sample (Requirement 10),
the Footer (Requirement 11), and the timing and final-report tasks. Design text elsewhere in this
document about those parts (Cards, Replay, Counts, Code_Sample, Properties 3, 4 and 5, and the
timing harness) is kept as a record for the owner and is not built by this spec. One exception:
the last hero round (task 13) adds the property timing script and the Hero frame-time check so
that the round's report can state measured numbers (Requirement 15 note).

The page structure must let sections be added: `main` contains a list of Sections, and each
Section is its own module under `site/src/dom/` and its own element in `index.html`'s `main`
(`hero`, `block-the-road`, `three-views`). A later Section is added by one new module and one new
entry in the list in `main.ts`, with no change to the existing Sections. The skip link target
`#block-the-road` stays.

## Decisions made on the user's behalf

All decisions below were approved by the reviewer, and their amendments are applied to `requirements.md` and `tasks.md` in the same commit as this note.

- **D1 (approved; amendment applied)**: the Hero mounts `mountFullMap({ tilted:
  true, ...HERO_VIEW_OPTIONS })`, not `mountTiltedView`. Criteria affected: Requirement 1.1
  ("mounted with the kit's `mountTiltedView`") and 1.3 (same wording for the view options),
  and the glossary entries **Hero** and **Live_Canvas**. The amendment replaces "the kit's
  `mountTiltedView`" with "the kit's tilted full-map view" in all four places. The One map three
  views Section (Requirement 7) keeps `mountTiltedView`. Consequence: buildings in the Hero use
  the kit's default height factor, because `mountFullMap` has no `heightFactors` option.
- **D2 (approved; amendment applied)**: City Run's streets have no names, so
  the closed street is identified by the place beside it. The closed road is
  `r-n-1-2-n-1-3`, next to the real place "Clock Hall" (`clock-hall`), and the button label is
  "Close the street by Clock Hall". Criterion affected: Requirement 6.1 ("the street name SHALL
  appear in the button label") becomes "the name of the place beside the street SHALL appear in
  the button label". No street name is invented.
- **D3 (approved; amendment applied to Requirements 6.5, 6.6 and 12.2)**: City Run's voice has no line that says a street is closed or open. The
  closed line is `viewNotice(<the Engine's notice message for the closed road>)`, which uses
  City Run's wrapper and the Engine's own text and adds no new sentence, so it meets
  Requirements 6.5 and 12.2. The open line is a Page_Voice sentence, which Requirement 6.6
  allows. If the reviewer wants a fixed City Run sentence for "closed", the alternative is to add
  one function to `voice.ts`, which is more than the export-line-only change that Requirement
  12.4 allows and would need its own amendment.
- **D4 (approved)**: the return to the vehicle (Requirement 3.8) is a 1 s glide built in `camera-return.ts`,
  because the kit's `follow()` recentres instantly.
- **K1 (approved)**: one new export line `HERO_VIEW_OPTIONS` in `apps/city-run/src/views.ts` (own commit,
  with a shape test). It omits `heightFactors` (see D1).
- **K2 (approved)**: the Hero destroys and remounts its handle when hidden or off screen; other Sections stop
  feeding their engine.
- **D5 (final; amendment applied)**: Hero framing. Full-bleed canvas behind the header, a dark
  gradient Hero_Band with the text over the map, close zoom of about four blocks across, the
  Vehicle at about 60 percent of the canvas height, and no empty ground ever. Replaces the old
  "central 20 percent" rule (Requirements 1.1, 1.9 to 1.12, 2.4, 4.7, 13.6). The "no empty
  ground" and clamp part is superseded by D12.
- **D6 (final)**: keys. The kit's `]` and `[` move between places and Enter sets the destination;
  Tab leaves the canvas (Requirement 3.11, consistent with 14.9).
- **D7 (final)**: the Engine gets the unit label "m" through City Run's `DISTANCE_UNIT_LABEL`
  (Requirement 4.3).
- **D8 (final)**: the `aria-live` attribute is removed from the Guidance_Line; announcement goes
  only through the throttled live region (Requirement 14.6).
- **D9 (final)**: scope. Cards, Draw your own, In the box, Footer and the measurement tasks are
  built later by the owner (see "Scope after the amendment").
- **D10 (last hero round; amendment applied)**: a plain mouse wheel over the Hero scrolls the
  page; the map zooms with Ctrl+wheel (also the browser's trackpad pinch), the two-finger pinch on
  touch, `+` and `-`, and two Zoom_Buttons. The kit's input binding calls `preventDefault()` on
  every wheel event and cannot be told not to, so a capturing Wheel_Guard on the Hero section
  stops the event before the kit sees it and does the Ctrl+wheel zoom itself with the kit's
  `zoomAt` (no kit change). Requirement 3.2 is rewritten; 3.13 to 3.15 and 14.5 are new or
  amended. The same holds for touch (amendment to this round): the kit sets `touch-action: none`
  inline and calls `preventDefault()` on every touch event, so one finger panned the map and the
  page could not scroll. A capturing Touch_Guard on the Hero section stops touch events and the
  pointer events of touches before the kit sees them: one finger scrolls the page (the canvas
  gets `touch-action: pan-y` after every mount) and a one-finger tap sets the destination through
  the handle's `select`; two fingers pan and pinch the map through `pan` and `zoomAt` and call
  `preventDefault`. The mouse still drags to pan. Requirements 3.1 and 3.2 are rewritten, 3.8 and
  3.9 name the two-finger move, 3.16 to 3.18 and 14.5 and 18.5 are new or amended. The earlier
  note that one finger still drags the map and does not scroll the page is dropped.
- **D11 (last hero round; amendment applied)**: Opening_Frame (Requirement 1.13, 1.14). The kit
  has no initial-camera option and draws on the next animation frame, so the Hero feeds the
  Vehicle position before mounting, frames the camera synchronously in `attach()` (with a computed
  fall-back when the view cannot be read yet) and keeps a Framed_Gate (canvas hidden until the
  read-back shows the Follow_Range and the Vehicle row). The fall-back is not verified; the gate
  alone satisfies the requirement.
- **D12 (last hero round; amendment applied)**: the "no ground outside the City_Map" rule is
  dropped (Requirements 1.9, 1.11, 1.12, 2.4, Property 7). The camera is limited by neither map
  bounds nor a clamp; the zoom-out limit is the kit's own. Ground outside the map is drawn in the
  City_Map's ground colour by the kit (map style `ground`, written from City Run's palette), so no
  option and no new page token is needed unless a screenshot shows unpainted canvas above the
  horizon (then `palette.hero.ground`, see "Outside ground is drawn, not hidden"). Supersedes the
  clamp part of D5. The Vehicle on the Vehicle_Row (0.55 to 0.65) and inside the canvas with a 5%
  margin comes first. Consequence: at 375 by 667 the Hero now shows about 4 blocks across, not
  about 2.3, and more ground beyond the map edge is visible.
- **Counts rule (approved)**: the Counts scan deliberately under-counts rather than risk over-counting, so the page cannot
  overstate test coverage.

- **D13 (owner decision 1 of `requirements.md`; replaces D3 for the closed line)**: the
  street-closed line is `pageVoice.streetClosed(placeName)`, in plain words, with no road id and
  no Engine notice text. `block-the-road.ts` still reads `engine.getBlockedRoads()` and shows the
  line only when `CLOSED_ROAD_ID` is in it. The no-way lines (Requirements 6.7 and 6.8) are not
  changed and still carry the Engine's message through City Run's `noWay`. Requirements 6.5 and
  12.2 are amended.
- **D14 (owner decision 2 of `requirements.md`)**: Click_Hint. One `<p id="hero-click-hint"
  class="click-hint">` in the Hero_Band, after the Guidance_Line in the reading order, with
  `pageVoice.clickHint()` written into the page at build time, so it shows without script.
  `hero.ts` hides it (`hidden = true`) the first time the visitor sets a destination on the map;
  `hero-interaction.ts` reports that through `onVisitorDestination`. A destination the
  simulation sets on its own does not hide it. It is plain text and is not announced in the live
  region. It does not share the slot of the Wheel_Hint and the Touch_Hint, which come and go
  within 6 seconds. Where it is drawn (changed while task 14.3 was built, see that task): under
  768 px it is a chip with its own ground, placed directly above the top edge of the band
  (`position: absolute; bottom: 100%`), and it takes no pointer; from 768 px it stands on the
  row of the Guidance_Line. The first build put it on a line of its own under the Guidance_Line
  at every width; on a phone 667 px high that made the band 62 px taller and laid it over the
  Vehicle. Requirement 3.19 is new.
- **D15 (owner decision 3 of `requirements.md`)**: each map card carries the second line
  `pageVoice.mapAction()` ("Drive this map") in a `<p class="card-action">` below its sentence.
  The two application cards and the maker card keep exactly one sentence (Requirement 8.9).
  Requirement 8.11 is new.
- **D16 (owner decision 4 of `requirements.md`)**: the Footer carries one link to the repository,
  `<a class="repo-link" href="https://github.com/BilalWalker/cartomancer">` with the link text
  `pageVoice.repoLinkText()`, which names the repository. It is the only address of the page with
  a scheme. It has no `target` attribute and loads nothing: the page makes no request to that
  origin unless the visitor follows the link (Requirements 16.3, 16.4). The test that forbids
  absolute addresses in the shell allows exactly this one and still forbids every other.
- **D17 (redesign round, task group 15, 2026-12-04; the owner asked for a redesign of how the
  pages look, not of the maps)**: the page takes the look written down in `docs/look.md`, shared
  with City Run, Room Finder and the maker. No requirement changes; the rules that hold it are
  named here. It replaces the look notes of the look and wording round (task group 14) where the
  two differ: the colours, the type of the names, the look of a card and of the box list. What
  task group 14 built stays: one solid button, the live strip, the header links, the plain
  closed-street line, the Click_Hint, the action line of a map card, the repository link.
  - **Palette (13.3, 13.5, 13.6, 14.7).** A night page in place of the neutral greys: ink with a
    little blue in it for the page and the band, bone for text, one amber for the solid button
    and for the marks of the page, a light step of the route blue for what is live. Every
    non-neutral value stays within 20 degrees of a hue of an application palette (13.5): the
    ink and the blue beside City Run's page and route line, the bone and the amber beside its
    sand and its roofs. The band colour keeps a relative luminance under 0.1 (13.6) and every
    pair is in `textPairs` or `linePairs`. Two new tokens: `page.accent` (the amber as text)
    and `page.hairline` (decoration only, in no pair).
  - **Type (13.7, 13.9, 4.1).** Names are set in a serif of the system ("Iowan Old Style",
    "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif): the headline, the Section
    headings, the name of the site, the name on a card, an item of the box. No font file and no
    `@font-face` (13.9). The headline is 28 px under 768 px (one line at 375 px, so the band is no taller than before), 60 px from 768 px and 76 px from
    1100 px (4.1 asks for at least 24 and 32). Body text stays 18 px in the system sans. Labels
    (header links, the name of a view, the action line of a card) are small spaced capitals.
  - **Sections (13.7).** Each Section opens with a thin line, its number (01 to 05, drawn by a
    CSS counter, so it is no text of the page) and its heading: 30 px, 32 px from 768 px, 40 px
    from 1100 px. Top padding 48 px, 72 px from 768 px.
  - **Maps on the page.** A double line round each of the three views; the name of a view is a
    label over its sentence. The two Zoom_Buttons are one joined control with a line in the band
    colour round it.
  - **Cards.** The five map cards are numbered I to V in a corner (a CSS counter). The name of a
    card is in the serif; "Drive this map" stands at the foot of the card over a thin line, as a
    label in amber with an arrow. The whole card still opens its link (the cover of the link
    lies over the number).
  - **Block the road.** From 900 px two columns: the sentence on the left, the panel with the
    button and its line on the right.
  - **In the box.** Five rows under thin lines, the name beside its sentence from 768 px, in
    place of two columns with a fifth item alone.
  - **Mark and icon.** The mark of the site is a small card turned nine degrees with the route
    colour along its foot, drawn by the style sheet in the existing `.site-mark`; the page icon
    shows the same card with a route on it.
  - **Motion.** None, as before.

## What to cut first

Draw your own, the cards, In the box and the Footer are already out of scope (owner builds them
later). If the budget runs short in the amended plan, cut from the end: the One map three views
Section first, then Block the road. Never cut the Hero framing or the build command.

1. **Draw your own** (Requirement 9): out of scope now; when the owner adds it, reduce to a still
   of a small pre-drawn map plus the button if budget is short.
2. **Card live previews** (Requirements 8.2, 8.3): draw one static frame at mount and no more,
   keeping the picture, route line and room or place name.
3. **Landing_Page keyboard extras**: drop any keyboard feature beyond the full map's built-in
   keys, including keyboard variants of the camera glide.

## Changes inside the kit, the applications or the maker

| Change | File | Commit |
| --- | --- | --- |
| Export `HERO_VIEW_OPTIONS` (K1): one new export line, no existing code changed | `apps/city-run/src/views.ts` | `City Run: export the Hero view options` with a test that pins the new export's shape |

The last hero round (task 13) changes no kit, application or maker file. No other kit, application or maker source file is changed by this spec. A kit defect found during
implementation is fixed in its own commit (fix and its tests) and listed here and in the
checkpoint report (Requirements 12.3, 12.4).
- **D18 (Night dispatch, task group 16, 2026-12-04; replaces the look of D17).** The owner saw
  the look of D17 running and did not accept it, was shown three new directions and chose the
  one named "Night dispatch" (`requirements.md`, owner decision 7, which also allows the font
  files this look uses). `docs/look.md` is rewritten for it. D17's structure stays where it
  still fits: the numbered Sections, the numbered map cards, the box as rows, Block the road in
  two columns, the labels. What D18 replaces is colour, type, depth and the mark. The page keeps
  its elements, words and order; no file under `src/dom/` and no word of the Page_Voice changes.
  - **Palette (13.3, 13.5, 13.6, 14.7).** A blue-black page (`#080b10`) with two lighter
    surfaces (`page.panel` `#0f141b`, new `page.raised` `#161d27`), cool white text, one lime
    (`#c8f73a`, dark text on it) for the solid button, the marks and what is live. New tokens,
    all decoration and in no pair: `page.edge` (the brighter edge of a surface on the map) and
    `page.shadow` (black; the style sheet mixes it with transparent). The amber and the bone of
    D17 are gone. Hue rule (13.5): the lime is the lime of City Run's HUD palette after its own
    task of this round; until then the hue test passes on the hues the applications already
    have, and it is run again after City Run changes. The band keeps a luminance under 0.1
    (13.6).
  - **Type (13.7, 13.9 as reworded, 4.1).** Names (headline, Section headings, the name of the
    site, a card, an item of the box, the number of a map card) are set in Urbanist ExtraBold,
    text in Work Sans Regular and SemiBold. Three `@font-face` rules in `src/styles.css`, each
    with `font-display: swap` and a `src` under `/fonts/`, which the build rewrites to a
    relative address; the files are in `public/fonts/` with the licence text of each typeface
    beside them, and `index.html` preloads the three. The fonts of the system stand behind both
    names in every stack. The Work Sans SemiBold file is declared for weights 600 to 700 and the
    Urbanist file for 700 to 900, so no weight is made up by the browser. Headline 30 px under
    768 px (one line at 375 px), 60 px and 76 px above. Body text stays 18 px.
  - **Depth.** A surface (card, the panel of Block the road, a view of the three, the zoom
    control, the Click_Hint chip) has an edge and a shadow in `--page-shadow`; the solid button
    has a glow of its own colour. No blur filter, no see-through surface, no motion.
  - **Hero_Band on a narrow screen.** Work Sans is wider than the fonts of the system, so the
    sentence under the headline takes four lines at 375 px. The gaps of the band under 768 px
    are smaller (bottom padding 16, sentence margin 12, row gap of the buttons 8), so that the
    band starts no higher than before and the one-finger move of the Touch_Hint check at y 300
    still reaches the map.
  - **Mark and icon.** A lime tile with a turn on it in the dark of the page, drawn by the
    style sheet with two gradients in the existing `.site-mark`; the page icon shows the same.
  - **Tests that change, and why.** `tests/palette-files.test.ts`: the test that allowed no font
    file and no `@font-face` rule checked the old 13.9; it now checks the new one (only the
    three files of `public/fonts`, each licence text present and saying SIL OFL 1.1, each file
    named in `THIRD_PARTY.md`, `@font-face` only in the style sheet and only with a local
    address). `tests/shell.test.ts`: "uses system fonts" becomes "Work Sans with the fonts of
    the system behind it"; the tests of D17's serif, mark and double line are replaced by tests
    of D18's faces, mark, edge and shadow. No check of size, contrast, order or words changes.

- **D19 (Day dispatch, task group 17, 2026-12-04; replaces the colours of D18).** The owner saw
  Night dispatch running and asked for the black background to go, was shown two replacements
  as pictures of the running pages and chose the light one: "A, light cool white". The owner
  was then asked whether the band under the headline may be light too, which criterion 13.6
  forbids, and said no (owner decision 8 of `requirements.md`). So the page is light and the
  Hero_Band stays dark, as 13.6, 6.7 and the glossary say. D18's faces, sizes, edges, shadows,
  numbers and mark shape stay; the layout stays.
  - **Page colours.** Page `#f4f6f9`, `panel` `#ffffff`, `raised` `#eef1f6`, text `#10151c`,
    quiet `#4b5766`; `button`, `thread` and `accent` a green `#12752b` with white text (a lime
    has no edge on a light page); `rule` `#5d6a7a`; focus ring `#1d4ed8`; a dark red error
    pair; decoration: `hairline` `#d2d9e2`, `edge` `#b9c3d0`, `shadow` `#9aa6b6`.
  - **The band.** `band.background`, `band.heroBand` and `band.strip` are as in D18 (dark,
    `#080b10` and `#161d27`), `band.text` `#eef2f6`. The accent on the band is the same hue,
    lighter, so that it stands on the dark: `band.button` and `band.thread` `#3ddc6b` with text
    `#04140a`. The plain buttons of the band take `--band-thread` under the pointer (before:
    the page accent, which is now too dark for the band).
  - **The join.** The band ends at the bottom of the first screen and the light page begins.
    A 3 px bar in `--band-thread` closes the band, drawn inside its box
    (`box-shadow: inset 0 -3px 0`), so the height of the band and the place of everything on
    it are as they were.
  - **Header and footer.** They were in the band colours. The header is now in the page
    colours (`--page-bg`, `--page-text`, focus ring `--page-focus`) and the footer is on
    `--page-raised`. The mark of the site and the page icon take the button colours of the
    page: a green tile with a white turn.
  - **Hue rule (13.5).** The green is also the accent of City Run (City Run task 20.1), and
    the lighter green of the band is within 10 degrees of it, so every non-neutral colour is
    still within 20 degrees of an application hue; `tests/palette-hue.test.ts` passes
    unchanged.
  - **Pairs.** Three text pairs that put page colours on the band colour (for the old header
    and footer) are removed; two line pairs are added (the band thread on the band, the page
    thread on `raised`).
  - **Tests that change, and why.** `tests/palette.test.ts`: the test that kept the page dark
    keeps the page light (luminance 0.85 or more) and the band dark (0.05 or less); the test
    of the one accent allows its two values and checks that they are one hue and that the
    band's has 4.5 to 1 on the band. `tests/shell.test.ts`: the mark is checked for the page
    button colours. The tests of 13.6 and 6.7 (band luminance at most 0.1; text on the band at
    its lowest opacity over the lightest ground) are not touched.

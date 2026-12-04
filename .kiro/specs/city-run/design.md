# Design Document

## Overview

City Run is a static page built with Vite and TypeScript (strict). One `Engine` from the kit holds the map, the position and the destination. The application adds a car, a run with a timer and a score, controls for keyboard and touch, a HUD, and a look. It uses the engine only through `kit/engine/src/index.ts`. The application itself does not change the engine or the views. Four kit changes, made in the kit, are the only allowed edits under `kit/engine/` besides two test-speed and test-stability edits: K1 (`Engine.getRerouteCount()`), K2 (the `playerMarker` option of the three mount functions), K3 (views wait on a zero-size canvas) and K4 (guidance sentence with a capital letter and the `distanceUnitLabel` option). K1 and K2 come first; K3 and K4 come in Task 16, a block of review fixes that is done after Task 11 and before Tasks 12 to 15 (the number 16 is out of order on purpose). The kit's spec template is also fixed first (Requirement 12).

The page has three canvases. The Tilted_Main_View fills the main area and shows the road ahead. The Minimap sits in a corner and is always visible. The Full_Map lives in an overlay that opens on the M key or the "Map" button and lets the player pick a destination by hand. Around them sit the HUD (guidance sentence, distance left, timer, speed, messages) and, on narrow screens, the Touch_Controls.

All logic that is not drawing or DOM is pure: it takes the time step in milliseconds as an argument and runs in Node. Only two files read the clock: `src/frame-loop.ts` and `src/main.ts`.

## Decisions

- **Engine import.** `vite.config.ts`, `vitest.config.ts` and `tsconfig.json` define the alias `@kit` for `../../kit/engine/src`. Source imports `@kit/index.js`. The kit demo imports by relative path; an alias keeps the application files readable and is one line to change if the kit is copied elsewhere.
- **Map style from the palette.** The kit's style keys live inside the map file, so the Palette_File cannot be applied at run time to the views. The Map_Builder writes the map style from the palette, and `scripts/make-map.ts` writes `maps/city.map.json`. A test fails when the file differs from the builder output. The HUD colours come from the same palette as CSS custom properties.
- **Map text bundled.** `import cityText from "../maps/city.map.json?raw"` puts the text in the bundle, so there is no request at run time.
- **Fixed-step driving.** The frame loop collects time in an accumulator, clamps one frame to 100 ms and advances the car in steps of 1/60 s. This keeps physics deterministic and stops the car passing through a thin blocked area after a stall.
- **Blocked areas stop the car.** The engine already leaves roads that cross blocked areas out of routes. The car itself is kept out of a blocked area by the application with its own point-in-polygon test. Off-road ground slows the car, so leaving the road is possible but costly, and rerouting can be shown.
- **Road surface from `snapToRoad`.** The distance to the nearest usable road comes from `snapToRoad(map, point)` and the road width from `map.roads`. On a map of about 150 roads this is cheap enough per step; the speed is measured in task 13.
- **Manual choice starts a new run.** Choosing a place on the Full_Map resets the timer and distance, so the score stays fair (par time is taken from the new first route).
- **Full map pauses the game.** Picking on a map while the car moves is hard, so the car and the timer stop while the overlay is open.
- **Full map mounted on open, destroyed on close.** A canvas with CSS size 0 cannot be mounted, so the overlay is not mounted while hidden. The Tilted_Main_View and the Minimap are mounted once.
- **Reroute detection by the engine count.** The engine had no reroute signal, and a route signature cannot reliably tell a replaced route from the same one. K1 adds `Engine.getRerouteCount()` to the kit. The Reroute_Detector is a thin wrapper: it keeps the last count seen and reports a reroute when the count goes up. A count that goes down (reset by `setDestination` or `clearDestination`) is taken as the new baseline, not as a reroute.
- **Player marker from the kit.** The views drew only a round marker. K2 adds the shared option `playerMarker` (`"arrow"` or `"vehicle"`) to the three mount functions, and City Run passes `"vehicle"`. The value is the generic word "vehicle" because the engine's boundary tests scan engine source for the word "car" as an application concept; the application's own word "Car" (the player's vehicle) stays in City Run code. The application draws no marker of its own.
- **Names in the repository.** Requirement 7.6 stays a statement. The reviewer scans for other products' names from outside, and the repository holds no list of such names, so there is no deny-list file or test.
- **Test_Probe.** With `?test` in the address, the page sets `window.__cityRun` with read access to the Run_State, the elapsed time, the reroute count (read from `Engine.getRerouteCount()`), the Car (position, heading, speed), and the controls `setAutopilot(on)` and `nudgeOffRoute()`. Without the query nothing is exposed. The demo page uses the same approach with `?bench`.
- **Score and par.** Par speed is 40 world units per second, below the top speed of 60, so a clean drive scores near 1000 and a slow one falls smoothly.
- **Distance unit in text.** World units are shown as "m". The town is invented, so there is no real scale. The engine's guidance sentence gets the same label through K4 (`distanceUnitLabel: "m"`), so the HUD and the sentence agree.

## Map

- File: `apps/city-run/maps/city.map.json`, written by `scripts/make-map.ts` from `src/map-builder.ts`, `src/city-layout.ts` and `src/palette.ts`. It is made by script, not in the maker (the maker does not exist yet); the write-up says so, and the map is redone in the maker when it works.
- Load: `loadMap` with the bundled text. A failed load gives a plain message in the HUD and starts no run. The engine keeps no half-loaded map.
- Content: about 13 nodes across and 9 down forming a grid with a ring road, 14 or more places, an invented set of names and categories (`shop`, `civic`, `park`, `food`, `depot`), a lake (`water`) that cuts one street, a ridge (`mountain`) at the north-east, two one-way streets, and props of kind `building`, `house`, `tree` with `blockHeight`. Streets carry no names. The start place has id `depot`.
- Size: about 1200 by 900 world units. Roads: main 10 wide, side 7 wide.

```
src/city-layout.ts   data only: nodes, roads, places, areas, props
src/map-builder.ts   buildMap(layout, palette): MapFile
scripts/make-map.ts  writes maps/city.map.json (run with vite-node)
```

## Player movement

- Pure code in `src/driving/`:
  - `car.ts`: `stepCar(car, controls, dtMs, surface): Car`. Constants: top speed 60, reverse 20, accelerate 40, brake 120, coast 20, turn 120 deg/s scaled by `min(1, |speed|/15)`, off-road cap 24.
  - `surface.ts`: `roadSurface(map, point): { onRoad: boolean }` using `snapToRoad` and the road width.
  - `blocked.ts`: `pointInPolygon`, `insideBlockedArea(map, point)`, `mapExtent(map)`.
  - `world-step.ts`: `driveStep(world, car, controls, dtMs): Car` combines surface and blocked tests. A step that would enter a blocked area or leave the extent keeps the old position and sets speed 0.
  - `stepper.ts`: `FixedStepper` with `advance(frameMs): number[]` that returns the list of step sizes; clamps a frame to 100 ms.
  - `odometer.ts`: adds the length of each move.
- Input in `src/input/`:
  - `controls.ts`: `Controls` type (`throttle`, `brake`, `left`, `right`), `mergeControls`, `NO_CONTROLS`.
  - `keyboard.ts`: `KeyboardState` with `keyDown(code)`, `keyUp(code)`, `blur()`, `read()`; `bindKeyboard(target, state, isActive)` adds listeners and prevents default only for driving keys while active.
  - `touch.ts`: `TouchState` with `press(buttonId, pointerId)`, `release(pointerId)`, `read()`; `bindTouchControls(root, state)` for the four buttons.
- Each frame the application calls `engine.feedPosition({ x, y, headingDegrees }, timestampMs)` with the timestamp from the frame loop.

## Destination choice

- Automatic: `pickDestination({ places, car, previousId, rng, minDistance }, canReach)` in `src/run/picker.ts`. It lists places other than the previous one and at least 200 units away, shuffles them with the seeded `rng` (`src/run/rng.ts`, mulberry32) and returns the first one for which `canReach(place)` is true. `canReach` is a function the caller supplies, which calls `engine.setDestination` and returns whether a `Route` came back. The picker has no engine import and is tested with fake `canReach` functions.
- Manual: `mountFullMap(..., { onSelect })` gives `{ kind: "place", placeId }` or `{ kind: "point", point }`. `Game.chooseDestination(selection)` calls `engine.setDestination` and starts a new run on success. A `NoWayResult` or `EngineError` gives its message in the HUD and the previous run continues.
- No way: if no place is reachable, the HUD shows the message of the last `NoWayResult` and the Run_State stays `ready`.
- Arrival: `getGuidance().arrived` ends the run. The result panel shows time, distance and score, takes the focus, and offers "Next run" (button or Enter).

## Guidance display

- The HUD panel shows `getGuidanceSentence()` as text and the distance left from `getGuidance().distanceLeftWorldUnits`. It sits in an element with `aria-live="polite"`. The same sentence goes to the views through `onGuidance` and `liveRegion` only where the view documents it; the HUD live region is the application's own, so a sentence is announced once.
- Messages (reroute, no way, notices, view errors) go to a second live region with `role="status"`.
- Formatting is in `src/format.ts`: `formatTime(ms)` gives `m:ss.t`, `formatDistance(units)` gives a whole number with "m", `formatSpeed(unitsPerSecond)`.

## Views

- `mountTiltedView(mainCanvas, engine, { tiltAngleDegrees: 40, heightFactors: { building: 1.2 }, playerMarker: "vehicle", onNotice })`, once.
- `mountMinimap(miniCanvas, engine, { zoom: 1.5, playerMarker: "vehicle", onNotice })`, once. Canvas 200 px square on desktop and 130 px at 375 px width, fixed in the top-right corner of the main area.
- `mountFullMap(overlayCanvas, engine, { onSelect, playerMarker: "vehicle", onNotice, liveRegion })` on open; `handle.destroy()` on close.
- Palette: `src/palette.ts` exports `palette` (map colours by kit style key, line styles, HUD colours). `map-builder.ts` copies the map keys into `style`. `src/theme.ts` sets the HUD keys as CSS custom properties on `document.documentElement`.
- `onNotice` goes to `Hud.showNotice`. A `ViewError` from a mount goes to `Hud.showError`; the page keeps running with the views that did mount.
- Resize: a `ResizeObserver`-free path is not needed, since the views observe their canvas; the application also calls `resize()` on `window` resize through the `Views` wrapper in `src/views.ts` (mount and destroy bookkeeping; the file is tested with fake mount functions).

## Architecture

```
index.html
src/main.ts           reads the clock and the DOM; builds the Game and the Page
src/frame-loop.ts     requestFrame + now injected; calls game.frame(dtMs, nowMs)
src/game.ts           Game: engine, car, run, controls; frame(); chooseDestination()
src/run/              run-state.ts, picker.ts, rng.ts, score.ts, reroute-detector.ts
src/driving/          car.ts, surface.ts, blocked.ts, world-step.ts, stepper.ts, odometer.ts
src/input/            controls.ts, keyboard.ts, touch.ts
src/autopilot.ts      Controls from the remaining route (tests and Test_Probe)
src/test-probe.ts     window.__cityRun, only with ?test
src/ui/               hud.ts, result-panel.ts, map-overlay.ts, help.ts
src/views.ts          mount bookkeeping for the three views
src/format.ts  src/theme.ts  src/palette.ts  src/city-layout.ts  src/map-builder.ts
maps/city.map.json
scripts/make-map.ts
tests/                Vitest
e2e/                  Playwright specs
docs/hook-log.md
```

Data flows one way each frame: `frame-loop` gives `dtMs` and `nowMs` to `Game.frame`. `Game` reads `Controls` (merged keyboard, touch or autopilot), steps the car with `FixedStepper`, calls `engine.feedPosition`, reads guidance and route, updates the `RunState` and the `RerouteDetector`, and returns a `FrameSummary` that the Page writes to the HUD. The views read the engine on their own.

## Components and Interfaces

```ts
// src/driving/car.ts
export interface Car { x: number; y: number; headingDegrees: number; speed: number }
export interface Surface { onRoad: boolean }
export function stepCar(car: Car, controls: Controls, dtMs: number, surface: Surface): Car

// src/run/run-state.ts
export type RunPhase = "ready" | "driving" | "paused" | "arrived"
export interface RunResult { elapsedMs: number; distanceUnits: number; score: number }
export class RunState {
  start(parMs: number): void
  tick(dtMs: number, distanceDelta: number): void   // only counts while phase is "driving"
  pause(): void; resume(): void
  arrive(): RunResult
  get phase(): RunPhase
}

// src/run/score.ts
export function parMs(routeLengthUnits: number): number
export function score(elapsedMs: number, parMs: number): number

// src/run/reroute-detector.ts
export class RerouteDetector {
  constructor(engine: { getRerouteCount(): number })
  observe(): boolean   // true when getRerouteCount() is higher than the last value seen
  reset(): void        // takes the current count as the baseline (new destination)
}

// src/game.ts
export class Game {
  constructor(deps: { engine: Engine; mapText: string; seed: number })
  start(): StartResult
  frame(dtMs: number, nowMs: number, controls: Controls): FrameSummary
  chooseDestination(selection: FullMapSelection): ChooseResult
  setOverlayOpen(open: boolean): void
}
```

`FrameSummary` holds the phase, car, elapsed, distance, guidance sentence, distance left, speed, `rerouted` and the message to show, if any.

## Data Models

- `Controls`: four booleans.
- `Car`, `RunResult` as above.
- `CityLayout`: `{ nodes, roads, places, blockedAreas, props }` using the kit's data types (`NodeData`, `RoadData`, `PlaceData`, `BlockedAreaData`, `PropData`).
- `Palette`: `{ colors: Record<string,string>, lineStyles: Record<string,{width:number,dash?:number[]}>, hud: Record<string,string> }`.

## Correctness Properties

### Property 1: Map round trip

For every layout the builder is given, `loadMap(JSON.stringify(buildMap(layout)))` succeeds and `getMap()` equals the built map plus the derived fields

**Validates: Requirements 1.9**

### Property 2: Every place reachable

For every place of the city map, `setDestination` from `depot` returns a `Route`

**Validates: Requirements 1.6**

### Property 3: Car values stay finite

For generated controls sequences and steps from 0 to 100 ms, position, heading and speed are finite

**Validates: Requirements 2.9**

### Property 4: Speed bounds

Speed stays between -20 and 60, and off-road between -20 and 24

**Validates: Requirements 2.1, 2.3, 2.7**

### Property 5: No turn at rest

Speed 0 gives an unchanged heading

**Validates: Requirements 2.6**

### Property 6: Never inside a blocked area

From a start outside every blocked area, any controls sequence leaves the car outside

**Validates: Requirements 2.8, 2.10**

### Property 7: Stepper conserves time

The sum of the step sizes equals the clamped frame time plus the carry, and no step exceeds 1/60 s

**Validates: Requirements 2.12**

### Property 8: Odometer

Distance equals the sum of the step displacements

**Validates: Requirements 2.13**

### Property 9: Picker

Result is never the previous place, is at least the minimum distance away, is reachable per `canReach`, and is the same for the same seed

**Validates: Requirements 4.2, 4.3**

### Property 10: Timer

Elapsed time equals the sum of the steps taken while `driving`; `paused` and `arrived` add nothing

**Validates: Requirements 4.4, 4.6, 6.4**

### Property 11: Score monotone and bounded

A shorter time never scores lower; the score is a whole number from 0 to 1000; elapsed 0 does not divide by zero

**Validates: Requirements 4.8, 4.9**

### Property 12: Controls merge

A field is on in the merge exactly when it is on in a source

**Validates: Requirements 3.6**

### Property 13: No reroute on the route

The autopilot driving the remaining route never produces a reroute

**Validates: Requirements 5.4**

### Property 14: Reroute detected

After the car is put on a street off the route and the engine's delay has passed, the detector (watching `getRerouteCount()`) reports exactly one reroute and the new route starts near the car

**Validates: Requirements 5.3**

### Property 15: Autopilot arrives

From `depot`, the autopilot arrives at every place within 300 s of game time

**Validates: Requirements 5.7**

### Property 16: Clock isolation

No source file other than `frame-loop.ts` and `main.ts` mentions `Date.now`, `new Date`, `performance.now` or `setTimeout`

**Validates: Requirements 10.6**

### Property 17: Reroute count (kit change K1)

For any generated map, destination and sequence of positions, `getRerouteCount()` goes up by exactly one for each replaced route, stays unchanged while the position stays on the route, and is 0 after `setDestination` or `clearDestination`

**Validates: Requirements 11.1**

### Property 18: Player marker option (kit change K2)

For any value given as `playerMarker`, the mount function accepts it exactly when it is `"arrow"` or `"vehicle"`, and returns a `ViewError` naming the option otherwise; for any heading the vehicle marker's front point lies in the heading direction from the marker centre

**Validates: Requirements 11.3, 11.4, 11.5**

### Property 19: Zero-size wait and range error (kit change K3)

For any mount function and any canvas CSS size, a size of 0 gives a handle and no error and draws nothing until the size becomes usable; a size outside 1 to 16384 that is not 0 gives a `ViewError` that names the viewport width or height

**Validates: Requirements 15.1, 15.2, 15.3**

### Property 20: Guidance sentence form (kit change K4)

For any guidance state, the sentence starts with a capital letter; with `distanceUnitLabel` set, each distance in it is followed by one space and the label; without the option the sentence has no label

**Validates: Requirements 17.1, 17.2, 17.3**

### Property 21: Voice lines are short and carry the fact

For any destination name, every Voice_Layer function that takes a name returns a non-empty text of at most 100 characters that contains the name

**Validates: Requirements 19.3, 19.4**


## Review fixes (Task 16)

Task 16 is done after Task 11 and before Tasks 12 to 15, because the browser checks should run against the fixed page. Each item has its own commit.

- **Slow tests (Requirement 13).** Measure each test alone first. Reduce the size of the generated maps or paths, or the steps per case; keep `numRuns` at 100 or more, every assertion and the time limit. The engine test edit is a test-speed change and not a weakening.
- **Unstable guidance test (Requirement 14).** The failure took 85 ms, so it is not a timeout. Before any change, run the file over many fast-check seeds in one temporary test file (a loop over seeds with `fc.assert(..., { seed })`, not committed, deleted before the commit) and keep the failure message and seed. The likely cause is that the three coverage assertions after `fc.assert` depend on what the generator happened to produce. If so, the fixed examples cover left, right, straight and turn-back, and the property and its `numRuns` stay.
- **K3: zero-size canvas.** Today a mount on a canvas with CSS size 0 gives "viewport width must be a number from 1 to 16384" and the view stays blank after the canvas gets a size. New rule: size 0 means "not ready". The mount returns a handle and no error; the view starts drawing when the size is usable, found by the resize observer or by reading the size on the next frame (decided after reading `kit/engine/src/views/mount.ts`; the fake services of the existing tests give both paths). A non-zero size outside 1 to 16384 still gives the `ViewError`. The existing test that expects a `ViewError` for CSS size 0 changes deliberately; this is a behaviour change decided by the reviewer. City Run still mounts the Full_Map on open (kept as is).
- **Result_Panel re-arm (Requirement 16).** The panel disarms itself when "Next run" is pressed, and a failed next run leaves it disarmed. The game reports the failure to the panel, which arms itself again, keeps the failure message and keeps the focus on the button.
- **K4: guidance sentence.** `toSentence` in `kit/engine/src/guidance-text.ts` builds "turn right in 92" and "go straight on for 40" in lowercase. New: a fourth parameter `distanceUnitLabel?: string` and a capital first letter on every sentence that starts with a lowercase word ("Turn right in 92 m", "Go straight on for 40 m", "Turn back in 12 m"). The `EngineOptions` field `distanceUnitLabel` (default none) is validated (1 to 8 characters, else `EngineError` naming the option) and passed by `Engine.getGuidanceSentence`. It sits in the engine options because the sentence is made by the engine and not by a view. Existing tests that assert a lowercase start change deliberately and are named in the report. Docs: `api.md`, steering `engine-api.md`, steering facts test.
- **Layout (Requirement 18).** Desktop: the main view takes the window height (the page grid gives it the free height, no fixed height that leaves dead space). Phone at 375 px: the Driving_Buttons are positioned over the bottom of the main view, "Left" and "Right" in a group on the left, "Gas" and "Brake" in a group on the right, each at least 56 px (`TOUCH_CONTROLS_CSS` changes from 44 to 56 and the test that asserts 44 changes with it). The DOM order stays Left, Right, Gas, Brake so Tab order and accessible names are kept. The help text has two wordings in the Voice_Layer; CSS media `(pointer: coarse)` shows the touch one and `(pointer: fine)` the keyboard one, and both stay in the DOM as separate elements, one hidden.
- **Voice (Requirement 19).** One file `src/voice.ts` of pure functions (no clock, no DOM): `runStart(name)`, `rerouteNotice()`, `noWay(message)`, `arrived(name)`, `resultTitle(name)`, `nextRunFailed(message)`, `mapLoadError(message)`, `viewError(message)`, `viewNotice(message)`, `helpKeyboard()`, `helpTouch()`. Tone: dry and friendly, a dispatcher, for example "No way through. The lake disagrees." Each line says what happened and what to do and stays at most about 100 characters. The engine's guidance sentence stays plain. A test reads the other `src` files and fails when one of them contains a voice sentence. The HUD, result panel, load error path, views wrapper and help module import from `voice.ts`.
- **Kit README (Requirement 20).** `kit/README.md` says the Kit_Hooks fire when `kit/` is the workspace folder, and gives the by-hand commands from `apps/city-run/docs/hook-log.md`: the `cmd /c "npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts < input.json"` form for the map check, and `node scripts/hooks/after-task.ts` from `kit/`, with an example for a map in `apps/city-run/`. A test in `kit/scripts` checks that the README mentions both hook names and "workspace folder".


## Error Handling

- Map load error: plain message in the HUD, no run, the page still shows its help text.
- `ViewError` from a mount: its message in the HUD; other views keep working.
- `EngineError` from `setDestination` or `feedPosition`: message in the HUD. `feedPosition` errors are shown once per distinct message.
- `NoWayResult`: its message in the HUD, no route drawn (the engine returns none).
- Controls: key and pointer handlers ignore unknown keys and pointers. A pointer cancel or a window blur clears the controls.
- The Test_Probe throws no error to the page; it returns a plain object or `undefined`.

## Testing Strategy

- Default_Suite (`npm test` in `apps/city-run/`, Vitest with fast-check): the properties above plus examples for formatting, keyboard and touch state, the help text, the HUD messages, the mount bookkeeping with fake mount functions and `index.html` landmarks. Target runtime: under 20 seconds, limit 60.
- Kit tests before each commit: `npm --prefix kit/engine run test` and `npm run test:kit` in `kit/`.
- Kit change tests live in the kit: engine tests for K1 and for K2 (option validation and drawing, with a recording canvas), the kit template test and the steering facts test.
- E2E_Suite (`npm run test:e2e`, Playwright, Chromium, against `vite preview` of the build on port 4174), after the page is playable: autopilot full run at 1280 by 800; autopilot full run at 375 by 667 with touch; a separate real-keys check (`keyboard.down` on ArrowUp and ArrowLeft, car moves and heading changes, read from the Test_Probe car state); a separate real-pointer check at 375 (a real press on the "Gas" button, car moves); keyboard-only map use; no sideways scroll at 375; no network request after load; frame times.
- Measured: median and 95th percentile frame time of the page over 10 seconds of autopilot driving on both window sizes; route time on the city map over 200 `setDestination` calls. Reported, not gated.
- Task 16 tests: the two slow tests are timed alone (under 1 s each); K3 and K4 tests live in the kit with fake services and fast-check; the Result_Panel, voice, layout CSS and help wording tests run in the Default_Suite; the kit README test is in `kit/scripts`. The browser checks of Task 12 also verify the new layout: buttons over the main view, "Left" and "Right" on the left, "Gas" and "Brake" on the right, each at least 56 px, and on desktop the main view height filling the window.
- No test is skipped, no time limit is raised and no threshold is loosened.

## Kit Hooks

The Kit_Hooks live in `kit/.kiro/hooks/` and are written for a `kit/` working folder. This application sits in `apps/city-run/`, so whether they fire, and from which folder they run, is not known. Task 6 saves `maps/city.map.json` and finishes one task, then records in `apps/city-run/docs/hook-log.md` whether each hook ran, the output seen and any failure. If a hook does not fire or fails because of the folder, the log says so and the same command is run by hand; the hook is not edited inside this block. The finding goes into `kit/README.md` in Task 16 (Requirement 20) and is reported again at the checkpoint.

## Kit changes

Kit changes touch `kit/engine/` and are the only allowed edits there (besides the two test edits of Requirements 13 and 14). K1 and K2 are made before any City Run application task; K3 and K4 are made in Task 16. Each has its own tasks, tests, docs and commit, and keeps every existing engine test unchanged.

- **K1: reroute count.** `Engine.getRerouteCount(): number`. Goes up by one each time the engine replaces the route after the player left it. Unchanged while the player is on the route. Reset to 0 by `setDestination` and by `clearDestination`. Engine tests for each rule, an entry in `kit/engine/docs/api.md`, an entry in `kit/.kiro/steering/engine-api.md`, and the steering facts test.
- **K2: player marker.** One shared option `playerMarker` in `BaseMountOptions` in `kit/engine/src/views/mount.ts`, so `mountTiltedView`, `mountMinimap` and `mountFullMap` all take it. Values `"arrow"` (default, drawing unchanged) and `"vehicle"` (a small rounded body with a clear front, turned to the heading; in the tilted view it also has side faces). Any other value gives a `ViewError` that names the option and the allowed values. The value is "vehicle" and not "car" because two existing engine tests scan engine source for the word "car" as an application concept; the engine's boundary tests forbid that word in engine source, so the kit value is the generic "vehicle", and Requirement 11.7 (existing engine tests unchanged) holds. Done in four small steps: option plumbing and validation; vehicle shape in the flat views; vehicle shape with side faces in the tilted view; docs (`views-api.md`, steering) and the steering facts test.
- **K3: zero-size canvas.** See "Review fixes (Task 16)" and Requirement 15. Made in Task 16.
- **K4: guidance sentence capital and `distanceUnitLabel`.** See "Review fixes (Task 16)" and Requirement 17. Made in Task 16.
- **Not decided: point in polygon.** The application has its own. If the second application needs the same, move it to the engine at that time.

## Template feedback

Notes on `kit/.kiro/templates/new-application/`. The gaps found while writing this spec are fixed in the kit template in Task 1, before the City Run tasks (Requirement 12). The City Run spec is written in the same shape. The checkpoint report adds what happened during the build.

Fixed in the kit template (Task 1): a Glossary section; a "Goal and result" section (goal, timer, score, result); a requirement line and a test line for time (logic reads no system clock, time is passed in); the placeholder `<ENGINE_DIR>` in every command; a note in the Map part that the map style lives inside the map file and the palette file feeds a map builder; parts for build and hosting, error handling, and small screen (375 px) and keyboard use; a hook check step; and small tasks with one commit each, code and tests together. One assertion in `kit/scripts/template.test.ts` stated the old wording `npm --prefix engine run test`; it is changed to the placeholder form and nothing else in that test is weakened.

Helped:
- The six sections (Map, Player movement, Destination choice, Guidance display, Views, Checks) covered nearly everything. They forced a decision on each before design started.
- The task skeleton's "run `npm --prefix engine run test` and `npm run test:kit`, then commit" line is a good default and fed the working rules here.
- "Do not change the engine; report a gap" gave a clear rule, which became Requirement 11.

What happened during the build (written at the checkpoint, from the commit log and the reviewer's findings):
- The build made 61 commits with the subject `City Run: ...`, plus the kit changes and spec amendments around them. The rule "a task ends with its own commit, code and tests together" held: every commit built and passed the suite, and the log reads as a list of small steps.
- The Glossary and the "Goal and result" section were used all the way through: the words (Run, Par, Palette_File, Test_Probe) stayed the same in the requirements, the code and the tests, and the score and timer rules were decided once, before any code.
- The time line (logic reads no system clock, time is passed in) gave the clock-isolation test and the fixed-step loop.
- The six parts, the small tasks and the placeholder `<ENGINE_DIR>` needed no change while building.

What still fell short, and whether it is fixed in the kit template (`kit/.kiro/templates/new-application/`, checked at this checkpoint; the template is not changed in this task):
- Not fixed. The template test counts exactly six top-level tasks, so the newer parts (Goal and result, build and hosting, error handling, hook check) sit as sub-tasks inside the six and not as tasks of their own.
- Not fixed. The template has no step for a kit change found during a build. K3 (a view mounted on a zero-size canvas gave an error and stayed blank) and K4 (guidance sentence without a capital and without a unit) were found by the reviewer after playing the page, not by a task. City Run handled them by hand: a spec amendment and Task 16, numbered out of order. The template has no place for such tasks and no rule for who decides them.
- Not fixed. Nothing in the template says to look at the page in a real browser early. Task 6.3 lists browser checks last, after the page is written. The first real browser look found four defects that the Default_Suite and fake services had not shown. Task 16 records the fixes: the zero-size canvas (K3), the lowercase guidance sentence without a unit (K4), the layout of the main view and the touch buttons (Requirement 18), and the Next run button that stayed disarmed after a failure (Requirement 16). The template should order a playable page first, then browser checks, and say what to look at.
- Not fixed. Nothing in the template covers time in the views: how a view that mounts on a hidden or zero-size element waits, and that an overlay must be mounted when it opens. City Run decided this in the design ("Full map mounted on open, destroyed on close") only after K3 showed the problem.
- Not fixed. The template does not warn that an application's own property tests can be slow. Two generated-map properties ran too long and Task 16 shortened them (smaller maps, fewer steps per case, `numRuns` unchanged). A line about measuring each test alone and keeping the case size small would have saved that task.
- Not fixed in the template, fixed in the kit README. The hook check step (6.4) asks whether each kit hook fired, but does not say that the kit hooks fire only when `kit/` is the workspace folder. This app was built with the repository root as the workspace folder, so neither kit hook fired during the build; both pass when run by hand. `kit/README.md` now says this in its Hooks section and gives the by-hand commands. `apps/city-run/docs/hook-log.md` has the log and the checkpoint re-check.
- Not fixed. The template does not say that a browser check should read state through a test-only probe (`?test`) and what it may expose. City Run designed the Test_Probe itself.

## Look round (task group 17, 2026-12-04)

A look at the live page at 1280 by 800 and at 375 by 812 found: on a phone the next turn is under
the view and under the thumbs; the HUD is five lines of one weight, two of them with no label
("0:05.3", "0 m/s"); when the start line comes and goes, everything below the HUD jumps; the
result is a small box of centred text whose "Score: 796" has no scale, and on a phone it sits on
the driving buttons; the map dialog does not say what it is for and has seven buttons of one
weight; the title is small, nothing leads back to the landing page, the map chooser is labelled
"Area", and a phone shows "Map (M)". No requirement changes. Rules that stay: view, minimap, HUD
and driving buttons on the first phone screen (held by the browser checks of the small window;
no requirement states it), no sideways scroll at 375 (10.4), the view fills the window height at 1280
(18.1), the touch and keyboard help wordings (18.4, 18.5), every sentence from the Voice_Layer
(19.2), the score formula (4.8).

- **HUD.** Under 1024 pixels the page is a grid and `#hud` is placed above the view (the DOM does
  not change, and no CSS `order` is used). The guidance sentence is the headline, with a bar in
  the route colour on the left of the HUD. Destination, distance left, time and speed are a two
  by two grid with labels; "Time:" and "Speed:" are two new Voice_Layer labels. Figures use
  tabular digits. The message row keeps the height of two lines, so nothing below it moves.
  Once the Run_State is `arrived` the HUD shows no distance left and no speed.
- **Result card.** The place name is the headline, with "Arrived at" above it and the dry line
  under it (the same words of the Voice_Layer, in parts). The score is the large figure, with
  "of 1000" and a bar filled to score / 1000. Time and distance are two labelled figures. Two
  buttons: "Next run" (solid, focused, Enter) and "Pick a place on the map" (outlined, opens the
  map dialog). The view behind the card is dimmed and the driving buttons are not shown while
  the card is.
- **Map dialog.** A title row above the map: "Pick a destination: click a place or any street"
  on the left and Close on the right. "Show whole city" is the solid button; the five turn and
  tilt buttons are outlined.
- **Chrome.** The title is 18 pixels and shares its row with one link, "Cartomancer", to `../`.
  The chooser label is "Map". The "(M)" of the map button is shown only to a fine pointer. On a
  coarse pointer the help is one quiet line with no panel.
- **Three button levels**, as on the other two pages: solid (the `button` fill) for the one thing
  to do next in a region, outlined (panel fill, `button` border and text) for the other actions,
  no CSS motion.
- **New palette values** in `palette.hud`: `thread` (the value of the route line), `hairline`
  (decoration only) and `dim` (the veil over the view behind the result card), with the new
  contrast pairs in `hudPairs`.

Limits, named: the run still starts its clock before the first driving input (the proposal to
start on the first input is left out: it changes Requirement 4 and every run check). Touch was
tried in an emulated phone only.

## Redesign round (task group 18, 2026-12-04)

The owner asked for a redesign of how the pages look: the page round the maps, not the maps. The
look is written down once for the four pages in `docs/look.md`. This section says how City Run
takes it. No requirement changes, and nothing in `palette.colors`, `palette.lineStyles` or
`palette.ground` changes: the town, the route line and the markers are drawn as before. It
replaces the look notes of the look round (task group 17) where the two differ: where the HUD
stands on a wide window, the colours of the page, and which buttons are solid. What task group 17
built stays: the HUD above the view under 1024 pixels, the labelled figures, the message row that
keeps its height, the result card and its parts, the title row of the map dialog, the link back.

Rules that hold it: the view fills the window height at 1280 (18.1; it now also fills its
width), the minimap stays inside the view and is shown in every Run_State (6.2), the driving
buttons over the bottom of the view on a phone, at least 56 pixels (18.2, 18.3), both help
wordings (18.4, 18.5, 9.4), landmark regions for the view, the HUD and the controls (9.5), a
focus outline on every control (9.2), every HUD colour from the palette file with its pair at
4.5 to 1 (7.1, 7.3, 7.5), no asset from the network and no font file (7.4), every sentence from
the Voice_Layer (19.2; this round adds no sentence).

- **Wide window (1024 pixels and more).** The view takes the whole window under a title row of
  52 pixels, edge to edge. The HUD is a plate that lies on the view, top left; the help is a plate
  bottom left; the minimap keeps the top right corner. The Map button and the map chooser stand
  in the title row, at its right end. The page is still one grid; the DOM order and the Tab order
  do not change and no CSS `order` is used. A plate on the view has its own fill and a 3 pixel
  line in the page colour round it, no shadow.
- **Title row.** The link back to the landing page stands first, with the mark of the site (a
  small turned card, drawn by the style sheet), in the serif of the names; the name of the page
  follows as a label. The row is drawn from its end (`flex-direction: row-reverse`), so the
  heading still comes before the link in the page.
- **Type.** The next turn, the place on the result card, the score and the title of the map
  dialog are set in a serif of the system ("Iowan Old Style", "Palatino Linotype", Palatino,
  "Book Antiqua", Georgia, serif). On the wide plate the next turn is 1.75 rem. Labels are small
  spaced capitals: the name of the page, the heading of the help, "Arrived at", the label of the
  chooser. The key of the map button is drawn as a key cap.
- **Buttons.** A plain button is outlined: paper fill, an ink line, ink text. Three are solid, in
  amber with dark text, one per region: "Map" (title row or controls), "Next run" (result card),
  "Show whole city" (map dialog). A button under the pointer gets a bar along its foot. The
  driving buttons are ink plates with a paper line, so they stand on any ground of the map.
- **Result card.** A line in the page colour round the card, the kicker as a label, the place in
  the serif, the score larger, and the bar of the score marked at every tenth and filled in the
  route colour.
- **Map dialog.** From 900 pixels the line of the map and the row of tools share one row under
  the map; under 600 pixels the tools are a grid of three. The line of the map has the bar of
  what is live.
- **Palette (`palette.hud` only).** Deeper ink for the page (`page`), paper for the plates
  (`panel`), ink for outlined buttons and the driving buttons (`button`), and new keys: `accent`
  and `accentText` (the amber and the text on it), `pageMuted` (quiet text on the page colour),
  `threadLight` (the bar of what is live where it lies on the page colour). Each has its pair in
  `hudPairs`. `thread` stays the value of the route line.
- **Motion.** None of its own, as before.

Limits, named: the plates of the wide window lie on the view, so the top left and bottom left of
the town are covered; the car is drawn near the middle and the minimap shows what is ahead. The
look was tried in Chromium at 1440 by 900, 1280 by 800 and 375 by 812 (touch emulated), not on a
phone in the hand.

## Not done

- No car picture file: the player is the kit's drawn `"vehicle"` marker in the palette colour.
- No sound, no saved best scores, no traffic, no police, no damage.
- No second map and no map choice.
- No touch gestures on the Tilted_Main_View.
- The map is written by a script, not made in the maker.

## Night dispatch (task group 19, 2026-12-04)

The owner saw the look of the "Redesign round" section above running and did not accept it, was
shown three new directions and chose the one named "Night dispatch". `docs/look.md` is
rewritten for it. This section says how City Run takes it. It replaces the colours, the type
and the edges of the "Redesign round" section; the layout of that section stays (from 1024 px
the view fills the window under a 52 px title row, the HUD and the help lie on it, the controls
stand in the title row; under 1024 px the HUD stands above the view). No requirement changes.
`index.html`, the words and every module of the game are as they were. No colour of the map,
the view or the minimap drawing changes.

- **Fonts (7.4, owner decision 1 of `requirements.md`).** The owner was asked whether City Run
  may load the two font files of the landing page and said no: "No, system fonts". So the style
  sheet names the system stack and the key cap stack and nothing else, has no `@font-face` rule
  and no `url(`. To read as one family with the landing page, names (the place on the result
  card, the score, the name of the site, the title of the map dialog) are set at weight 800 with
  a little negative letter spacing, and labels are small spaced capitals as before. The next
  turn keeps `font-weight: bold` and 1.25 rem (1.75 rem from 1024 px).
- **Palette, the `hud` object only (7.1, 7.3, 7.5).** Page `#080b10` with text `pageText`
  `#eef2f6`; three surfaces: `panel` `#0f141b` (the HUD, the help, the result card), `raised`
  `#161d27` (a plain button, the map chooser), `button` `#1f2935` (a button held down and the
  driving buttons, with `buttonText`); text on a surface `#eef2f6`, quiet `#9aa7b5`; `line`
  `#6b7d92` for the edge of a plain button (3 to 1 on the page and on both surfaces); lime
  `accent` `#c8f73a` with `accentText` `#0b1202`; `thread`, the bar of what is live, is the
  same lime (the route blue of the map has less than 3 to 1 on a dark panel; the route line on
  the map keeps its blue); decoration: `hairline`, `edge`, `dim` (the veil behind the result
  card), `shadow` and `glow`. `threadLight` is gone. Every text pair is in `hudPairs`.
- **Depth.** What lies on the map has an edge in `--hud-edge` and a shadow in `--hud-shadow`:
  the HUD and the help from 1024 px, the result card, the minimap (with a ring in the page
  colour), the driving buttons. The three solid buttons (Map, Next run, Show whole city) have a
  glow in `--hud-glow`. No blur and no see-through surface of this page's own; the kit's rule
  for the driving buttons keeps its 0.85 opacity, as the kit's text is used verbatim.
- **Buttons.** A plain button is the second surface with a one-pixel line and the text colour
  of a surface (before: the panel colour with text and line in one ink).
- **Mark and icon.** A lime tile with a turn on it, drawn by two gradients in
  `.home-link::before`; the page icon shows the same.
- **Tests that change, and why.** `tests/look.test.ts`: the test that tied `hud.thread` to the
  route line colour now ties it to the lime and keeps the 3 to 1 check, on the panel and on the
  page, and pins the route line colour of the map; the amber test becomes the lime test and
  checks the new `line` on three grounds. `tests/theme.test.ts`: the pair "panel on page" (the
  panel colour used as text) becomes "pageText on page", and "text on raised" is added.
  `tests/page.test.ts`: the plain buttons of the map dialog are checked for the new surface,
  text and line tokens. `tests/layout-css.test.ts`: the tests of the first look for the serif,
  the turned-card mark, the paper rim and the page-colour line are replaced by tests of the
  system stack, the tile mark, the edge and the shadow. No check of layout, size, order, words,
  targets or contrast limits changes.

## Day dispatch (task group 20, 2026-12-04)

The owner saw Night dispatch running and asked for the black background to go, was shown two
replacements as pictures of the running pages and chose the light one: "A, light cool white".
This section replaces the colours of the "Night dispatch" section; its type, its edges and
shadows, its buttons and its mark stay, and so does the layout of the "Redesign round"
section. No requirement changes. Only the `hud` object of `src/palette.ts` changes value; no
colour of the map, the view or the minimap drawing changes; no rule of the style sheet
changes, only its comments.

- **Palette, the `hud` object only (7.1, 7.3, 7.5).** Page `#f4f6f9`; `panel` `#ffffff`,
  `raised` `#eef1f6`, `button` `#ffffff` (a button held down and the driving buttons); text
  `text`, `pageText` and `buttonText` `#0d1912`, a green-black ink; quiet `#47564d`; `line`
  `#5d6a7a`; `accent` and `thread` a green `#12752b` with `accentText` `#ffffff` (a lime has
  no edge on a light page); `focusRing` `#1d4ed8`; a dark red error pair on a light red
  ground; decoration: `hairline` `#d2d9e2`, `edge` `#b9c3d0`, `dim` `#10151c59`, `shadow`
  `#10151c38`, `glow` `#12752b47`. The names of the tokens and `hudPairs` are as they were.
- **Unlike Room Finder (Room Finder criterion 9.5).** Both pages are now light. They share
  no value for page background, text or route line, and the comparison test of Room Finder
  passes without a change. What tells them apart: City Run is a tilted city that fills the
  window, with a HUD and a round minimap lying on it, a green accent and a green-black ink;
  Room Finder is a flat plan beside lists on plates, with an indigo accent and a blue-black
  ink.
- **Mark and icon.** The tile is green with a white turn.
- **Tests that change, and why.** `tests/look.test.ts`: the test that pinned the lime pins
  the green and its white text; its contrast limits stay. Names and comments of tests that
  said "lime" or "Night dispatch" follow. No browser check changes.

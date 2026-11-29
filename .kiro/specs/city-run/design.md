# Design Document

## Overview

City Run is a static page built with Vite and TypeScript (strict). One `Engine` from the kit holds the map, the position and the destination. The application adds a car, a run with a timer and a score, controls for keyboard and touch, a HUD, and a look. It uses the engine only through `kit/engine/src/index.ts`. The application itself does not change the engine or the views. Two kit changes, made first and in the kit, are the only allowed edits under `kit/engine/`: K1 (`Engine.getRerouteCount()`) and K2 (the `playerMarker` option of the three mount functions). The kit's spec template is also fixed first (Requirement 12).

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
- **Distance unit in text.** World units are shown as "m". The town is invented, so there is no real scale.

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
- No test is skipped, no time limit is raised and no threshold is loosened.

## Kit Hooks

The Kit_Hooks live in `kit/.kiro/hooks/` and are written for a `kit/` working folder. This application sits in `apps/city-run/`, so whether they fire, and from which folder they run, is not known. Task 6 saves `maps/city.map.json` and finishes one task, then records in `apps/city-run/docs/hook-log.md` whether each hook ran, the output seen and any failure. If a hook does not fire or fails because of the folder, the log says so and the same command is run by hand; the hook is not edited inside this block.

## Kit changes

Kit changes touch `kit/engine/` and are the only allowed edits there. Both are decided and are made before any City Run application task. Each has its own tasks, tests, docs and commit, and keeps every existing engine test unchanged.

- **K1: reroute count.** `Engine.getRerouteCount(): number`. Goes up by one each time the engine replaces the route after the player left it. Unchanged while the player is on the route. Reset to 0 by `setDestination` and by `clearDestination`. Engine tests for each rule, an entry in `kit/engine/docs/api.md`, an entry in `kit/.kiro/steering/engine-api.md`, and the steering facts test.
- **K2: player marker.** One shared option `playerMarker` in `BaseMountOptions` in `kit/engine/src/views/mount.ts`, so `mountTiltedView`, `mountMinimap` and `mountFullMap` all take it. Values `"arrow"` (default, drawing unchanged) and `"vehicle"` (a small rounded body with a clear front, turned to the heading; in the tilted view it also has side faces). Any other value gives a `ViewError` that names the option and the allowed values. The value is "vehicle" and not "car" because two existing engine tests scan engine source for the word "car" as an application concept; the engine's boundary tests forbid that word in engine source, so the kit value is the generic "vehicle", and Requirement 11.7 (existing engine tests unchanged) holds. Done in four small steps: option plumbing and validation; vehicle shape in the flat views; vehicle shape with side faces in the tilted view; docs (`views-api.md`, steering) and the steering facts test.
- **K3 (not decided): point in polygon.** The application has its own. If the second application needs the same, move it to the engine at that time.

## Template feedback

Notes on `kit/.kiro/templates/new-application/`. The gaps found while writing this spec are fixed in the kit template in Task 1, before the City Run tasks (Requirement 12). The City Run spec is written in the same shape. The checkpoint report adds what happened during the build.

Fixed in the kit template (Task 1): a Glossary section; a "Goal and result" section (goal, timer, score, result); a requirement line and a test line for time (logic reads no system clock, time is passed in); the placeholder `<ENGINE_DIR>` in every command; a note in the Map part that the map style lives inside the map file and the palette file feeds a map builder; parts for build and hosting, error handling, and small screen (375 px) and keyboard use; a hook check step; and small tasks with one commit each, code and tests together. One assertion in `kit/scripts/template.test.ts` stated the old wording `npm --prefix engine run test`; it is changed to the placeholder form and nothing else in that test is weakened.

Helped:
- The six sections (Map, Player movement, Destination choice, Guidance display, Views, Checks) covered nearly everything. They forced a decision on each before design started.
- The task skeleton's "run `npm --prefix engine run test` and `npm run test:kit`, then commit" line is a good default and fed the working rules here.
- "Do not change the engine; report a gap" gave a clear rule, which became Requirement 11.

What still fell short after the fix:
- The kit template test counts exactly six top-level tasks, so the new parts (Goal and result, build and hosting, error handling, hook check) sit as sub-tasks inside the six existing tasks and not as tasks of their own.
- The template has no section for a spec amendment (a kit change found during a build). City Run handles it by hand under Requirement 11.

## Not done

- No car picture file: the player is the kit's drawn `"vehicle"` marker in the palette colour.
- No sound, no saved best scores, no traffic, no police, no damage.
- No second map and no map choice.
- No touch gestures on the Tilted_Main_View.
- The map is written by a script, not made in the maker.

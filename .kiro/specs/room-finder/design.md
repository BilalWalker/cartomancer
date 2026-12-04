# Design Document

## Overview

Room Finder is a static page built with Vite and TypeScript (strict) in `apps/room-finder/`. One
`Engine` from the kit holds the map, the Visitor_Position and the Destination. The application adds
two Choosers, a Step_Builder that turns `Route.parts` into plain-word Steps, a Route_Link, a Voice_Layer
in a calm front-desk tone, and a flat north-up look that shares no colour with City_Run. It uses the
engine and the views only through `kit/engine/src/index.ts`. The application itself does not change
the engine; the one planned kit change is KE1, which exports the engine's two turn helpers (see "Kit
changes"). See "Engine support for indoor use" below for what is relied on and what each point costs
to confirm. There is no car, no timer and no score: the goal and result are "route found, Steps shown,
or a plain reason why not."

The page has one canvas: the Full_Map, mounted once with `mountFullMap`. Around it sit two Choosers
("I am at", "I want to go to"), the Step_List as real text, the guidance line, the Route_Link controls,
the position-step buttons, and the help text. All logic that is not drawing or DOM is pure: it takes
time in milliseconds as an argument and runs in Node. Only `src/frame-loop.ts` and `src/main.ts` read
the clock.

## Glossary

Terms follow `requirements.md`. Additional design-only names:

- **Step_Builder module**: `src/steps/step-builder.ts`, the pure function `buildSteps`.
- **Turn_Helpers, KE1**: the engine's `headingOfSegment` and `classifyTurn`, exported from `kit/engine/src/index.ts` by the planned kit change KE1 (task 1.5); the Step_Builder imports them.
- **Compare_Test**: `apps/room-finder/tests/compare-with-city-run.test.ts`, the one file that reaches into City_Run (palette inequality and voice-phrase disjointness).
- **Position_Step module**: `src/position/position-step.ts`, the pure function `stepPosition`.
- **Route_Link module**: `src/link/route-link.ts`, `buildRouteLink` and `parseRouteLink`.
- **Chooser module**: `src/chooser/chooser.ts`, the pure filter `filterRooms`, and `src/chooser/chooser-view.ts` for the DOM.
- **Map_Builder**: `src/map/map-builder.ts`, `buildMap(layout, palette): MapFile`, following City_Run's shape.
- **Layout_Data module**: `src/map/clinic-layout.ts`.
- **Floor plan drawer**: `scripts/draw-floor-plan.ts`, builds the Floor_Plan_Picture SVG from the Layout_Data.

## Engine support for indoor use

Repeated from `requirements.md` and checked against `kit/engine/src/types.ts`,
`kit/engine/docs/views-api.md`, and the kit steering files, with each point marked by how Room_Finder
confirms it in its own tests. None of these require an engine change; see "Kit changes" below (the only
planned change is the export KE1; defects are triaged by Requirement 15).

| # | Point | Confirmed by a Room_Finder test? |
| --- | --- | --- |
| 1 | `RoadKind` includes `"corridor"`; style key `road.corridor` exists in `DEFAULT_STYLE` and the style key tables (`kit/engine/src/views/style.ts`). | Not yet checked — confirmed in task 3.5 (test asserts the written style carries `"road.corridor"`; the Map_Builder itself is task 3.1). |
| 2 | Places have `id`, `name`, `category`, `x`, `y`; `setDestination({ placeId })` and `setDestination({ point })` both exist on `Engine`. | Not yet checked — confirmed in task 3.5 (every Room reachable) and task 5.12 (Chooser selection calls `setDestination`). |
| 3 | `BlockedAreaKind` is `"mountain" \| "water" \| "wall"`; a blocked road is left out of `usableRoadIds`, reported by `Engine.getBlockedRoads()`, and `setDestination` returns a `NoWayResult` with a `reason` and a `message` when no route exists. | Not yet checked — confirmed in task 3.5 (a `wall` crosses one corridor of the loop; `getBlockedRoads()` lists it; a deliberately unreachable Room gives `NoWayResult`). |
| 4 | `MapFile.backgroundPicture` is `{ ref, scale, opacity }`; views draw it only when given an `images` lookup, never load it themselves; a missing picture gives a `Notice`, not an error (`checkBackgroundPicture` in `kit/engine/src/views/layers-areas.ts`). | Not yet checked — confirmed in tasks 4.5 and 4.6 (image load, and a test that removes the lookup entry and checks the page keeps the route and Rooms working). |
| 5 | `mountFullMap` offers north-up pan/zoom/fit, click-or-tap selection via `onSelect`, keyboard input on the canvas, a `liveRegion` option, and `playerMarker: "arrow"` (`kit/engine/src/views/full-map.ts`, `mount.ts`). | Not yet checked — confirmed in task 4.6 (mount options test) and the E2E_Suite (group 7, keyboard and touch selection). |
| 6 | Guidance (`getGuidance`, `getGuidanceSentence`) reports distance left, next turn, arrival; `distanceUnitLabel` and `arrivalRadius` are `EngineOptions`; rerouting uses a margin and delay and `getRerouteCount()`. | Not yet checked — confirmed in task 4.6 (engine behaviour on the clinic map), task 6.1 (guidance display tests) and task 5.13 (reroute test using `getRerouteCount()`). |
| 7 | A view mounted on a canvas of CSS size 0 returns a handle and no error, and starts drawing once the size is 1 to 16384 each way, without a new mount (K3, documented in `views-api.md` "A canvas with no size yet"). | Not yet checked — confirmed in the E2E_Suite (task 7.3; looked at early in 4.8), the only point that needs a real browser rather than a fake canvas, because it depends on layout reflow of a hidden element becoming visible. |

Not supported, and Room_Finder does not offer it (repeated from requirements, no table needed): more
than one floor, locating a person indoors, a full per-turn route list from the engine (Room_Finder
builds its own from `Route.parts`), route options such as step-free, rotating minimap and tilted view.

## Map

- File: `apps/room-finder/maps/clinic.map.json`, written by `scripts/make-map.ts` from
  `src/map/clinic-layout.ts`, `src/map/map-builder.ts` and `src/palette.ts`, mirroring City_Run's
  `city-layout.ts` / `map-builder.ts` split.
- Floor plan picture: `scripts/draw-floor-plan.ts` reads the same `clinic-layout.ts` and writes
  `apps/room-finder/assets/clinic-floor-plan.svg`, an original SVG showing room outlines, door gaps
  and room names, built from the same node/room data as the map, so the two cannot drift apart. The
  Map_Script (`scripts/make-map.ts`) calls both the Map_Builder and the floor plan drawer and fails
  the `npm run make-map` command if either disagrees with its generator (Requirement 1.9 test).
- Load: `Engine.loadMap` with text bundled via `import clinicText from "../maps/clinic.map.json?raw"`.
  A failed load shows the first `EngineError` message through the Voice_Layer and renders nothing
  else (no Choosers populated, no Full_Map mount attempted).
- Content: at least 16 Rooms across at least 4 categories (for example `exam`, `office`, `waiting`,
  `service`), roads of kind `corridor` only, at least one loop of corridors, one `wall` blocked area
  crossing one corridor of that loop. An entrance Room (id `entrance`) from which every other Room is
  reachable (checked by Property 2, reusing the City_Run "every place reachable" pattern but rooted at
  `entrance` instead of `depot`).
- Size: written in metres since the review round (group 9): one world unit is one metre, main corridors
  40 to 60 m long, rooms 3 to 6 m a side, corridor width about 2 m. The first build used roughly 800 by
  600 world units with corridor width 6; see "Review fixes (task group 9)" below.

```
src/map/clinic-layout.ts   data only: nodes, corridors, rooms, the one wall area
src/map/map-builder.ts     buildMap(layout, palette): MapFile  (style from palette.ts)
scripts/make-map.ts        writes maps/clinic.map.json (vite-node)
scripts/draw-floor-plan.ts writes assets/clinic-floor-plan.svg (vite-node)
```

## Choosing where I am and where I go

- `src/chooser/chooser.ts`: pure function `filterRooms(rooms: PlaceData[], query: string): PlaceData[]`
  — case-insensitive substring match against `name` or `category`; empty query returns all Rooms in
  file order (no re-sorting, so order is stable and testable).
- `src/chooser/chooser-view.ts`: wires a labelled `<input>` and a `<ul>` of real `<button>` options to
  `filterRooms`, announces the match count in the Live_Region (Requirement 3.2), and calls `onChoose`
  with the Room id. Two instances are built for "I am at" and "I want to go to"; each keeps its own
  query and last valid choice so a no-match keeps the previous choice (Requirement 3.3).
- The "I am at" Chooser sets the Visitor_Position via `Engine.feedPosition` immediately (Requirement
  3.4) and does not touch the Destination. The "I want to go to" Chooser calls `Engine.setDestination`
  and triggers the Step_Builder (Requirement 3.5).
- `mountFullMap`'s `onSelect` hands `{ kind: "place", placeId }` or `{ kind: "point", point }` to
  `Game.applySelection(selection)`, which applies it to whichever Chooser was last focused/used, or to
  the Destination Chooser when neither was used yet (`src/game.ts`, a `"start" | "destination" | undefined`
  field `lastUsedChooser`). A `{ kind: "point", ... }` selection is the Engine's own `snapToRoad` result
  (the view already snapped it before calling `onSelect`); the Live_Region is told which point was used
  by reading the resulting Visitor_Position/Destination back, not by a separate snap call.
- Same Room for start and destination: `Game.applySelection`/`Game.chooseDestination` short-circuits
  when the two Room ids are equal, shows the Voice_Layer "already there" line, and makes no
  `setDestination` call (Requirement 3.9).
- `NoWayResult`: shown through `voice.noWay(result.reason, result.message)` (see "City Run voice fix
  design" below for why the reason is threaded through), route and Steps are cleared.

## Moving the position

- `src/position/position-step.ts`: pure function
  `stepPosition(map: EngineMap, position: Position, direction: "forward" | "back" | "left" | "right", stepLengthWorldUnits: number): Position`.
  A Position_Step is not a raw screen-direction offset; it keeps the Visitor_Position usable by
  snapping along the corridor graph:
  1. Snap the current position to its road with `snapToRoad` (already exported by the engine).
  2. "Forward"/"back" move `stepLengthWorldUnits` further along or against the road's direction,
     clamped to the road's two end nodes; at a node with more than one corridor, forward continues
     onto the corridor whose heading is closest to the current heading (keeps movement predictable
     without a full menu of choices at junctions).
  3. "Left"/"right" turn the heading by 90 degrees from the current heading, then take one step of
     `stepLengthWorldUnits` along the nearest corridor in that new heading direction if one starts
     within a small snap tolerance of the current point (a corridor "branch" at that spot); otherwise
     the Position_Step is a heading change only (no translation), so the visitor can turn in place at
     a junction without being thrown into a wall.
  4. A step that would land inside a `BlockedAreaData` polygon (reusing the point-in-polygon test
     pattern from City_Run's `src/driving/blocked.ts`, moved to a shared helper in `src/geometry-helpers.ts`
     local to Room_Finder, not the engine, since it is one function and not yet needed by both
     applications) is rejected; the position does not move and the heading does not change either.
  **Step_Length**: `STEP_LENGTH_WORLD_UNITS` (world units, one unit is one metre since group 9; first
  build: 4 on the 800 by 600 scale, review round: about 1 m, one pace), a constant in
  `src/position/position-step.ts`, chosen so a few taps cross a room-sized gap without overshooting a
  short corridor segment; used identically by the arrow
  keys, the four step buttons, and the Test_Probe's `setPosition` path is exempt (it sets a position
  directly for test setup, not through `stepPosition`).
- `Game.step(direction, nowMs)` calls `stepPosition`, then `Engine.feedPosition(next, headingDegrees, nowMs)`.
  moving only along usable corridors and never inside a blocked area (Property 7).
- Arrow keys and the four buttons ("Step forward", "Step back", "Step left", "Step right") call the
  same `Game.step`, so there is exactly one code path for all five input methods.
- Tap-to-move ("move me here" control on): the Full_Map's `onSelect` point is fed directly to
  `Engine.feedPosition` (no `stepPosition` involved — a tap is a direct placement, not a step).
- Reroute line: `src/run-link/reroute-detector.ts` (a direct copy of City_Run's `RerouteDetector`
  pattern using `Engine.getRerouteCount()`, reused as its own small module since it is a five-line
  wrapper and duplicating it avoids a cross-application dependency; promoting it to the engine is
  recorded as a possible future need in Template_Notes, not a Kit_Defect since it is adequately
  served by application code).

## Steps in plain words

- `src/steps/step-builder.ts`: `buildSteps(route: Route, destinationName: string): Step[]`.
  - Walks `route.parts` computing the heading of each part with the engine's `headingOfSegment(a, b)`
    and classifies each signed heading change with the engine's `classifyTurn(delta)` (thresholds 30
    and 150 degrees, result `Turn`), both imported from `@kit/index.js`. They live in
    `kit/engine/src/geometry.ts` and are exported from `src/index.ts` by the planned kit change KE1
    (task 1.5, see "Kit changes"), so Room_Finder keeps no copy, and the Step_List agrees with what the
    engine's own `NextTurn` reports by construction. The signed change between two headings is the
    difference normalised to (-180, 180]; `signedAngleDifference` is not exported and is not part of
    KE1, so `step-builder.ts` does this one-line normalisation itself.
  - Accumulates the walking distance of consecutive `"straight-on"` parts into one running total;
    on a `"left" | "right" | "turn-back"` part boundary, emits one `Step` carrying the accumulated
    distance *before* that turn and the turn direction, then resets the accumulator.
  - Appends a final arrival `Step` built from `voice.stepArrival(destinationName)`.
  - Each `Step` is `{ distanceWorldUnits: number; turn?: Turn; text: string }`, with `text` always
    produced by a Voice_Layer function (`voice.stepTurn(turn, distanceText)` or `voice.stepArrival(name)`),
    never assembled inline in `step-builder.ts` (Requirement 7.3).
  - Reads no clock, no DOM: pure data in, pure data out (Requirement 7.10).

## Link to the same route

- `src/link/route-link.ts`:
  - `buildRouteLink(origin: string, fromPlaceId: string, toPlaceId: string): string` returns
    `` `${origin}#from=${encodeURIComponent(fromPlaceId)}&to=${encodeURIComponent(toPlaceId)}` ``.
  - `parseRouteLink(fragment: string): { from: string; to: string } | { error: string }` parses a
    `#from=..&to=..` fragment with `URLSearchParams` over the part after `#`, returning a plain error
    string (never throwing) when `from` or `to` is missing or empty (Requirement 8.8).
  - Format reasons: a flat `#from=X&to=Y` fragment needs no router, is one line to construct and parse,
    is readable when pasted into a message, and keeps the page a single static document (no server
    redirect, consistent with Requirement 11.10's "no server"). Place ids are used, not names, so the
    link is stable under a Room rename and short.
- `Game.applyRouteLink(fragment)` calls `parseRouteLink`, then resolves each id against
  `Engine.getPlaces()`; an id not found triggers `voice.unknownPlace(id)` and that half of the pair is
  dropped (Requirement 8.4) rather than guessing a nearest Room.
- `history.replaceState` (not `pushState`) is used whenever the fragment is rewritten after a Chooser
  change, so each Start_Spot/Destination change does not grow browser history (Requirement 8.5). This
  call sits in `src/main.ts` (the DOM/clock-reading boundary), fed the new fragment string computed
  by the pure `buildRouteLink`.
- Clipboard: `navigator.clipboard.writeText` is tried; on rejection or absence the read-only `<input>`
  showing the link is selected (`.select()`) and `voice.copyByHand()` is shown (Requirement 8.6).

## Floor plan view

- `mountFullMap(canvas, engine, { onSelect, onNotice, liveRegion, images, playerMarker: "arrow" })`,
  mounted once in `src/game.ts` at startup, matching City_Run's "mount once, keep for the page's life"
  rule — there is no overlay to open/close here, since the Full_Map is the only view.
- `images`: `{ [floorPlanRef]: { image, width, height } }`, built in `src/main.ts` by loading the SVG
  into an `Image`, awaiting `decode()`, and passing the lookup into the mount call before the first
  `requestAnimationFrame` (Requirement 6.2). A decode failure gives `voice.pictureMissing()` and an
  empty `images` lookup — the mount still succeeds and the corridors/Rooms/route keep working, per the
  engine's own "missing picture is a notice" rule (Requirement 6.3).
- Resize: `ResizeObserver` on the canvas's container (not the window) calls `handle.resize()`, covering
  both a window resize and the canvas's container becoming visible after being hidden or zero-size
  (Requirement 6.6, 6.7); this is the one point of the engine-support table that needs the E2E_Suite
  rather than a fake canvas, since jsdom/Vitest does not reflow a hidden element becoming visible the
  way a real browser does.
- `onNotice`/`liveRegion` are the same two options City_Run uses; every notice text passes through
  `voice.viewNotice(message)` before display (Requirement 6.4). A `ViewError` returned by the mount
  call itself goes through `voice.viewError(message)`, and the Choosers/Step_List stay usable
  (Requirement 6.5 — they do not depend on the mount having succeeded).
- `fit()` is called right after the first successful map load so the whole floor shows on open
  (Requirement 6.8).

## Look, palette and differences from City Run

- `src/palette.ts` exports `palette: Palette` with the same shape as City_Run's
  (`colors`, `lineStyles` keyed by kit style keys, plus a page-colour record — here named `page` instead
  of `hud`, since there is no HUD). `src/theme.ts` sets the `page` colours as CSS custom properties,
  same pattern as City_Run's `theme.ts`.
- Differences from City_Run, each a deliberate choice against Requirement 9:
  - Light page, dark text (City_Run: dark page `page: "#2b3a3f"`; Room_Finder's page background and
    City_Run's page background, route line and text colours are distinct values — enforced by the
    Compare_Test (`tests/compare-with-city-run.test.ts`), which imports both palette modules and
    compares route line, page background and primary text hex values for inequality, satisfying
    Requirement 9.5 directly rather than by inspection. The file is created in task 1.2 with this
    half and extended in task 4.1 with the voice half.)
  - `playerMarker: "arrow"` (no `"vehicle"`); no tilted view, no minimap — one Full_Map only.
  - No car picture, no timer readout, no score, no speed readout, no result panel with a "Next run"
    button — Room_Finder's only "result" state is "arrived" shown via `voice.arrived(name)` and the
    Step_List's last Step marked done.
  - Corridor line style, not street styles: `road.corridor` dash/width differ visibly from City_Run's
    `road.main`/`road.side` (handled already by the engine's own default style per-kind keys; the
    Palette_File only needs to set them to values distinct from City_Run's, which the same
    Compare_Test checks for `road.corridor` versus City_Run's `road.main`).
- Room names: the first build drew each name twice, once in the SVG and once as a kit place label,
  and moved the SVG text near the top wall to keep the two apart. That did not hold (early-look F4),
  so since the review round each name is drawn once (Requirement 9.7 and 19; see "Review fixes
  (task group 9)", item "Room names once").

## Contrast

- `src/palette.ts` also exports `textPairs: { text: string; background: string }[]` and
  `linePairs: { line: string; background: string }[]`, mirroring City_Run's `hudPairs` but covering
  both page text-on-background (4.5:1, Requirement 10.1) and focus-ring/border/route-line-on-background
  (3:1, Requirement 10.2) pairs.
- `src/palette.test.ts` computes `contrastRatio` for every listed pair (the engine already exports
  `contrastRatio` from `kit/engine/src/views/index.ts` per the views export list, so Room_Finder reuses
  it rather than re-implementing WCAG contrast maths) and fails below the matching bound.
- The blocked (`wall`-crossed) corridor is drawn with the engine's existing `blockedRoadStyle` dash
  (already dashed by default); the route line uses a materially larger `routeLineStyle.widthPx` than
  ordinary corridors so the two are told apart by shape as well as colour (Requirement 10.3) — a unit
  test asserts `palette.lineStyles.routeLine.width > palette.lineStyles["road.corridor"].width * 1.5`
  and that `blockedRoad` carries a non-empty `dash`.

## Voice

- `src/voice.ts`: pure functions, no clock, no DOM, following City_Run's `voice.ts` shape exactly
  (one function per sentence, a `VOICE_PHRASES` list, a source-scan test). Functions include (names
  chosen to match Requirement 12.1's list): `pageTitle()`, `oneFloorLine()`, `cannotLocateLine()`,
  `chooserLabel(which)`, `chooserHelp(which)`, `noMatch()`, `alreadyThere(name)`, `noWay(reason, message)`,
  `rerouteNotice()`, `arrived(name)`, `stepTurn(turn, distanceText)`, `stepArrival(name)`,
  `routeLinkCopied()`, `copyByHand()`, `unknownPlace(id)`, `pictureMissing()`, `mapLoadError(message)`,
  `viewError(message)`, `viewNotice(message)`, `helpText()`.
- One file structure, mirroring `apps/city-run/src/voice.ts`: a small set of fixed phrase fragments at
  the top (`DISTANCE_UNIT_LABEL`, fallback texts), the sentence functions grouped by area (map/load,
  choosing, moving, steps, link, help, labels), then the exported `VOICE_PHRASES: readonly string[]`
  array used by two tests: (a) the existing-style "no other `src` file hard-codes a sentence" scan
  (Requirement 12.5, in the voice test file) and (b) a disjointness test asserting no string in
  Room_Finder's `VOICE_PHRASES` equals a string in City_Run's `VOICE_PHRASES` (Requirement 12.6).
  Test (b) lives in the Compare_Test (`tests/compare-with-city-run.test.ts`) next to the palette
  inequality test, so the whole file is the one place Room_Finder's test suite reaches outside
  `apps/room-finder/`. A comment at the top of that file says that a City_Run change to its voice or
  palette can break it, and that the fix is to update the Room_Finder side to stay different, never to
  loosen the test. Task 1.2 creates the file with the palette half; task 4.1 adds the voice half.
- The Guidance_Sentence (`Engine.getGuidanceSentence`) is displayed as returned and never passed
  through any `voice.ts` function (Requirement 12.3, 5.5) — enforced by a lint-level convention plus
  a unit test that `voice.ts`'s exported function set contains no function taking a `Guidance` value.

## Architecture

```
index.html
src/main.ts              reads the clock and the DOM; builds the Game and the Page
src/frame-loop.ts        requestFrame + now injected; calls game.frame(nowMs)
src/game.ts              Game: engine, chooser state, route link, reroute detector
src/map/                 clinic-layout.ts, map-builder.ts
src/chooser/             chooser.ts (filterRooms), chooser-view.ts
src/steps/               step-builder.ts (imports the engine's turn helpers)
src/position/            position-step.ts
src/link/                route-link.ts
src/geometry-helpers.ts  point-in-polygon helper shared by position-step
src/voice.ts  src/theme.ts  src/palette.ts
src/test-probe.ts        window.__roomFinder, only with ?test
src/ui/                  page.ts, step-list-view.ts, help.ts, live-region.ts
maps/clinic.map.json
assets/clinic-floor-plan.svg
scripts/make-map.ts  scripts/draw-floor-plan.ts
tests/                   Vitest (compare-with-city-run.test.ts is the only file that imports City_Run)
e2e/                      Playwright specs
docs/hook-log.md
```

Data flows one way each frame: `frame-loop` gives `nowMs` to `Game.frame`. `Game` reads no per-frame
input of its own (there is no continuous driving loop; Choosers, buttons and keys call `Game` methods
directly on user action), feeds the Visitor_Position to the engine only on a Position_Step or a tap,
and the Full_Map view reads the engine on its own schedule via `requestAnimationFrame`. The Step_List
and guidance line re-render whenever `Game`'s route changes (an explicit `onRouteChange` callback, not
a poll).

## Components and Interfaces

```ts
// src/chooser/chooser.ts
export function filterRooms(rooms: PlaceData[], query: string): PlaceData[]

// kit/engine/src/index.ts (added by KE1, task 1.5; signatures as in geometry.ts, no behaviour change)
export { headingOfSegment, classifyTurn } from "./geometry.js"
//   headingOfSegment(a: Point, b: Point): number   degrees, 0 is right, 90 is down
//   classifyTurn(delta: number): Turn              "straight-on" up to 30, "turn-back" beyond 150

// src/steps/step-builder.ts  (imports headingOfSegment and classifyTurn from "@kit/index.js")
export interface Step { distanceWorldUnits: number; turn?: Turn; text: string }
export function buildSteps(route: Route, destinationName: string): Step[]

// src/position/position-step.ts
export const STEP_LENGTH_WORLD_UNITS = 4   // first build; about 1 (metre) after task 9.3
export type StepDirection = "forward" | "back" | "left" | "right"
export function stepPosition(
  map: EngineMap,
  position: Position,
  direction: StepDirection,
  stepLengthWorldUnits: number,
): Position

// src/link/route-link.ts
export function buildRouteLink(origin: string, fromPlaceId: string, toPlaceId: string): string
export function parseRouteLink(fragment: string): { from: string; to: string } | { error: string }

// src/game.ts
export class Game {
  constructor(deps: { engine: Engine; mapText: string })
  start(): StartResult
  chooseStart(selection: RoomSelection): void
  chooseDestination(selection: RoomSelection): ChooseResult
  applySelection(selection: FullMapSelection): void
  step(direction: StepDirection, nowMs: number): void
  applyRouteLink(fragment: string): void
  currentRouteLink(origin: string): string | undefined
  frame(nowMs: number): FrameSummary
}
```

`FrameSummary` holds the Step_List, the guidance sentence, the distance left, `rerouted`, and the
message to show, if any — the Room_Finder analogue of City_Run's `FrameSummary`, without phase, car,
elapsed, distance (odometer) or speed.

## Data Models

- `Step`, `StepDirection` as above.
- `ClinicLayout`: `{ nodes, roads, places, blockedAreas, props }` using the kit's data types, same
  shape as City_Run's `CityLayout`.
- `Palette`: `{ colors: Record<string,string>, lineStyles: Record<string,{width:number,dash?:number[]}>, page: Record<string,string> }`.
- `RoomSelection`: `{ placeId: string }` (a Chooser always resolves to a known Room id; a Full_Map tap
  snapped to a bare point is handled separately as `FullMapSelection` with `kind: "point"`).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a
system — essentially, a formal statement about what the system should do. Properties serve as the
bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Each property below is written to run alone in under 1 second with `numRuns` of at least 100, using
small generated maps/rooms/sequences (a handful of nodes/rooms, short step sequences), following the
same sizing discipline City_Run's own sub-task 16.1 (in its spec) had to retrofit — Room_Finder applies it from the start.

### Property 1: Map round trip

For any Layout_Data the Map_Builder is given, `Engine.loadMap(JSON.stringify(buildMap(layout, palette)))`
succeeds and `getMap()` equals the built map plus its derived fields.

**Validates: Requirements 1.10**

### Property 2: Every Room reachable from the entrance

For the clinic map (a fixed map, not a generated one — this property is checked once as an example
over the real `clinic.map.json`, since reachability-from-entrance is a property of one specific map,
not a universal law over all maps), `setDestination` from `entrance` returns a `Route` for every Room.

**Validates: Requirements 1.7**

(Classified as an example/integration-style check against the shipped map rather than a `for all maps`
property, since Requirement 1.7 is about this map, not about Layout_Data in general.)

### Property 3: Chooser filter is a case-insensitive substring match

For any list of Rooms and any query string, `filterRooms` returns exactly the Rooms whose name or
category contains the query, ignoring case, and returns every Room for an empty query.

**Validates: Requirements 3.2**

### Property 4: Position_Step stays on a usable corridor and outside every blocked area

For any clinic-shaped small map, any starting position on a usable corridor, and any sequence of
Position_Steps, the resulting position after each step is finite, lies on a usable corridor (within
floating-point tolerance of `snapToRoad`'s own distance), and is outside every blocked area polygon.

**Validates: Requirements 4.2, 4.7**

### Property 5: Distance left never rises while on the route

For any generated small map, destination and sequence of Position_Steps taken along the route's own
geometry, `Engine.getGuidance().distanceLeftWorldUnits` never increases from one fed position to the
next.

**Validates: Requirements 4.8**

### Property 6: Step_List distance sums to the route length

For any generated route, the sum of `buildSteps(route, name).map(s => s.distanceWorldUnits)` equals
`route.lengthWorldUnits` within 0.01 world units.

**Validates: Requirements 7.7**

### Property 7: Step_List length is bounded by turns plus one

For any generated route, `buildSteps(route, name).length` is at most the number of `"left" | "right" |
"turn-back"` part-boundaries in the route plus one (the arrival Step).

**Validates: Requirements 7.8**

### Property 8: Mirroring a map swaps left Steps for right Steps

For any generated map and route, building Steps from the route on `mirrorMap(map)`'s mirrored
equivalent route swaps every `"left"` Step for `"right"` and every `"right"` for `"left"`, and changes
no distance and no `"turn-back"` or arrival Step.

**Validates: Requirements 7.9**

### Property 9: Route_Link round trip

For any pair of place ids drawn from the clinic map's Room ids, `parseRouteLink(buildRouteLink(origin,
from, to).split("#")[1])` returns `{ from, to }` equal to the original pair.

**Validates: Requirements 8.7**

### Property 10: Route_Link parsing never throws

For any text, `parseRouteLink(text)` returns either a `{ from, to }` pair or a `{ error }` value, and
never throws.

**Validates: Requirements 8.8**

### Property 11: Voice_Layer lines carry the name and stay short

For any generated Room name, every Voice_Layer function that takes a name as its argument returns a
non-empty string of at most 120 characters that contains the name.

**Validates: Requirements 12.4**

### Property 12: Picture scale covers the floor

For any floor size in metres and any picture size in pixels that the Map_Builder is given, the
`backgroundPicture` `scale` times the picture width equals the floor width, and `scale` times the
picture height equals the floor height, each within 0.01 m.

**Validates: Requirements 21.4, 21.7**

### Property 13: First heading follows the first stretch of the route

For any generated small map, start and destination with a route, the heading that `Game` feeds to the
Engine before the visitor moves equals `headingOfSegment` of the first two points of the route.

**Validates: Requirements 22.1, 22.7**

### Property 14: Mirroring swaps the side of the arrival Step

For any generated map and route, the arrival Step on the mirrored map names "left" where the original
names "right" and "right" where it names "left", and keeps "ahead" as "ahead", with the same distance.

**Validates: Requirements 22.4, 22.6**

### Property 15: Chooser option text carries the Room kind

For any Room, the text of its Chooser option contains the Room's name and its Room_Kind as words.

**Validates: Requirements 23.4**

## Review of redundancy

Properties were checked pairwise for subsumption before finalizing: Property 4 (stays on a corridor,
outside blocked areas) is not merged with Property 5 (distance never rises), since one is an invariant
over arbitrary step sequences and the other is specific to following a route — neither implies the
other. Property 6 (distance sum) and Property 7 (Step count bound) both constrain `buildSteps` but
check unrelated facts (a sum versus a count) and are kept separate per the "attributes on new nodes"
non-redundancy guidance. Property 9 (link round trip) and Property 10 (link never throws) are kept
separate because Property 10 must also hold for inputs for which Property 9's round trip does not
apply (malformed text).

## Error Handling

- Map load error (`LoadResult` with `errors`): first `EngineError.message` shown via
  `voice.mapLoadError(message)`; no map rendered, no Choosers populated, no Full_Map mount attempted
  (Requirement 1.2).
- `NoWayResult` from `setDestination`: `voice.noWay(result.reason, result.message)` (see City Run voice
  fix design below for the shared reason-classification helper); no route drawn, no Steps shown
  (Requirement 3.8).
- `ViewError` from `mountFullMap`: `voice.viewError(message)`; Choosers and Step_List keep working
  (Requirement 6.5).
- Missing floor-plan picture (decode failure or a notice from `checkBackgroundPicture`):
  `voice.pictureMissing()`; corridors, Rooms, route keep working (Requirement 6.3).
- Unknown place id in a Route_Link: `voice.unknownPlace(id)`; the other half of the pair (if valid) is
  still applied; no route drawn when either half is missing (Requirement 8.4).
- Clipboard unavailable or rejected: the read-only link field is selected, `voice.copyByHand()` shown
  (Requirement 8.6).
- `EngineError` from `feedPosition` (should not occur given `stepPosition`'s own clamping, but is
  handled defensively as City_Run does): shown once per distinct message via `voice.viewError`-style
  wrapper, no crash.

## Early real-browser look

Scheduled as its own task (task 4.8, immediately after the Full_Map is first mounted with the clinic
map in task 4.5 and the build check in 4.7, and before the Choosers, Step_Builder, Route_Link, and the
polish tasks of group 6 and the contrast checks) — not left to the end as
City_Run's template-driven plan did. At that point the page can already show the floor plan and
pan/zoom; this is enough to look at in a real Chromium window at 1280x800 and 375x667, with
screenshots saved to `apps/room-finder/docs/early-look/`. The task records what the look found
(readability of room names against the picture, the zero-size-canvas wait behavior of Requirement 6.7
confirmed live, touch target sizes) in its own note `apps/room-finder/docs/early-look.md`, separate
from `docs/hook-log.md` (the hook check, task 3.6, has its own file). This mirrors the lesson City_Run's
Template_Notes flagged as unaddressed by the template (see Template_Notes below).

## Voice file structure

```
src/voice.ts
  // constants
  export const DISTANCE_UNIT_LABEL = "m";
  const MAP_LOAD_FALLBACK = "...";

  // map / load
  export function mapLoadError(message: string): string
  export function pictureMissing(): string

  // one floor / cannot locate
  export function oneFloorLine(): string
  export function cannotLocateLine(): string

  // choosing
  export function chooserLabel(which: "start" | "destination"): string
  export function chooserHelp(which: "start" | "destination"): string
  export function noMatch(): string
  export function alreadyThere(name: string): string
  export function noWay(reason: NoWayReason, message: string): string

  // moving
  export function rerouteNotice(): string
  export function arrived(name: string): string

  // steps
  export function stepTurn(turn: Turn, distanceText: string): string
  export function stepArrival(name: string): string

  // link
  export function routeLinkCopied(): string
  export function copyByHand(): string
  export function unknownPlace(placeId: string): string

  // views / help
  export function viewError(message: string): string
  export function viewNotice(message: string): string
  export function pageTitle(): string
  export function helpText(): string

  export const VOICE_PHRASES: readonly string[] = [ ... ];
```

This grouping mirrors City_Run's `voice.ts` (run/route lines, failures, help, labels, then
`VOICE_PHRASES`) so a reader of both files recognizes the shape immediately, while the group names
differ because Room_Finder has no run/result/score section.

## Testing Strategy

- Default_Suite (`npm test` in `apps/room-finder/`, Vitest with fast-check): the properties above
  (Property 1-15) plus unit tests for `filterRooms` edge cases (whitespace-only query, no matches),
  `stepPosition` at a junction, `buildSteps` on a straight corridor and on a corridor with a single
  turn, `route-link` malformed-fragment examples, the Map_Builder round trip, palette contrast,
  mount-option wiring with fake mount functions, `index.html` landmarks, and the "no file hard-codes a
  voice sentence" scan. The Compare_Test (`tests/compare-with-city-run.test.ts`) holds both
  cross-application checks, the voice-phrase disjointness test and the palette inequality test, with a
  comment at its top saying that a City_Run change to voice or palette can break it and that the fix
  is to update the Room_Finder side, never to loosen the test. Target runtime under 20 seconds,
  limit 60 (Requirement 13.2).
- Kit-side test (KE1, in `kit/engine/tests/`): `headingOfSegment` and `classifyTurn` are exported from
  the index and behave as today.
- Each property test is timed alone and reported (Requirement 13.3); case sizes (map node/room counts,
  step-sequence lengths) are kept small from the start rather than retrofitted, learning from City_Run's
  sub-task 16.1 (in its spec).
- Kit tests before each commit touching `kit/`: `npm --prefix kit/engine run test` and
  `npm run test:kit` in `kit/` (`kit/` is touched only by KE1, task 1.5, and by one Kit_Defect fix if
  one is found; the City Run voice fix touches `apps/city-run/` only).
- E2E_Suite (`npm run test:e2e`, Playwright, Chromium, against `vite preview`): load and first route at
  1280x800; keyboard-only Chooser search and selection with Step_List/route verification; real
  ArrowKey presses with reroute-line verification via the Test_Probe; a real touch tap on a Room at
  375x667; opening a Route_Link; no network request after load; no sideways scroll at 375; the
  zero-size-canvas-then-shown case (the one engine-support point that needs a real browser, per the
  table above); contrast of rendered text at both sizes using computed styles. Added in group 9: no
  View_Note visible after a normal load and after a hidden-then-shown load, and the two-column and
  one-column layout boxes at 1280 by 800 and 375 by 667.
- Measured, not gated: median and 95th percentile frame time of the page (E2E_Suite) and route time on
  `clinic.map.json` (a script analogous to City_Run's `route-time.ts`).
- No test is skipped, no time limit is raised, no threshold is loosened (Requirement 13.4).

## Kit Hooks

As in City_Run: `kit/.kiro/hooks/` fires only when `kit/` is the workspace folder. Task 3.6 (right after
the first map save in 3.4) records in `apps/room-finder/docs/hook-log.md` whether each hook fired, with
the by-hand fallback command from `kit/README.md` when it does not, and the checkpoint task 8.3
re-runs the check (Requirement 13.13).

## Kit changes

One kit change is planned, **KE1** (task 1.5), a planned export and not a defect. The engine's
`index.ts` exports `headingOfSegment` and `classifyTurn` from `geometry.ts`, so the Step_Builder uses
the engine's own turn rules and Room_Finder keeps no copy. KE1 is one kit commit, `Engine: export turn
helpers`, holding: the export (no behaviour change); one line each in `kit/engine/docs/api.md` and in
the API-rules steering file `kit/.kiro/steering/engine-api.md`; and a test in `kit/engine/tests/`
that both functions are exported from the index and give the same results as today (headings of the
four axis directions, and the 30 and 150 degree boundaries of `classifyTurn`). The steering facts test
is updated where it checks the API text. Before the commit, `npm --prefix kit/engine run test` and
`npm run test:kit` in `kit/` run as separate commands. `signedAngleDifference` stays unexported and
is not part of KE1.

Two kit commits are reserved for the block: KE1, and one for a Kit_Defect. A Kit_Defect found while
building is fixed in its own task, its own commit, with its own test, a doc entry, and the steering
facts test, and is listed as KD1 in the checkpoint report (Requirement 15.2); a second defect is
reported to the user before any further kit change. A missing feature that is not a defect (for
example `getRerouteCount`-style helpers for a non-driving application, or promoting the point in
polygon helper) is recorded in Template_Notes and the report, and the kit is not changed (Requirement
15.3). Task 1.4 is the explicit "decide reported Kit_Defects" task, marked "not needed" if none
surface before it runs (Requirement 15.4); it runs before task 1.5 and before any task that depends
on a defect fix.

## City Run voice fix design

Requirement 14 fixes `apps/city-run/src/voice.ts`'s `noWay` function, which today always says "The lake
disagrees." regardless of cause. The fix is entirely in City_Run's application code; no file under
`kit/` changes.

- **Cause classification**: a new small function `src/no-way-cause.ts` (in `apps/city-run/src/`) —
  `classifyNoWayCause(reason: NoWayReason, blockedRoads: { roadId: string }[], blockedAreas: BlockedAreaData[], roads: RoadData[]): "lake" | "other"`.
  - Returns `"other"` immediately unless `reason === "blocked-roads-cut-the-way"` (Requirement 14.1's
    first condition).
  - Otherwise, for each `roadId` the engine's `Engine.getBlockedRoads()` lists, finds the
    `BlockedAreaData` whose polygon caused that road to be excluded. The engine does not report *which*
    blocked area excluded a given road directly in `getBlockedRoads()`'s return shape (it returns
    `{ roadId, notices }`), so City_Run re-derives the area by testing, for each blocked area in
    `engine.getMap()!.blockedAreas`, whether the named road's geometry crosses that area's polygon —
    reusing the same `segmentCrossesPolygon`-equivalent test City_Run's own `src/driving/blocked.ts`
    already has for the car, applied here to road endpoints instead of the car's position. (This
    mirrors, in application code, the private test the engine's own `classifyBlockedRoads` runs
    internally; it is not re-exported, so City_Run writes a short local copy rather than depending on
    an internal module path — recorded as a possible future export in Room_Finder's Template_Notes
    only if Room_Finder independently needs it, which it does not since Room_Finder has no lake joke.)
  - Returns `"lake"` only when every blocked road from `getBlockedRoads()` is excluded by an area of
    kind `"water"`; returns `"other"` as soon as one excluded road is crossed by a `"mountain"` or
    `"wall"` area, or by a mix (Requirement 14.1, 14.2).
- **Voice change**: `voice.noWay(cause: "lake" | "other", engineMessage: string): string` — when
  `cause === "lake"`, keeps today's text; otherwise returns a neutral line that still carries
  `engineMessage` verbatim but drops "The lake disagrees." (Requirement 14.2). `VOICE_PHRASES` gains the
  neutral line's fixed fragment (Requirement 14.5).
- **Call site**: `src/ui/hud.ts`'s existing `this.noWay = summary.message === undefined ? undefined :
  noWay(summary.message)` becomes `noWay(classifyNoWayCause(...), summary.message)`; `Game`'s
  `FrameSummary` gains the `NoWayResult.reason` alongside its existing `message` so `hud.ts` has what
  it needs without calling the engine itself (keeping `hud.ts`'s existing "no engine import" shape).
- **Tests**: one test per `NoWayReason` value (five total) and three geometry cases (excluded road by
  water only, by mountain only, by both) — eight cases confirming the lake line appears only in the
  water-only case under the `blocked-roads-cut-the-way` reason (Requirement 14.4). The existing voice
  tests asserting the old unconditional lake text are the only ones changed, and are named in the
  Voice_Fix commit body (Requirement 14.6).
- This is its own task (task 2.1) with its own commit, changing no file under `kit/` (Requirement 14.3,
  14.6).

## Review fixes (task group 9)

A review of the checkpoint build led to Requirements 16 to 24. The work is task group 9. It changes
files only under `apps/room-finder/` and in this spec. It changes nothing under `kit/` and nothing in
City Run. Statements elsewhere in this document that this section replaces are marked in place (the
map size, the step length, the room-name overlap note, the testing strategy). The Template_Notes below
are a record of the build and are not rewritten; a short update note closes this section.

### Page layout (Requirement 17)

- `index.html` wraps the floor plan, its Kind_Legend and the right column in one `main` grid. CSS grid
  with `grid-template-columns: minmax(0, 3fr) minmax(320px, 2fr)` applies from `@media (min-width: 900px)`.
  The floor plan column uses `position: sticky; top: 8px; align-self: start` so it stays in view while
  the right column scrolls. Below 900 px the grid is one column in source order: short heading, floor
  plan at full width, Choosers, guidance line, Step_List, then the compact controls.
- Right column order: the two Choosers, the guidance line, the Step_List, then the step buttons, the
  "Move me here" control and the Route_Link field, with small spacing and compact buttons. The coarse
  pointer rule of 48 by 48 pixel targets (Requirement 11.7) stays and has priority over compactness.
- One intro line replaces three. The one-floor line and the cannot-locate line stay in the Voice_Layer
  and are shown inside `<details>` with the summary "About this guide" (closed by default).
- Each Chooser list gets `max-height` of about five option rows (rows have a fixed minimum height, so
  the limit is `calc(5 * row height)`) and `overflow-y: auto`. The list stays a real list of buttons.
- Browser check: bounding boxes at 1280 by 800 (floor plan left of the Choosers, still inside the window
  after the right column is scrolled) and at 375 by 667 (floor plan above the Choosers, width equal to
  the page content width, no sideways scroll).

### View note handling (Requirement 18)

The text "The view is not ready: the canvas has a CSS width or height of 0" is a kit message that
reaches the page through `onNotice` or through a `ViewError` of a resize at size 0. A view that waits
for a size is not an error for the visitor. The floor view module (the one that owns the resize
observer and the note element) therefore: (1) does not show a notice or error while the canvas has no
size, (2) clears every View_Note at the start of each successful draw (a draw callback or the first
frame after a size arrives), and (3) still shows a real `ViewError` through the Voice_Layer. The
implementer finds the exact message path first and says in the commit body which of the two sources
produced the text. Tests: a unit test with a fake canvas of size 0 and then of normal size (no note,
then still no note; a note set earlier is cleared on draw), and an E2E check at both sizes that no
note element is visible after a normal load and after a load in a hidden container that is then shown.
The existing check that the plan is drawn after hide and show (`health.spec.ts`) stays.

### Room names once (Requirement 19)

The decision is made at implementation (task 9.4) and recorded in its commit body. The two candidates:
(a) keep the names in the Floor_Plan_Picture and have the picture drawer stay the single source, or
(b) take the names out of the picture and keep the kit's place labels, which have a white background
and read clearly at 1280 pixels. At 375 pixels the kit drops labels where rooms are close (early-look
F5), so a picture name is not lost there, but picture text shrinks with the plan. The metre-scale
layout gives rooms more room relative to labels. The implementer looks at both in Chromium at 375 pixels
and keeps the one that stays readable; the Chooser lists always carry every name as text. Whichever
is kept, a drawer test asserts that the picture holds the room names exactly zero times (option b) or
once each (option a), and the final browser look confirms that no name shows twice.

### Metre-scale layout and thresholds (Requirements 20, 21)

- `src/map/clinic-layout.ts` is rewritten in metres: floor about 60 by 45 m, main corridors 40 to 60 m,
  corridor width about 2 m, rooms 3 to 6 m a side, each room beside a corridor with its door point on
  the corridor line. Room positions in the map file stay the door-side points the Engine snaps to; the
  Layout_Data also carries each room outline (a rectangle) and door point so the geometry test and the
  drawer read the same data.
- Room ids and names stay, so the Route_Link, the probe and the engine-support tests keep working
  where they use ids. Their coordinates change.
- `backgroundPicture.scale` is metres per picture pixel: the drawer picks the picture size in pixels
  (for example 20 pixels per metre) and the Map_Builder writes `scale = 1 / pixelsPerMetre`
  (Property 12). The picture and the map are still written together by `make-map`.
- Unit label: `DISTANCE_UNIT_LABEL` in `src/voice.ts` and the Engine's `distanceUnitLabel` become "m"
  again. Commit `430cf3f` had changed both to "units" because the first layout had no metre scale; the
  reason for that change no longer holds, and the comment in `voice.ts` and the tests that assert
  "units" change on purpose.
- Thresholds, each set once in the app and each restated in the commit body with its old and new value:
  `STEP_LENGTH_WORLD_UNITS` (4 to about 1), `BRANCH_TOLERANCE` in `position-step.ts` (3 to about 0.5),
  the Engine `arrivalRadius` set by the app, any reroute margin the app sets, and the snap tolerance
  used by `snapToRoad` calls and by the tap-to-move. These are worked out from the new layout (a room
  3 m wide, a corridor 2 m wide) and the geometry test; none is chosen to make a test pass.
- Layout geometry test `tests/layout-geometry.test.ts`: for every Room of the Layout_Data, the outline
  does not intersect any corridor (a corridor is a segment with its half width), the outline does not
  overlap another outline, the door lies on a corridor within half width plus 0.5 m, and the room is
  beside that corridor (the nearest outline edge is parallel and within a small gap of the corridor
  edge). The failure message names the Room and the rule. This closes F5 and F6 only as far as the test
  shows; label drops at 375 pixels are the kit's and are looked at in the final browser look.

### Heading from the route and the arrival phrase (Requirement 22)

- Start heading: when a destination is set and the visitor has not moved, `Game` feeds the Engine a
  position whose heading is `headingOfSegment` of the first two points of the route (the first stretch;
  `Route.parts[0]`). A position fed on a Chooser choice keeps its place and takes this heading when
  the route is set or replaced. This is application code in `src/game.ts`; the Engine's guidance
  sentence is unchanged.
- Phrase: the search of the repository finds "is on your side" only in `apps/room-finder/src/voice.ts`
  (`stepArrival` and the matching entry of `VOICE_PHRASES`). It is not in the kit's guidance sentence,
  so no kit change is needed and none is made. `buildSteps` decides the side from the heading of the
  last stretch (`headingOfSegment`) and the Room's position, using the Turn_Helpers' `classifyTurn`
  on the signed angle, and calls `voice.stepArrival(name, side)` with `side` of `"left" | "right" |
  "ahead"`, giving "is on your left", "is on your right" or "is ahead". The implementer confirms with
  one more search that no other file produces the old phrase, and says so in the commit body.

### Room kinds, fills and legend (Requirement 23)

- `src/palette.ts` gains `kindFills: Record<RoomKind, string>` for `exam`, `service`, `waiting`, `office`
  and `facilities`, five different light fills, and `kindPairs` for the contrast tests: text over each
  fill at 4.5 to 1 and outline over each fill at 3 to 1, using the engine's `contrastRatio`. The page,
  route-line and text values keep differing from City_Run's (the Compare_Test stays as it is).
- The picture drawer fills each room outline by kind (task 9.4). The Kind_Legend is a small list in the
  page (task 9.7): a colour swatch (CSS custom property from the palette) and the kind name as text,
  placed under the floor plan. Colour is never the only sign: Chooser option text keeps the kind
  (Property 15; the existing option text already shows the category, which is checked, not assumed).
- Layout categories: the layout is revised so that the five kinds each have at least one Room
  (facilities are the restrooms and the supply room; Requirement 1.4).

### Test probe (Requirement 13.11)

The kit's `FullMapHandle` has no camera getter, so the probe's `camera` field was always `null`. The
probe now reports no camera. `src/test-probe.ts` loses the `camera` field, the `getCamera` dependency
and the `Camera` import; `src/main.ts` loses its `getCamera` stub; the touch check keeps working out its
tap point by itself, as it already does. No kit change.

### Tests expected to change on purpose

Each of these is changed only where behaviour changed on purpose, and each is listed with its reason
in the Review_Report. No test is skipped, no limit raised, no threshold loosened.

| Test file | Why it changes |
| --- | --- |
| `tests/clock-isolation.test.ts` | The "original names" block and its word list are removed (Requirement 16). The clock tests stay. |
| `tests/readme.test.ts` | The test of real game and product names and its list are removed. The script-mention test stays. |
| `tests/voice.test.ts`, `tests/game.test.ts`, `tests/engine-support.test.ts` | The unit label is "m" again; tests that asserted "units", " units" or no metre claim assert "m". Engine-support tests that use ids or coordinates of the old layout (for example the 200 long direct corridor, the 300 distance left, the 40 arrival radius, 5-unit steps) use the new layout. |
| `tests/clinic-map.test.ts`, `tests/make-map.test.ts` | Floor size, counts, categories (five kinds) and positions of the new layout; the written files differ from the old ones. |
| `tests/draw-floor-plan.test.ts` | Picture size and scale, the room-name rule (once or none), kind fills. |
| `tests/palette.test.ts` | New colours: kind fills and `kindPairs` contrast at 4.5 to 1 and 3 to 1. `tests/compare-with-city-run.test.ts` stays as it is and must pass. |
| `tests/test-probe.test.ts` | The `camera` key and the camera-copy test are removed; the key list becomes position, destination, routeLength, steps, rerouteCount. |
| `tests/position-step.test.ts`, `tests/position-step.property.test.ts`, `tests/game-moving.test.ts`, `tests/distance-left.property.test.ts`, `tests/moving-page.test.ts` | Step length, branch tolerance and coordinates in metres. The properties stay universal; only sizes and constants move. |
| `tests/arrival.test.ts`, `tests/guidance-page.test.ts`, `tests/step-builder.test.ts`, `tests/step-builder.property.test.ts` | The arrival Step wording ("is on your left", "is on your right" or "is ahead"), the first guidance line without a turn, and metre distances. |
| `tests/accessibility.test.ts`, `tests/page-shell.test.ts`, `tests/choosing-page.test.ts` | One intro line, the About_Details element, the new column order, the Chooser list height, the Kind_Legend. |
| `tests/floor-view-resize.test.ts`, `tests/errors.test.ts` | No View_Note while the canvas waits for a size, notes cleared on draw. |
| `e2e/touch.spec.ts` | Tap coordinates are worked out from the layout and the fit rules; both change with the new layout and page layout, and the comment about the probe camera changes. |
| `e2e/load.spec.ts`, `e2e/chooser.spec.ts`, `e2e/moving.spec.ts`, `e2e/link.spec.ts`, `e2e/health.spec.ts`, `e2e/frame-time.spec.ts` | Only where they use room ids, coordinates, distances in text, or selectors of the old layout (for example the walk of the first stretch in `frame-time.spec.ts`); `health.spec.ts` gains the View_Note checks. |

If a test not listed here fails, the implementer treats it as a possible real fault and reports it
before changing it.

### Template_Notes update after the review round

The review round answers the three gaps of lessons 2, 3 and 7 (late kit gap, repairs after the look,
the dead probe field) in the application only: F5 and F6 by the layout and the geometry test (F5 only
as far as the test shows), F9 by the heading from the route, and the probe camera by removing the
field. The proposals to the kit maintainer stand unchanged.

## Template feedback

### Template_Notes

This section was written after the build (task 8.1) from the git log on `wip/build`, the logs in
`apps/room-finder/docs/` (`kit-defects.md`, `hook-log.md`, `early-look.md`, `engine-support.md`) and the
checks run during the build. Each lesson that City_Run's `design.md` listed as still short is answered
in turn (Requirement 15.8): did the template help, what Room_Finder did, and whether the template
still lacks it. No template file under `kit/.kiro/templates/` was changed (Requirement 15.9); every
"Still lacks it" is a proposal for the kit maintainer.

1. **The six-task count.** *Helped?* No. The template's test still asserts exactly six top-level
   tasks. Room_Finder's `tasks.md` has 8 top-level groups and about 54 task lines, far above six, so
   the template's skeleton was used only as a checklist of content. The count was not a small overrun:
   most task lines are sub-tasks that the commit rules force (code and its tests in one commit, one
   commit per logical change). *What Room_Finder did:* gave goal and result, build and hosting, error
   handling, the hook check and the early look a task each (Requirement 15.7). *Still lacks it:* yes.
   Proposal: replace the exact count with a list of named parts the tasks must cover, with no upper
   limit, and say plainly that a real application will have tens of task lines.
2. **No slot for a kit change found during a build.** *Helped?* No. *What Room_Finder did:* task 1.4
   (decide reported Kit_Defects) and task 1.5 (planned kit change KE1). Outcome: no Kit_Defect was
   found (`docs/kit-defects.md`, task 1.4 "not needed"). KE1 (`f993199 Engine: export turn helpers`)
   was a missing feature that the spec planned in advance, not a defect. One real gap showed up that
   no task covered: the test probe's `camera` is always `null` because `FullMapHandle` has no camera
   getter, so Requirement 13.11 is only partly met (see lesson 7). That is a missing kit feature
   found late, and it is reported here, not fixed. *Still lacks it:* yes. Proposal: a task "0. Kit
   changes" with a planned list (each its own commit with doc line and test), a defect triage with a
   "not needed" outcome, and a third line for "kit features found missing late", so such a gap gets
   a decision instead of being left in a probe field.
3. **No early real-browser look.** *Helped?* No. *What Room_Finder did:* task 4.8 looked at the first
   build that drew the floor plan, in real Chromium at 1280 by 800 and 375 by 667 (`docs/early-look.md`).
   It was worth it. It found a blank canvas on open (no position fed yet), room names shown twice and
   clipped, a hidden-then-shown error banner that stayed on screen, a wrong unit ("460 m" on a clinic
   floor), rooms sitting on corridor lines, label overlaps and a doubtful start heading. *Outcome,
   said plainly:* `tasks.md` had no tasks for layout fixes. Only the app-code findings (F1, F2, F4, F7,
   F8) were fixed, inside tasks 5.x and 6.4. Three stay open: F5 (label overlaps, still dropped labels at
   375), F6 (rooms on corridor lines) and F9 (start heading, so the first line can say "Turn left").
   F5 and F6 need changes to the Layout_Data, the picture and the map together, and tasks 3.1 and 3.3
   were already finished. The look found the problems but the plan had nowhere to put the repair.
   *Still lacks it:* yes, and the look is now only half of the lesson. Proposal: after the Views
   task, an early-look task plus a reserved, initially empty "fixes from the look" task (layout, art,
   spacing, with the rule that its findings are turned into tasks or listed as open at once), and a
   note that data and picture tasks finished earlier may need reopening.
4. **Nothing on views mounted in hidden or zero-size areas.** *Helped?* No. *What Room_Finder did:* the
   early look found the failure (F2): a size-0 resize was treated as a fatal start error and the banner
   stayed after the view recovered. It was fixed in 6.4 (the floor view skips resize while the
   container has no size and clears its own message). Task 7.3 then checked it in a real browser and
   the check passed: after `display: none` and show again, the canvas has a non-zero size and more
   than 500 painted pixels at both sizes (`e2e/health.spec.ts`). The kit view itself handled the
   zero-size canvas; the app wrapper around it did not. *Still lacks it:* yes. Proposal: one line in
   the Views task saying that the application's own resize and error handling must survive a
   container that is hidden and shown, and that a real-browser check covers it.
5. **Nothing on slow property tests.** *Helped?* No, but this lesson did not bite. Room_Finder kept
   generated sizes small from the start, and every property test ran well under 1 s when run alone.
   The template gave no help and none was needed here. *Still lacks it:* yes. Proposal: a line in the
   Checks section, "keep generated sizes small; time each property test alone", as a cheap habit. It
   was not proved useful by this build, only not harmful.
6. **The hook scope (`kit/` workspace folder).** *Helped?* Partly: `kit/README.md` already says the
   Kit_Hooks fire only when `kit/` is the workspace folder, and `kit/README.md` gives a by-hand
   command. *What happened:* the repository root was the workspace folder, so neither Kit_Hook fired
   (`docs/hook-log.md`, task 3.6, 2026-11-27). Both were run by hand and passed (`check-map-file` loaded
   the map; `kit-tests-after-task` reported two checks passed). So the hooks were not tested as hooks
   at all. The kit tests only ran because a person ran them. *Still lacks it:* yes. Proposal: the
   template's hook sub-task states the scope in one line, and says that when the application is built
   inside the kit's repository the hook check can only be a by-hand run and must be reported as such.
7. **Nothing on a test-only probe.** *Helped?* No. *What Room_Finder did:* `src/test-probe.ts` follows
   City_Run's `?test` convention with the shape set in Requirement 13.11, and the browser checks use it.
   One field is dead: `camera` is always `null`, because the engine's `FullMapHandle` has no camera
   getter and the app has nothing to read. Requirement 13.11 is therefore only partly met. No
   requirement text was changed; the gap is recorded here and in the checkpoint report. *Still lacks
   it:* yes. Proposal: a short note in the Checks section describing the `?test` convention, what a
   probe may expose, and a step "check that each probe field can be filled from the kit's public API
   before promising it in the requirements".

### Other template gaps seen in this build

- **No slot for layout or art fixes** after the early look (see lesson 3). This is the main gap.
- **Sub-task grouping against status tracking.** The commit rules allow closely related sub-tasks of
  one parent in one commit and want status marks committed only at checkpoints. The template says
  nothing about how that fits with per-task status marks, so `tasks.md` shows many tasks that
  finish in one commit and status edits are left uncommitted between checkpoints. Proposal: say in
  the template that a commit may close several sub-tasks, name the checkpoint at which status marks are
  committed, and write each task's "Commit:" line so a shared commit can be stated.
- **Same-commit pairs are written into tasks by hand** (for example 5.1 with 5.2). The template could
  offer a wording for "this task and the next share one commit".
- **A task whose finished work later needs a fix** (3.1, 3.3 after the look) has no wording for
  reopening or amending; the build left the problem open instead.

Requirements and tasks were checked against this and not amended: the open findings (F5, F6, F9) and
the camera gap are recorded in this section and in `docs/early-look.md`, and a tasks amendment would
have to add layout tasks that are not part of this block's scope.

## Look round (task group 10, 2026-12-04)

A look at the live page at 1280 by 800 and at 375 by 812 found that the page works and reads as
unfinished: about twenty buttons, every room row and every action, share one solid dark green
style; the guidance line is one plain line between rows of buttons; on a phone a picked route
shows no words on the first screen, because the guidance line is far below the lists; and the
heading, a three-line intro and three stacked example links push the floor plan 345 pixels down
a phone. No requirement changes. The rules that stay as they are: five-row lists (17.7), real
real buttons (11.2), 48 pixel targets on touch, the reading order and the tab order (the DOM
order), state never by colour alone, one palette file (9.1), a look unlike City Run (9.5).

- **Three button levels.** Solid (the palette's `button` fill, white text): only "Walk the
  route". Outlined (panel fill, 1.5 pixel `button` border, `button` colour text): the step
  buttons, "Move me here", the two view buttons, "Copy link", "Pick another room". Quiet
  (underlined text): "Clear route". A pressed toggle keeps bold and underline.
- **List rows.** Panel fill, page text colour, a hairline between rows. The chosen row has a
  5 pixel bar in the route colour, a tinted fill, bold text and a tick drawn by the style sheet;
  `aria-pressed` still carries the state.
- **The thread.** A bar in the route colour (`palette.page.thread`, the value of the route line)
  marks what is live: the chosen row and the route card.
- **Route card.** The guidance line, the status line (`#live-region`, moved here from the end of
  `main`), the walk button and the Step_List read as one panel. `#guidance` holds two spans, the
  next instruction (large, bold) and the distance left (muted, on its own line); the text of the
  element is the same sentence as before. In one column the head of the card (guidance, status
  line, walk button) is `position: sticky; bottom: 0`, so it stays at the bottom of the window
  until the visitor scrolls to its place. With no route the walk button is marked
  `aria-disabled="true"` (it stays focusable and still answers with the no-route line). On
  arrival the walk button is hidden and the card carries `data-arrived`.
- **Phone header.** Smaller intro text, the example routes as pills in one row that scrolls
  sideways inside itself, "About this guide" on the heading row from 900 pixels, and on a coarse
  pointer a legend without its title line and with 12 pixel squares.
- **New palette values**, each with its contrast pair in `palette.ts`: `thread`, `hairline`
  (decoration only), `rowTint`.
- **Link back.** The header carries one link to the landing page, `../`, with its text from the
  Voice_Layer. The test that forbade a link out of the folder changes, with the reason in the
  task.
- **No CSS motion.** No transition and no animation; only the map moves.

Limits, named: the tick of the chosen row is drawn by the style sheet and is not text of the
page (the pressed state is). Touch was tried in an emulated phone only.

## Redesign round (task group 11, 2026-12-04)

The owner asked for a redesign of how the pages look: the page round the maps, not the maps. The
look is written down once for the four pages in `docs/look.md`. This section says how Room Finder
takes it. No requirement changes; the floor plan, its fills, the route line and the markers are
drawn as before, and no value of the palette file changes, so the page is as unlike City Run as
it was (9.5, 23.7). It adds to the look round (task group 10) and replaces none of its rules:
three button levels with "Walk the route" the one solid button, light list rows with a marked
chosen row, the thread, the route card and its sticky head on one column, the phone header, the
link back, no CSS motion.

Rules that hold it: a light page with dark text and a flat floor plan (9.4), no font file and no
picture but the floor plan (9.3), every colour from the palette file (9.1, 9.2) with its pair
checked (10.1, 10.2), state never by colour alone (10.3), real controls (11.2), a focus outline
on every control and the tab order equal to the reading order (11.3), 48 pixel targets on touch
(11.7), no sideways scroll at 375 (11.6, 17.8), two columns from 900 pixels with the plan kept in
view (17.1, 17.2), the controls under the Step_List (17.3), the plan first on a phone (17.4),
five-row lists (17.7), the legend next to the plan (23.3).

- **Type.** The heading of the page, the next instruction of the route card and the name of the
  site in the link back are set in a serif of the system ("Iowan Old Style", "Palatino
  Linotype", Palatino, "Book Antiqua", Georgia, serif). Labels are small spaced capitals: the
  label of a field, the title of the example routes, the title of the legend.
- **Header.** From 900 pixels the header ends in a thin line. The link back carries the mark of
  the site (a small turned card with the route colour along its foot), drawn by the style sheet.
- **The plan is a sheet.** A line round the floor plan, drawn outside its box so the box keeps
  the shape of the floor (the 4 to 3 of 6.x and the box rule of the layout checks); from 900
  pixels the line is double.
- **Plates.** The two Choosers share one plate (panel fill, a thin line, round corners); the
  position controls and the Route_Link field have one each, under the Step_List as before.
- **Steps.** The Step_List is drawn as numbered rings on a line, a thread from the first step to
  the last. The ring of the Step in use is filled in the route colour; a walked Step has a quiet
  ring. The numbers are drawn by a CSS counter, so the list has no markers of its own and says
  that it is a list (`role="list"` on the `ol`). The words of the mark ("(now)") still come from
  the page.
- **Step buttons.** The four are laid out two by two (forward, back; left, right), which is the
  order of the page, so reading order and tab order agree (11.3).
- **Motion.** None, as before.

Limits, named: the rings of the steps are drawn by the style sheet and are not text of the page
(the list keeps its items and its order). The look was tried in Chromium at 1440 by 900, 1280 by
800 and 375 by 812 (touch emulated), not on a phone in the hand and not with a screen reader.

## Night dispatch (task group 12, 2026-12-04)

The owner saw the look of the "Redesign round" section above running and did not accept it, was
shown three new directions and chose the one named "Night dispatch". `docs/look.md` is
rewritten for it; Room Finder is "the same room with the lights on". This section replaces the
type, the page colours and the edges of the "Redesign round" section. Its layout stays (the
plates, the steps as numbered rings, the step buttons two by two, the labels in capitals).
No requirement changes. `index.html`, the words and every module are as they were. No colour
of the floor plan changes: `palette.colors`, `lineStyles` and `kindFills` are not touched.

- **Fonts (9.3, owner decision 1 of `requirements.md`).** The owner was asked whether Room
  Finder may load the two font files of the landing page and said no: "No, system fonts". The
  style sheet has one `font-family`, the system stack, no `@font-face` rule and no `url(`. The
  heading, the next instruction and the name of the site are set at weight 800 with a little
  negative letter spacing, to read as one family with the landing page.
- **Page colours, `palette.page` only (9.1, 9.2, 9.5).** A cool white page `#f3f5f8`, panel
  `#ffffff`, new `raised` `#eef1f6` (a plain button), text `#10151c`, quiet `#4b5766`; the
  accent `button` is indigo `#3730c9` with white text; `thread`, the bar of what is live or
  chosen, is the same indigo (it was the route green; the route line on the plan keeps its
  green); new `line` `#5d6a7a`, the edge of a plain button and of the plan (3 to 1 on page,
  panel and raised); decoration: `hairline` `#d2d9e2`, new `shadow` `#10151c1f`; `rowTint`
  `#ecebfd`. The page stays unlike City Run: light against dark, indigo against lime, and the
  four comparisons of `tests/compare-with-city-run.test.ts` hold unchanged.
- **Depth.** The plates (the Choosers, the controls under the steps, the link box) keep their
  hairline and get a soft shadow. The floor plan has one line in `--page-line` round it, drawn
  outside its box, and a shadow; the double line from 900 px is gone. The box of the plan, its
  shape and its fill are as they were.
- **Buttons.** Plain: the second surface, the text colour, a one-pixel line, radius 8; under
  the pointer the row tint and a 3 px bar along its foot. Solid (Walk the route only): indigo
  with white text and a shadow. Quiet (Clear route): underlined text in the accent colour.
- **Mark and icon.** An indigo tile with a white turn on it, drawn by two gradients in
  `#home-link::before`; the page icon shows the same.
- **Tests that change, and why.** All in `tests/look.test.ts`: the plain button is checked for
  the new surface, text and line tokens, and gains contrast checks; the test that tied
  `page.thread` to the route line colour ties it to the accent, pins the route line colour of
  the plan and checks 3 to 1 on three grounds; the serif test becomes a test of the system
  stack and the heavy names; the double line test becomes a test of the one line and the
  shadow; the turned card test becomes the tile test. No browser check changes.

## The page colours of City Run (task group 13, 2026-12-04)

The owner chose a light look for the landing page and City Run, then said "make room finder
match the same look" and, asked how far, "Fully identical, green". Criteria 9.5, 19.7 and 12.6
and the glossary line of the Compare_Test are reworded with the owner's approval (owner
decisions 2 to 4). This section replaces the page colours of the "Night dispatch" section
above; its type, its plates, its buttons and its layout stay.

- **Page colours, `palette.page` only.** Each takes the value of its counterpart in the `hud`
  object of City Run: `page` `#f4f6f9`, `panel` `#ffffff`, `raised` `#eef1f6`, `text`
  `#0d1912`, `textMuted` `#47564d`, `button` and `thread` the green `#12752b` (City Run's
  `accent`) with `buttonText` `#ffffff`, `line` `#5d6a7a`, `hairline` `#d2d9e2`, `focusRing`
  `#1d4ed8`, the error pair, `shadow` `#10151c38`, and new `glow` `#12752b47`. `rowTint`, which
  City Run has no counterpart for, is a pale green `#e6f3ea`.
- **The plan keeps its own colours (9.5, 19.7).** `palette.colors`, `lineStyles` and
  `kindFills` are not touched: the route line stays `#00695c`, the corridors white, the ground
  and the label text as they were.
- **Style sheet.** Two rules follow City Run: the solid button (Walk the route) has the glow
  of City Run's solid buttons in place of a shadow, and the mark of the site is drawn as City
  Run draws it (the same two bars, with the glow). The page icon is City Run's.
- **Fonts (9.3).** Unchanged: the system stack only.
- **Still a different kind of page (9.4).** A flat, north-up plan beside lists and steps, no
  car, no timer, no score, no tilted view.
- **Compare_Test.** The two tests that asked for another page background and another text
  colour are replaced by a test that fifteen page colours equal their City Run counterparts
  and a test that the accent is City Run's. The tests that the route line, the label text of
  the plan and the corridor differ stay, and gain the route line outline, the ground, and a
  check that the route line is not the accent of the page. The voice test is not touched. The
  comment at its top has the wording of the new 12.6.
- **Leftover words.** A test name and five comments of `tests/look.test.ts` said "Night
  dispatch"; they now say what is true.

## Not done

- No second floor, no floor choice, no stairs or lift.
- No sound, no saved visit history.
- No maker-made map for this block: `clinic.map.json` is written by `scripts/make-map.ts` from
  hand-written Layout_Data, and the Floor_Plan_Picture is traced over that same data by
  `scripts/draw-floor-plan.ts` — redone in the maker once it exists, per Requirement 1.11.
- No promotion of the point-in-polygon helper or of `signedAngleDifference` to the engine in this
  block; recorded above as possible future needs, not defects. (`classifyTurn` and `headingOfSegment`
  are exported by the planned kit change KE1, task 1.5, so they are not on this list.)

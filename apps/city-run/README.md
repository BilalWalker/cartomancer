# City Run

City Run is a small driving game built on the Cartomancer kit. It is application 1 of 2. You drive a car around an invented place. The game gives you a destination, the kit's guidance shows the way, and arriving ends the run with a time, a distance and a score. If you take another street, a new route appears.

There are five maps, chosen in the Area list beside the Map button or with `?map=<id>` in the address:

| Id | Map |
| --- | --- |
| `town` | Island town: a bent grid of named streets on an island. The map shown when the address names none. |
| `harbour` | Harbour city: a dense centre, suburbs with pitched roofs, a coast highway, a marina and a causeway island. |
| `twin` | Twin Shores: two shores joined by a long raised bridge, with an interchange where one highway passes over another. |
| `country` | Highmoor valley: a river valley with villages, hills, woods, fields, a lake and trails. |
| `kingsmere` | Kingsmere: a dense city of about 5,500 buildings from the kit's generators (grid quarters at their own angles, a round district, every block cut into lots). |

Every map is invented. There is no real-world map data, no server and no network request at run time.

On the four newer maps the raised buildings, the standing trees and the hills are drawn with WebGL where the graphics card can be used, and everything else on the 2D canvas. Without one the same views draw in 2D, with trees flat and no hills. The island town, whose buildings have window rows and roof rims, is always drawn in 2D.

## Run it

Needs Node 22.6 or newer. In this folder:

```
npm install
npm run dev
```

Open http://localhost:5174/. Add `?seed=N` (for example `?seed=3`) to fix the order of the runs, so the same number gives the same runs.

## Build

```
npm run build
```

This writes static files to `dist/`. The paths are relative, so the folder can be hosted anywhere.

## Test

- `npm test` runs the default suite.
- `npm run typecheck` checks the types.
- `npm run test:e2e` runs the Playwright checks in Chromium. Run `npx playwright install chromium` once before the first time.
- `npm run make-map` writes the map file again (see below).
- `npm run route-time` measures route time on a generated map. Run it to get the numbers; they are not stated here.

## Speed

Measured in headless Chromium 159 at device pixel ratio 1, on an i9-12950HX with Node 24. Single runs; differences of a few tenths of a millisecond are noise. Draw time is the time to issue the drawing commands, measured around a wrapped 2D context; it does not include the browser's own rasterising. No threshold was changed.

Before is the state before the city-buildings change; after is this commit.

| Measure | Before | After |
|---------|--------|-------|
| Route time, 5,000-road map, median / 95th percentile | 6.14 / 9.67 ms | 6.19 / 10.72 ms |
| Minimap draw, 5,000 roads, median | 0.70 ms | 0.30 ms |
| Full map draw (fit), 5,000 roads, median | 3.20 ms | 1.60 ms |
| Tilted view draw, 5,000 roads, no buildings, median | 1.10 ms | 0.40 ms |
| City Run frame interval, real city map, desktop / phone, median | 16.7 / 16.7 ms | 16.7 / 16.7 ms |

The same 5,000-road map with 4,802 raised blocks added (a throwaway test page, not part of the repository), 600 frames per view:

| View | Draw median / 95th percentile | Frame interval median |
|------|-------------------------------|-----------------------|
| Minimap, flat | 0.9 / 1.2 ms | 16.7 ms |
| Full map, flat, fit | 2.8 / 3.1 ms | 16.7 ms |
| Full map, tilted, detail off, fit | 2.9 / 3.3 ms | 16.7 ms |
| Full map, tilted, detail on, fit | 2.9 / 3.2 ms | 16.7 ms |
| Tilted view, detail off | 4.8 / 5.5 ms | 16.7 ms |
| Tilted view, detail on | 12.7 / 15.2 ms | 33.3 ms |

Detail on means window rows, roof rim and shadow. On a map with this many blocks, detail on makes the tilted view about 2.6 times slower to draw and the frame interval doubles to 33 ms in headless Chromium. The real city map has far fewer blocks in view, and City Run keeps 16.7 ms there. The full map figures are for the cached layers at fit zoom, where blocks are only a few pixels wide.

`npm run route-time` measures route time on the city map itself.

With a graphics card: Chrome on an Apple M4, a 1400 by 860 window at device pixel ratio 2, ten seconds of autopilot driving on each of the five maps. The frame interval was 16.7 ms median and at most 17.7 ms at the 95th percentile on every map, also on Kingsmere. Dragging the tilted map of the whole city: 16.7 ms median on every map; the 95th percentile was 17.7 ms or less on four maps and 50 ms on Kingsmere.

## Controls

Keyboard:

- Arrow keys or W A S D: steer and drive.
- Space: brake.
- M: open the map. Escape: close it.
- In the map: F shows the whole city or follows the car again, V looks from straight above (the shadows of the buildings tell their heights) and back, Q and E turn the camera, Page Up and Page Down tilt it. Drag pans, the wheel zooms, and a drag with the right button turns and tilts. Each of these also has a button under the map.
- Enter: start the next run.

Touch (phone): Left and Right buttons on the left of the screen, Gas and Brake on the right, and a Map button.

## The `?test` query

With `?test` in the address (for example `?test&seed=1`), the page sets `window.__cityRun`. It is for the browser checks only and is not set without the query. It offers `getState()` (a plain snapshot of the run), `setAutopilot(on)` (drive along the route), `nudgeOffRoute()` (move the car to a street off the route) and `getPlaces()` (every place on the map). The code is in `src/test-probe.ts`.

## How the map was made

The maps were not made in the maker. A script writes all five: run `npm run make-map`. The island town, `maps/city.map.json`, comes from the layout in `src/city-layout.ts`. The other four come from plans in `src/maps/` (for example `src/maps/harbour-plan.ts`): a plan holds streets as a few points each, districts as a few numbers, coasts, woods and landmarks, and the kit's generators make the roads, the junctions and the buildings from it. The colours are in `src/palette.ts`. The files in `maps/` are generated. Edit the layout or the plan, not the JSON, and run `make-map` again.

## Look and voice

The look is plain shapes. One palette file, `src/palette.ts`, holds every colour. There are no pictures, so art can be swapped in later. The player is the kit's drawn "vehicle" marker.

`src/voice.ts` holds every sentence the player reads.

## Changes this app made to the kit

The engine does not know about cars, so what the app needed went into the kit for every application:

- K1: `getRerouteCount()` on the engine, a count of how many times the route was replaced.
- K2: the `playerMarker` option with the value `"vehicle"` on the views.
- K3: a view mounted on a canvas of zero size waits and starts drawing when the size becomes usable.
- K4: guidance sentences start with a capital letter, and there is a `distanceUnitLabel` option.

## Kit hooks

The kit has two hooks (`kit/.kiro/hooks/`). They did not fire for this app. Kiro loads the hooks of the workspace folder, and they fire when `kit/` is the workspace folder. Run by hand from `kit/`, both pass. The details are in `docs/hook-log.md`. How to run them by hand is in `kit/README.md`.

## Template notes

The app was built from the kit's spec template, `kit/.kiro/templates/new-application`. What helped and what fell short is in the "Template feedback" section of `.kiro/specs/city-run/design.md`.

## Not done

- No sound.
- No saved scores.
- No car picture; the car is a drawn marker.
- The maps are not made in the maker.

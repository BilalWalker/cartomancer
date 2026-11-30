# City Run

City Run is a small driving game built on the Cartomancer kit. It is application 1 of 2. You drive a car around an invented town. The game gives you a destination, the kit's guidance shows the way, and arriving ends the run with a time, a distance and a score. If you take another street, a new route appears.

The town is invented. There is no real-world map data, no server and no network request at run time.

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

## Controls

Keyboard:

- Arrow keys or W A S D: steer and drive.
- Space: brake.
- M: open the map. Escape: close it.
- Enter: start the next run.

Touch (phone): Left and Right buttons on the left of the screen, Gas and Brake on the right, and a Map button.

## The `?test` query

With `?test` in the address (for example `?test&seed=1`), the page sets `window.__cityRun`. It is for the browser checks only and is not set without the query. It offers `getState()` (a plain snapshot of the run), `setAutopilot(on)` (drive along the route), `nudgeOffRoute()` (move the car to a street off the route) and `getPlaces()` (every place on the map). The code is in `src/test-probe.ts`.

## How the map was made

The map was not made in the maker, which does not exist yet. A script writes it from the layout in `src/city-layout.ts` and the colours in `src/palette.ts`: run `npm run make-map`. The file `maps/city.map.json` is generated. Edit the layout, not the JSON, and run `make-map` again.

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
- The map is not made in the maker.

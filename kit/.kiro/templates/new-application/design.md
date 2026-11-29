# Design: <FILL IN: application name>

## Overview

<FILL IN: one paragraph on how the application is put together.> The application creates one `Engine`, uses it through its public API only, and does not change the engine.

## Glossary

- **Engine**: the kit's map engine, used through its public API only.
- **Map file**: the JSON file that holds one whole map.
- **Route**: the chain of usable roads from the player to the destination.
- **Goal**: what the player has to do to finish.
- **Timer**: time used or left, computed from time values passed in.
- **Score**: the number computed from the goal and the timer.
- **Result**: the final outcome shown when the goal ends.
- **Palette file**: the one file that holds the application's colours.
- <FILL IN: words that are specific to this application.>

## Map

- File: <FILL IN: path of the map file and how it was made (maker, script, by hand).>
- Load: `loadMap` with the file text. A failed load keeps the previous map and gives a plain message.
- Style: the map style lives inside the map file. The palette file feeds a map builder (a script or function) that writes the colours into the style; the views read the style from the loaded map.
- <FILL IN: places and categories the application uses.>

## Player movement

- <FILL IN: how input becomes a position: speed, turning, collision with blocked areas.>
- Each frame the application calls `feedPosition` with x, y, heading and a timestamp.

## Destination choice

- <FILL IN: how the player picks a destination.>
- `setDestination` takes `{ placeId }` or `{ point }`. The result can be a route, a no-way result or an error; each is shown in plain words.

## Goal and result

- Goal: <FILL IN: how the goal is represented and checked, for example arrival reported by the engine.>
- Timer: <FILL IN: counting up or down, the limit, and when it starts and stops.>
- Score: <FILL IN: the formula, as a pure function of the goal state and the timer.>
- Result: <FILL IN: the result states and the plain words shown for each.>
- Time: the logic reads no system clock. Time is passed in as a value (a timestamp or a time step) from the one place that owns the frame loop, so tests can pass any time they like.

## Guidance display

- <FILL IN: where guidance is shown and its form.>
- Source: `getGuidance` for data, `getGuidanceSentence` for words. Views also take `onGuidance` and `liveRegion` for announcements.

## Views

- <FILL IN: which of `mountMinimap`, `mountFullMap`, `mountTiltedView` are used, on which canvas, with which options.>
- Palette: <FILL IN: palette file and how it is passed to the map style.>
- `onNotice` shows engine notices to the player.

## Checks

- Kit tests: `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`. `<ENGINE_DIR>` is the path from the folder where you run the command to the kit's engine folder, for example kit/engine.
- Time test: a test that reads every logic file and fails when one uses the system clock.
- <FILL IN: the application's unit and property tests.>
- <FILL IN: browser checks, keyboard use, 375 px width, contrast.>

## Build and hosting

- The build writes static files only. The build uses relative paths, so the folder can be placed anywhere on a host.
- After load there are no network requests: the map file and pictures are bundled. A browser check counts requests.
- <FILL IN: the build command, the output folder and how to preview it.>

## Error handling

- Map load failure: show the plain message, keep the previous map if there was one, never show a half-loaded map.
- View failure: a message in plain words; the other views keep working.
- No way to the destination: say so, draw no route.
- <FILL IN: other failures and the words shown.>

## Small screen and keyboard use

- Layout works at 375 px width with no horizontal scrolling.
- Touch controls are at least 44 px; every action has a keyboard way, a visible focus mark and a sensible tab order.
- <FILL IN: the keys, the focus handling and how the keys are explained on the page.>

## Not done

<FILL IN: what the application leaves out on purpose.>

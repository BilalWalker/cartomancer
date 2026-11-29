# Design: <FILL IN: application name>

## Overview

<FILL IN: one paragraph on how the application is put together.> The application creates one `Engine`, uses it through its public API only, and does not change the engine.

## Map

- File: <FILL IN: path of the map file and how it was made (maker, script, by hand).>
- Load: `loadMap` with the file text. A failed load keeps the previous map and gives a plain message.
- <FILL IN: places and categories the application uses.>

## Player movement

- <FILL IN: how input becomes a position: speed, turning, collision with blocked areas.>
- Each frame the application calls `feedPosition` with x, y, heading and a timestamp.

## Destination choice

- <FILL IN: how the player picks a destination.>
- `setDestination` takes `{ placeId }` or `{ point }`. The result can be a route, a no-way result or an error; each is shown in plain words.

## Guidance display

- <FILL IN: where guidance is shown and its form.>
- Source: `getGuidance` for data, `getGuidanceSentence` for words. Views also take `onGuidance` and `liveRegion` for announcements.

## Views

- <FILL IN: which of `mountMinimap`, `mountFullMap`, `mountTiltedView` are used, on which canvas, with which options.>
- Palette: <FILL IN: palette file and how it is passed to the map style.>
- `onNotice` shows engine notices to the player.

## Checks

- Kit tests: `npm --prefix engine run test` and `npm run test:kit`.
- <FILL IN: the application's unit and property tests.>
- <FILL IN: browser checks, keyboard use, 375 px width, contrast.>

## Not done

<FILL IN: what the application leaves out on purpose.>

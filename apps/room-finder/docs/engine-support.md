# Engine support for indoor use

The seven points from `design.md` ("Engine support for indoor use"). Each is
marked by what a Room Finder test showed. Anything "not confirmed" goes to
task 1.4 (Kit_Defect decision) and is reported; no kit file is changed here.

| # | Point | Status | Test |
| --- | --- | --- | --- |
| 1 | `RoadKind` includes `"corridor"`; style key `road.corridor` is written into the map style. | confirmed | `tests/engine-support.test.ts`, "point 1" |
| 2 | Places have `id`, `name`, `category`, `x`, `y`; `setDestination({ placeId })` and `setDestination({ point })` work. Every Room is reachable from `entrance` (Property 2, example check on the shipped map). | confirmed | `tests/engine-support.test.ts`, "point 2" |
| 3 | A wall crossing a corridor leaves it out (`getBlockedRoads()` lists `c-e-se`), the route goes around it, and an unreachable Room gives a `NoWayResult` with reason `separate-parts` and a plain message. | confirmed | `tests/engine-support.test.ts`, "point 3" |
| 4 | `backgroundPicture` drawn only with an `images` lookup; a missing picture gives a notice, not an error. | confirmed | `tests/engine-support.test.ts`, "point 4": the kit's `drawBackgroundPicture` gives one notice naming `clinic-floor-plan` for a missing entry; a decode failure shows `pictureMissing()`, the mount still happens with no picture entry, and the route still works. |
| 5 | `mountFullMap` options: pan/zoom/fit, `onSelect`, keyboard, `liveRegion`, `playerMarker: "arrow"`. | confirmed for the mount options (fake `mountFullMap`: picture decoded first, one mount, `playerMarker: "arrow"`, `liveRegion`, `onNotice`, `images`, `onSelect`, `fit()` after mount, `resize()` from the watcher; a `ViewError` shows `viewError`). Keyboard and touch selection on the real canvas: confirmed by the browser checks of group 7 (`e2e/chooser.spec.ts`, `e2e/touch.spec.ts`). | `tests/engine-support.test.ts`, "point 5" |
| 6 | Guidance, `distanceUnitLabel`, `arrivalRadius`, `getRerouteCount()`. | confirmed on the clinic map: `getGuidance()` is inactive without a destination and gives distance left and `arrived`; the sentence carries the unit label; `arrivalRadius` 10 by default and settable; one reroute after the delay, none while on the route, 0 after a new destination. Display tests follow in 5.13 and 6.1. | `tests/engine-support.test.ts`, "point 6" |
| 7 | A view on a zero-size canvas returns a handle and draws once sized. | confirmed in a real Chromium window: after `#map-container` is set to `display: none` and then shown again, the canvas has a non-zero size and more than 500 painted pixels (pixels that differ from the most common colour), at 1280 by 800 and at 375 by 667; a page loaded with the area hidden and then shown also draws. | `e2e/health.spec.ts`, "Full_Map is not blank ..." (browser check, `npm run test:e2e`) |

## Not confirmed, sent to task 1.4

Nothing so far.

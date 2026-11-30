# Engine support for indoor use

The seven points from `design.md` ("Engine support for indoor use"). Each is
marked by what a Room Finder test showed. Anything "not confirmed" goes to
task 1.4 (Kit_Defect decision) and is reported; no kit file is changed here.

| # | Point | Status | Test |
| --- | --- | --- | --- |
| 1 | `RoadKind` includes `"corridor"`; style key `road.corridor` is written into the map style. | confirmed | `tests/engine-support.test.ts`, "point 1" |
| 2 | Places have `id`, `name`, `category`, `x`, `y`; `setDestination({ placeId })` and `setDestination({ point })` work. Every Room is reachable from `entrance` (Property 2, example check on the shipped map). | confirmed | `tests/engine-support.test.ts`, "point 2" |
| 3 | A wall crossing a corridor leaves it out (`getBlockedRoads()` lists `c-e-se`), the route goes around it, and an unreachable Room gives a `NoWayResult` with reason `separate-parts` and a plain message. | confirmed | `tests/engine-support.test.ts`, "point 3" |
| 4 | `backgroundPicture` drawn only with an `images` lookup; a missing picture gives a notice, not an error. | not yet checked | task 4.5 and 4.6 |
| 5 | `mountFullMap` options: pan/zoom/fit, `onSelect`, keyboard, `liveRegion`, `playerMarker: "arrow"`. | not yet checked | task 4.6 and group 7 |
| 6 | Guidance, `distanceUnitLabel`, `arrivalRadius`, `getRerouteCount()`. | not yet checked | tasks 4.6, 5.13, 6.1 |
| 7 | A view on a zero-size canvas returns a handle and draws once sized. | not yet checked | task 7.3 |

## Not confirmed, sent to task 1.4

Nothing so far.

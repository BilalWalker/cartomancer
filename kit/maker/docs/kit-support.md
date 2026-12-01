# Kit support log

What the map maker relies on from the kit, checked one point at a time. Points K1 to K3 are checked by Node tests in `tests/kit-support.test.ts`. The others wait for a browser check or for another task. The design section "Kit support for the maker" lists the points.

| # | The maker relies on | State | Confirmed by |
| --- | --- | --- | --- |
| K1 | `loadMap` returns every format error, not only the first, and a blocked-road notice for each left-out Road | confirmed | `tests/kit-support.test.ts`, group K1 |
| K2 | `getMap()` after loading `city.map.json` and `clinic.map.json` holds the same file fields as the files | confirmed | `tests/kit-support.test.ts`, group K2 |
| K3 | `setDestination({ placeId })` after `feedPosition` gives a `Route` or a `NoWayResult` with a message, also off any road | confirmed | `tests/kit-support.test.ts`, group K3 |
| K4 | `drawBelowGroup` and `drawAboveGroup` draw every layer with a camera the maker owns | confirmed in Node (calls); pixels confirmed in Chromium | `tests/editor-view.test.ts` (recording surface); `e2e/stage1.spec.ts` (task 2.7): road fill pixels after drawing with mouse and touch, and red blocked-road pixels (`#b3261e`) for a road through a wall |
| K5 | `mountFullMap`, `destroy()`, then `mountFullMap` again on the same canvas | pending browser check | task 10.3 (stage 3) |
| K6 | `onSelect` receives the click, and the click has already set the destination | pending browser check | task 10.3 (stage 3) |
| K7 | a hidden or zero-size canvas waits without error and draws when shown | pending browser check | tasks 8.1 and 10.3 |
| K8 | `loadMap` of a changed map keeps the Full_Map camera and `fit()` fits again | pending browser check | task 10.3 |
| K9 | the `images` option accepts the decoded background picture keyed by `ref` | pending browser check | task 8.1 |
| K10 | `FullMapHandle` has no camera getter, so the Probe has no camera field and Try_It start-by-click goes through K6 | known, no change | |
| K11 | `saveMap(map: EngineMap): string` is exported from `@kit/index.js`, and both shipped maps load and save to the same parsed content | confirmed by 0.3 | task 0.3 |

## What K1 to K3 showed

- K1: a map with a bad road and a bad place gives at least two errors in one load; a map missing two required fields names both fields; two roads that cross two walls give exactly one notice each, and `getBlockedRoads()` lists the same two roads.
- K2: after loading each shipped map, `getMap()` without `usableRoadIds` and `blockedRoads` deep-equals the parsed file. Import therefore loses only fields the format does not know.
- K3: from a Place's coordinates the destination gives a `Route`. From a position far from any road the call still returns a `Route` or a `NoWayResult` with a message. A place in a separate part of the map gives a `NoWayResult` with a message, no route, and the same result from `getLastNoWayResult()`.

## What task 2.3 showed about K4

- The kit layers can be used as they are; the maker draws none of them itself and changes no kit file.
- `DrawMapLayersInput.visible` is a `VisibleSet`, but `computeVisibleSet` is not exported. The maker builds the same shape (four id sets and `roadsTested`) holding every item, so the kit draws all of the map and does no culling for the editor. This is enough for the editor; a very large map may want culling, which would need an export (not a defect, recorded here only).
- `drawBelowGroup` also draws the red marks of left-out roads, from `map.blockedRoads` of the scratch Engine's `getMap()`.

## Not confirmed, sent to task 0.4

Nothing. No defect or missing export was found in K1 to K3. K4 to K9 are pending, not failed; a failure found by their tasks goes to task 0.4. K11 depends on task 0.3, which adds the export.

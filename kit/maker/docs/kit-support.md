# Kit support log

What the map maker relies on from the kit, checked one point at a time. Points K1 to K3 are checked by Node tests in `tests/kit-support.test.ts`. The others wait for a browser check or for another task. The design section "Kit support for the maker" lists the points.

| # | The maker relies on | State | Confirmed by |
| --- | --- | --- | --- |
| K1 | `loadMap` returns every format error, not only the first, and a blocked-road notice for each left-out Road | confirmed | `tests/kit-support.test.ts`, group K1 |
| K2 | `getMap()` after loading `city.map.json` and `clinic.map.json` holds the same file fields as the files | confirmed | `tests/kit-support.test.ts`, group K2 |
| K3 | `setDestination({ placeId })` after `feedPosition` gives a `Route` or a `NoWayResult` with a message, also off any road | confirmed | `tests/kit-support.test.ts`, group K3 |
| K4 | `drawBelowGroup` and `drawAboveGroup` draw every layer with a camera the maker owns | confirmed in Node (calls); pixels confirmed in Chromium | `tests/editor-view.test.ts` (recording surface); `e2e/stage1.spec.ts` (task 2.7): road fill pixels after drawing with mouse and touch, and red blocked-road pixels (`#b3261e`) for a road through a wall |
| K5 | `mountFullMap`, `destroy()`, then `mountFullMap` again on the same canvas | confirmed in Chromium | `e2e/try-it.spec.ts`: Flat to Tilted to Flat on one canvas; raised-block pixels (`#a39b86` sides, `#c9c2ae` roofs) appear and go, the route line is drawn each time, no error note |
| K6 | `onSelect` receives the click; the premise differs, see "What task 8.2 showed" | confirmed in Chromium, no fallback used | `e2e/try-it.spec.ts`: "Next click sets: Start", a click on the canvas gives a start point, the destination stays |
| K7 | a hidden or zero-size canvas waits without error and draws when shown | confirmed in Chromium | `e2e/try-it.spec.ts`: region hidden and shown twice at 1280, and the Draw and Try it tabs at 375 by 667 (the panel starts at size 0); the route line is drawn again, `#try-message` stays hidden |
| K8 | `loadMap` of a changed map keeps the Full_Map camera and `fit()` fits again | confirmed in Chromium for edits; one maker fault found, see below | `e2e/try-it.spec.ts`: deleting a road keeps the view and the route changes within a second; the first-content fault is fixed by commit "Maker: frame the Try it map when a blank map gets content" |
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

## What task 8.2 showed about K5 to K8

- K6: the design says the click has already set the Engine's destination when `onSelect` is called. The kit does the opposite: with `onSelect` given, `FullMap.deliver` calls `onSelect` and does not touch the Engine (`full-map.ts`, and the option's own comment in `mount.ts`). The panel therefore sets the destination or the start itself through `TrySession`. "Next click sets Start" needs no restoring of the old destination, because the session keeps it. This is simpler and needs no kit change. The list-only fallback was not needed.
- K5: no second canvas was needed in the code. The panel destroys the view and mounts again on the same canvas. The kit's `destroy()` removes the canvas from its set of mounted canvases, so a second mount is not refused. The browser check (8.3) confirms the pixels.
- K7: the kit waits by itself for a canvas of width or height 0 (no error, no notice). The panel adds its own wait: it mounts only when it has been told a size, clears its own view note when a size returns, and tries a failed mount again then. A zero size never produces a note.
- K8: "Fit" calls `FullMapHandle.fit()`. The panel loads a changed map into the same Engine, which the kit reads by map version, so the camera is kept. When the map size changed, the panel offers "Fit" in words. The browser check (8.3) confirms the camera.
- No kit fault was found. No file outside `kit/maker` changed.

## What task 8.3 showed about K5 to K8

- K8 and a maker fault: the Full_Map frames the map only when it is built on a map with content. The page builds it on the empty map at start, and the camera is kept when a map is loaded later (K8), so a map drawn or opened afterwards lay outside the view and the canvas stayed blank, with a stale "The map is empty" note. This is the kit working as documented, not a kit fault. The panel now mounts again when a blank Document gets its first content (`try-panel.ts`, unit test in `tests/try-panel.test.ts`). A map opened over another map with content still keeps the camera; "Fit" frames it.
- K6: a click on the Try_It canvas reaches `onSelect` in Chromium, so the list-only fallback is not used.
- At 1280 px the Try_It region sits beside the editor and there is no Try it button; the Try it tab exists below 720 px only. The checks press the tab at 375 by 667 and hide the region by style at 1280.
- No file outside `kit/maker` changed.

## Not confirmed, sent to task 0.4

Nothing. No defect or missing export was found in K1 to K3. K9 is pending, not failed; a failure found by their tasks goes to task 0.4. K11 depends on task 0.3, which adds the export.

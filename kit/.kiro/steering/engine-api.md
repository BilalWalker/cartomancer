---
inclusion: always
---

# Engine API

Full reference: `engine/docs/api.md` and `engine/docs/views-api.md`. Every method that takes input returns an `EngineError` with a plain message for bad input and changes nothing.

## Engine

Create with `new Engine(options?)`. Methods:

- `loadMap(text)`: returns a `LoadResult`; a failed load keeps the previous map.
- `getMap()`, `getMapVersion()`, `getPlaces()`, `getPosition()`, `getBlockedRoads()`.
- `setDestination(destination)`: a `Destination` is `{ placeId }` or `{ point: { x, y } }`. Returns a `Route`, a `NoWayResult` or an `EngineError`.
- `clearDestination()`.
- `feedPosition(position, timestampMs)`: a `Position` is `x`, `y`, `headingDegrees`. Follows the route and reroutes when needed.
- `configure(options)`: a partial `EngineOptions`: `searchWindow`, `rerouteMargin`, `rerouteDelayMs`, `arrivalRadius`, `turnCost` (0 by default; above 0 every turn of 30 degrees or more adds that many world units to a way's cost, so of two ways about as long the one with fewer turns is taken), `distanceUnitLabel` (text of 1 to 8 characters, written after each distance in the guidance sentence; an invalid value gives an `EngineError` naming it; `new Engine(options)` takes the same options and throws that error).
- `getGuidance()`, `getGuidanceSentence()` (every sentence starts with a capital letter, as in "Turn right in 92 m" with the label), `getRoute()`, `getRemainingRoute()`, `getLastNoWayResult()`, `getRerouteCount()` (rises by one each time the route is replaced after the player left it; 0 after `setDestination` or `clearDestination`).

## Helpers

- `headingOfSegment(a, b)`: heading in degrees of the segment from point `a` to point `b` (0 is right, 90 is down).
- `saveMap(map)`: an `EngineMap` (from `engine.getMap()`) becomes map file text. The maker and applications write map text with `saveMap`, not their own serializer.
- `classifyTurn(delta)`: a signed heading change in degrees becomes a `Turn` (`"left"`, `"right"`, `"straight-on"` or `"turn-back"`).

## Generators

Full reference: `engine/docs/generate-api.md`. Pure and seeded: the same input gives the same result. They make the `nodes`, `roads` and `props` of a map file, so a large map need not be drawn point by point.

- `gridStreets(pattern)` and `ringStreets(pattern)`: whole districts of streets (a grid in a shape, rings and spokes) as `StreetPlan`s.
- `buildRoadNet(streets)`: `StreetPlan`s drawn as a few points each become smooth roads with shared nodes where they meet.
- `buildFrontage(input)`: buildings along both sides of the streets, facing them.
- `buildBlockLots(input)`: every block the streets enclose cut into lots, one building each.
- `smooth(points, step, closed?)`: a smooth line through given points.

## Views

Each mount function takes a canvas element, an `Engine` and optional options, and returns a handle or a `ViewError`. Mount once; load maps into the engine later. The view reads the engine every animation frame, so an application only feeds positions. A canvas with a CSS width or height of 0 at mount is not an error: the view waits, draws nothing and starts when the size is 1 to 16384 each way. Any other size outside that range is a `ViewError`.

- `mountMinimap(canvas, engine, options?)`: round map that turns with the player. Handle: `setZoom`, `setZoomLimits`, `resize`, `destroy`. Options `tilted` (`false` by default), `tiltAngleDegrees` (20 to 70, 35 by default) and `blockDetail` (only `shadow` is drawn) draw it tilted, heading up.
- `mountFullMap(canvas, engine, options?)`: pan, zoom, click to set a destination. Handle: `pan`, `zoomAt`, `fit`, `rotateBy` (turns the map; it stays turned until `fit`), `setTiltAngle` (of a tilted full map), `getView` (the rotation, the zoom and the tilt in use), `follow`, `select`, `selectPlace`, `resize`, `destroy`. Options `tilted` (`false` by default), `tiltAngleDegrees` (20 to 70, 35 by default) and `blockDetail` draw the map tilted, north up. Option `selectAnywhere` (`false` by default) moves a selected spot far from every road to the nearest usable road instead of refusing it.
- `mountTiltedView(canvas, engine, options?)`: buildings as raised blocks. Handle: `setTiltAngle`, `setHeightFactor`, `resize`, `destroy`.

The tilted view and the tilted full map take `blockDetail`, an object of `true` or `false` values:

- `windows`, `roofRim`, `shadow`: each `false` by default.
- `outline` (`true` by default): the thin line around every wall and roof. Turn it off for a town of many blocks, and give walls and roofs different colours.
- `roadShapes` (`false` by default): each road as one exact shape with smooth edges at any zoom.
- `shading` (`false` by default): walls lighter towards the sun and darker away from it; only `#rgb` and `#rrggbb` colours are shaded.
- `roofs` (`false` by default): a gabled roof on each prop of the kind `house` with four corners.
- `facades` (`false` by default): with `renderer` `"webgl"`, walls darker towards the ground, glass panes on each floor, a rim and small boxes on flat roofs, a narrower top on tall blocks; canvas 2D ignores it.
- `trees` (`false` by default): with `renderer` `"webgl"`, props of the kind `tree` or `bush` stand up with a trunk, a crown and a shadow; canvas 2D draws them flat as before.
- `hills` (`false` by default): with `renderer` `"webgl"`, blocked areas of the kind `mountain` rise as rugged hills; canvas 2D ignores it.

Option `renderer` of `mountTiltedView` and `mountFullMap` (`"canvas"` by default; the full map uses it only when tilted): `"webgl"` draws the raised blocks on the graphics card, for maps with thousands of buildings; the blocks are then plain lit faces (no `windows`, `roofRim` or `outline`), and where WebGL cannot be used the view draws them in 2D by itself. Option `flatShadows` of `mountFullMap` (`false` by default) draws the shadows of the raised blocks in the flat map.

Option `roadLabels` (`true` by default) of `mountTiltedView` and `mountFullMap` writes the names of named streets along them; the minimap never writes them.

Options common to all: `smoothingDurationMs`, `images`, `services`, `onNotice`, `onGuidance`, `liveRegion`, `playerMarker` (`"arrow"` by default, or `"vehicle"`).

## Style keys, colours

The map file sets these in the colors object of its style, as #rgb, #rrggbb or #rrggbbaa. A key not set takes its default. There are 24 colour keys.

- `road.main`, `road.side`, `road.footpath`, `road.corridor`
- `roadOutline`, `ground`
- `blockedArea.mountain`, `blockedArea.water`, `blockedArea.wall`
- `blockedRoad`, `prop`, `raisedBlockTop`, `raisedBlockSide`
- `raisedBlockWindow`, `raisedBlockRoofRim`, `raisedBlockShadow` (`#rrggbbaa`, see-through)
- `routeLine`, `routeLineOutline`
- `playerMarker`, `destinationMarker`
- `placeLabelText`, `placeLabelBackground`
- `rim`, `northMark`

## Style keys, lines

The map file sets these in the lineStyles object of its style, each with a width in CSS pixels and an optional dash.

- `road.main`, `road.side`, `road.footpath`, `road.corridor`
- `roadOutline`, `blockedRoad`, `blockedAreaOutline`, `propOutline`
- `routeLine`, `routeLineOutline`
- `rim`

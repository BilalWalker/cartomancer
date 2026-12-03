# Engine API reference

Every export of `src/index.ts` has one entry below, headed by its name in backticks.
Positions use the Screen_Convention: x grows right, y grows down, and a heading is in
degrees clockwise from the positive x axis. Distances are in world units.

Methods that take input reject malformed input (wrong type, NaN, Infinity) by returning an
`EngineError` that names the input. A rejected call changes no state.

## Functions and classes

### `Engine`

A map, a position with a heading and a destination, with route finding, following, rerouting and guidance.

- Inputs: `new Engine(options?)`.
- Outputs: an engine object with the methods below.

Methods:

- `loadMap(text)`: takes the map file text, returns a `LoadResult`. A failed load keeps the previous map.
- `getPlaces()`: returns every place as `PlaceData[]`.
- `getMap()`: returns a copy of the loaded `EngineMap`, or nothing before a map is loaded. Editing the copy does not change the engine.
- `getMapVersion()`: returns the map version, a whole number. It is 0 before any map is loaded, rises by exactly 1 on every successful `loadMap`, and stays the same when a load fails (bad map text, or a value that is not text). It returns a stored number and copies no map, so it is cheap enough to read on every frame. An application can compare it with the last value it saw to find out that a new map arrived.
- `getPosition()`: returns a copy of the last `Position` given to `feedPosition`, or nothing before one is fed or after a new map is loaded.
- `getBlockedRoads()`: returns the roads left out of routing, each with its notices.
- `setDestination(destination)`: takes a `Destination`, returns a `Route`, a `NoWayResult` or an `EngineError`.
- `feedPosition(position, timestampMs)`: takes a `Position` and a time in milliseconds, follows the route and reroutes when needed. Returns an `EngineError` or nothing.
- `configure(options)`: takes a partial `EngineOptions`, returns an `EngineError` or nothing.
- `clearDestination()`: forgets the destination, the route and any no-way result.
- `getGuidance()`: returns `Guidance` data for the remaining route.
- `getGuidanceSentence()`: returns the guidance in plain words. Every sentence starts with a capital letter ("Turn right in 92", "Go straight on for 40", "You have arrived: Bank.", "There is no route."). When the option `distanceUnitLabel` is set, each distance is followed by one space and the label ("Turn right in 92 m").
- `getRoute()`: returns the whole `Route` or nothing.
- `getRemainingRoute()`: returns the part of the route not yet travelled, or nothing.
- `getLastNoWayResult()`: returns the last `NoWayResult` or nothing.
- `getRerouteCount()`: returns how many times the engine has replaced the route after the player left it. It is 0 after `setDestination` and after `clearDestination`, and it does not change while the player is on the route.

```ts
const engine = new Engine();
const loaded = engine.loadMap(mapText);
if ("errors" in loaded) throw new Error(loaded.errors[0].message);
engine.setDestination({ placeId: "bank" });
engine.feedPosition({ x: 0, y: 0, headingDegrees: 0 }, performance.now());
console.log(engine.getGuidanceSentence());
const map = engine.getMap(); // a copy; undefined before a map is loaded
console.log(map?.roads.length);
let seenVersion = 0;
if (engine.getMapVersion() !== seenVersion) {
  seenVersion = engine.getMapVersion(); // 1 after the first successful load
}
console.log(engine.getPosition()); // { x: 0, y: 0, headingDegrees: 0 }
```

### `isNoUsableRoad`

Tells the two answers of `snapToRoad` apart.

- Inputs: the result of `snapToRoad`.
- Outputs: `true` when the result is a `NoUsableRoadResult`, `false` when it is a snapped point.

```ts
const snapped = snapToRoad(map, { x: 3, y: 4 });
if (isNoUsableRoad(snapped)) console.log(snapped.message);
```

### `headingOfSegment`

Gives the heading of the segment from `a` to `b` in degrees, 0 is right and 90 is down (y grows down).

- Inputs: two points `a` and `b`, each `{ x, y }`.
- Outputs: a number in (-180, 180].

```ts
headingOfSegment({ x: 0, y: 0 }, { x: 0, y: 5 }); // 90
```

### `classifyTurn`

Classifies a signed heading change in degrees: up to 30 is straight on, beyond 150 is turn back, otherwise left or right.

- Inputs: `delta` (number, degrees).
- Outputs: a `Turn`.

```ts
classifyTurn(90); // "right"
```

### `mirrorHeading`

Mirrors a heading left to right.

- Inputs: `headingDegrees` (number).
- Outputs: the mirrored heading, `180 - h`, wrapped into (-180, 180].

```ts
mirrorHeading(0); // 180
```

### `saveMap`

Writes a map as map file text: keys in a fixed order, two-space indentation, a final newline. Derived fields (`usableRoadIds`, `blockedRoads`) and absent optional fields are left out, so the text loads again into the same map.

- Inputs: an `EngineMap` (for example from `engine.getMap()`).
- Outputs: the map file text, a string. The map is not changed.

```ts
const text = saveMap(engine.getMap()!);
```

### `mirrorMap`

Mirrors a map left to right: negates x of nodes, places, props, blocked area points, and prop rotation. Everything else is kept.

- Inputs: a `MapFile` (or an `EngineMap`).
- Outputs: a new map of the same type. The input is not changed.

```ts
const mirrored = mirrorMap(map);
```

### `snapToRoad`

Finds the nearest point on a usable road. Roads left out of routing are ignored. When two roads are equally near, the lowest road id wins.

- Inputs: an `EngineMap` (for example from `engine.getMap()`) and a point `{ x, y }`.
- Outputs: a snapped point `{ x, y, roadId, distanceAlongRoad }`, or a `NoUsableRoadResult` when the map has no usable road. The map is not changed.

```ts
const map = engine.getMap();
if (map) {
  const snapped = snapToRoad(map, { x: 40, y: 12 });
  if (!isNoUsableRoad(snapped)) console.log(snapped.roadId, snapped.x, snapped.y);
}
```

### `MAX_BUILDING_TIERS`

The most tiers a shaped building may have in a map file: 12.

```ts
const spare = MAX_BUILDING_TIERS - (prop.shape?.tiers?.length ?? 0);
```

## Types

### `BackgroundPictureData`

The optional background picture of a map: `ref`, `scale` (greater than 0) and `opacity` (0 to 1).

```ts
const picture: BackgroundPictureData = { ref: "plan.png", scale: 1, opacity: 0.5 };
```

### `BlockedAreaData`

A blocked area: `id`, `kind` and a `polygon` of at least three points.

```ts
const area: BlockedAreaData = { id: "lake", kind: "water", polygon: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 5 }] };
```

### `BlockedAreaKind`

The kind of a blocked area: `"mountain"`, `"water"` or `"wall"`.

```ts
const kind: BlockedAreaKind = "wall";
```

### `BuildingRoof`

The roof of a shaped building's top part: `"flat"`, `"pitched"` or `"spire"`.

```ts
const roof: BuildingRoof = "spire";
```

### `BuildingShape`

The optional `shape` of a raised prop: `tiers` (each a `BuildingTier`), `roof` and `spireHeight`. See the map file format.

```ts
const shape: BuildingShape = { tiers: [{ inset: 4, height: 24 }], roof: "spire", spireHeight: 18 };
```

### `BuildingTier`

One tier of a shaped building: `inset` (0 or more) from the part below and `height` (above 0).

```ts
const tier: BuildingTier = { inset: 3, height: 16 };
```

### `Destination`

Where to go: `{ placeId }` or `{ point: { x, y } }`. A point is snapped to the nearest road.

```ts
engine.setDestination({ point: { x: 40, y: 12 } });
```

### `EngineError`

A plain error: `message`, and optionally `field`, `item` and `position` (line and column).

```ts
const error: EngineError = { message: "x must be a finite number", field: "x" };
```

### `EngineMap`

A loaded map: the `MapFile` fields plus `usableRoadIds` and `blockedRoads`, derived on loading.

```ts
const map: EngineMap | undefined = "map" in loaded ? loaded.map : undefined;
```

### `EngineOptions`

Tuning values: `searchWindow` (default 100), `rerouteMargin` (default 15), `rerouteDelayMs` (default 1000), `arrivalRadius` (default 10) and `turnCost` (default 0: a turn costs nothing; above 0 every turn of 30 degrees or more adds that many world units to what the route finder adds up, and a turn of 135 degrees or more twice as much, so of two ways about as long the one with fewer turns is taken). The text option `distanceUnitLabel` (default none) is a text of 1 to 8 characters without control characters; `getGuidanceSentence()` writes it after each distance. A value that does not fit gives an `EngineError` with the field `distanceUnitLabel` from `configure`, and changes nothing. `new Engine(options)` takes the same partial options and throws that `EngineError` instead. `configure({ distanceUnitLabel: undefined })` leaves the label as it is; once set, it can be replaced but not cleared, except by making a new `Engine`.

```ts
engine.configure({ rerouteMargin: 20 });
engine.configure({ distanceUnitLabel: "m" });
```

### `FormatVersion`

The supported map file format version, `1`.

```ts
const version: FormatVersion = 1;
```

### `GroundAreaData`

A shape of the ground: `id`, `color` and a `polygon` of at least three points. Decoration only; it blocks nothing.

```ts
const sand: GroundAreaData = { id: "beach", color: "#f3dc9a", polygon: [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 0, y: 9 }] };
```

### `Guidance`

Guidance data: `active`, `distanceLeftWorldUnits`, `nextTurn`, `distanceToTurnWorldUnits` and `arrived`.

```ts
const guidance: Guidance = engine.getGuidance();
```

### `LoadResult`

The result of `loadMap`: `{ map, notices }` on success, `{ errors }` on failure.

```ts
const result: LoadResult = engine.loadMap(text);
```

### `MapFile`

The map file contents: `formatVersion`, `nodes`, `roads`, `places`, `blockedAreas`, `props`, optional `backgroundPicture` and `style`.

```ts
const file: MapFile = JSON.parse(text);
```

### `NextTurn`

A turn that can be reported as the next turn: `"left"`, `"right"` or `"turn-back"`.

```ts
const next: NextTurn | undefined = guidance.nextTurn;
```

### `NodeData`

A node: `id`, `x` and `y`.

```ts
const node: NodeData = { id: "a", x: 0, y: 0 };
```

### `NoUsableRoadResult`

The answer of `snapToRoad` when the map has no usable road: `reason` (`"no-usable-road"`) and `message`.

```ts
const none: NoUsableRoadResult = { reason: "no-usable-road", message: "The map has no road you can use." };
```

### `NoWayReason`

Why no route exists: `"no-usable-road"`, `"separate-parts"`, `"one-way-blocks-the-way"`, `"blocked-roads-cut-the-way"` or `"missing-place"`.

```ts
const reason: NoWayReason = "separate-parts";
```

### `NoWayResult`

A plain answer when no route exists: `reason`, `message` and optionally `placeId`.

```ts
const result = engine.setDestination({ placeId: "bank" });
if ("reason" in result) console.log(result.message);
```

### `Notice`

A note that a road was left out: `roadId`, `blockedAreaId` and `message`.

```ts
const notices: Notice[] = "notices" in loaded ? loaded.notices : [];
```

### `PlaceData`

A named place: `id`, `name`, `category`, `x` and `y`.

```ts
const place: PlaceData = { id: "bank", name: "Bank", category: "shop", x: 10, y: 0 };
```

### `Position`

A position with a heading: `x`, `y` and `headingDegrees`.

```ts
const position: Position = { x: 0, y: 0, headingDegrees: 90 };
```

### `PropData`

A decoration: `id`, `kind`, `x`, `y`, `width`, `height` and `rotationDegrees`, and an optional `blockHeight` (the height of a raised block in views, 0 or more; `height` is the ground footprint).

```ts
const prop: PropData = { id: "t1", kind: "tree", x: 5, y: 5, width: 4, height: 4, rotationDegrees: 0 };
```

### `RoadData`

A road: `id`, `fromNodeId`, `toNodeId`, `width`, `kind` and optional `oneWay`.

```ts
const road: RoadData = { id: "r1", fromNodeId: "a", toNodeId: "b", width: 6, kind: "main" };
```

### `RoadKind`

The kind of a road: `"main"`, `"side"`, `"footpath"` or `"corridor"`.

```ts
const kind: RoadKind = "corridor";
```

### `Route`

A route: `parts`, `lengthWorldUnits` and `destination`.

```ts
const route: Route | undefined = engine.getRoute();
```

### `RoutePart`

One piece of a route: `roadId`, `direction` (`"forward"` or `"backward"`), `start` and `end`.

```ts
const first: RoutePart | undefined = route?.parts[0];
```

### `StyleData`

Colours and line styles: `colors` and `lineStyles`.

```ts
const style: StyleData = { colors: { road: "#444444" }, lineStyles: { road: { width: 2 } } };
```

### `Turn`

The class of any turn point: `"left"`, `"right"`, `"straight-on"` or `"turn-back"`.

```ts
const turn: Turn = "straight-on";
```

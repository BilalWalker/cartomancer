---
inclusion: always
---

# Map file format

A map is one JSON file, usually named `<name>.map.json`. Read it with `Engine.loadMap(text)`. The full tables are in `engine/docs/map-file-format.md`.

## Top-level fields

- `formatVersion`: a whole number, the only supported value is 1.
- `nodes`: list of `id`, `x`, `y` and an optional `elevation`.
- `roads`: list of `id`, `fromNodeId`, `toNodeId`, `width`, `kind` and the optional `oneWay`, `name`, `speed` and `centerLine`.
- `places`: list of `id`, `name`, `category`, `x`, `y` and the optional `icon` and `color`.
- `blockedAreas`: list of `id`, `kind` and a `polygon` of three or more points.
- `props`: list of `id`, `kind`, `x`, `y`, `width`, `height`, `rotationDegrees` and the optional `blockHeight`, `color`, `sideColor` and `shape`. Props are decoration only.
- `groundAreas`: optional list of `id`, `color` and a `polygon` of three or more points. Ground areas are decoration only.
- `backgroundPicture`: optional, with `ref`, `scale` and `opacity`.
- `style`: required, with `colors` and `lineStyles`.

## Kinds

- Road kinds: `main`, `side`, `footpath`, `corridor`.
- Blocked area kinds: `mountain`, `water`, `wall`.

A road that crosses a blocked area is not used for routes. The engine leaves it out and reports a notice.

## Optional fields

A file without them is as valid as before; use them when the application needs what they do.

- Node `elevation`: height above the ground in world units, 0 or more. A road rises evenly between its two nodes, so a row of raised nodes is a bridge. Only the tilted views draw it; routes and distances do not change. Two roads that cross without a shared node do not meet: one raised over the other is an overpass.
- Road `name`: the street's name. Roads of one name that follow one another are one street, and the full map and the tilted view write the name along it.
- Road `speed`: greater than 0, 1 is an ordinary road. A road counts as its length divided by its speed, so the route finder prefers fast roads.
- Road `centerLine`: a CSS colour; a thin line in it is drawn along the middle of the road.
- Place `icon`: `food`, `shop`, `park`, `civic`, `depot` or `star`, with `color` for the marker.
- Prop `color` and `sideColor`: the roof and the walls of this raised block, instead of the style's colours.
- Prop `shape`: `tiers` (each `{ inset, height }`, lowest first, at most 12) standing on the base block of `blockHeight`, and the top part's `roof` (`"flat"`, `"pitched"` or `"spire"`, with an optional `spireHeight`). Drawn by the graphics card renderer; canvas 2D draws the base block.
- `groundAreas`: land, sand, a park, a pavement: filled polygons drawn on the ground colour and under everything else, in list order. They block nothing.

## Refusal

A file that does not fit the format is refused with a plain message that names the problem. The engine never keeps a half-loaded map, and a failed load keeps the previous map.

## Screen convention

- x grows to the right, y grows down the screen.
- A heading is in degrees clockwise from the positive x axis: 0 points right, 90 points down the screen, 180 points left, -90 points up.
- Distances are in world units.

---
inclusion: always
---

# Map file format

A map is one JSON file, usually named `<name>.map.json`. Read it with `Engine.loadMap(text)`. The full tables are in `engine/docs/map-file-format.md`.

## Top-level fields

- `formatVersion`: a whole number, the only supported value is 1.
- `nodes`: list of `id`, `x`, `y`.
- `roads`: list of `id`, `fromNodeId`, `toNodeId`, `width`, `kind` and an optional `oneWay`.
- `places`: list of `id`, `name`, `category`, `x`, `y`.
- `blockedAreas`: list of `id`, `kind` and a `polygon` of three or more points.
- `props`: list of `id`, `kind`, `x`, `y`, `width`, `height`, `rotationDegrees` and an optional `blockHeight`. Props are decoration only.
- `backgroundPicture`: optional, with `ref`, `scale` and `opacity`.
- `style`: required, with `colors` and `lineStyles`.

## Kinds

- Road kinds: `main`, `side`, `footpath`, `corridor`.
- Blocked area kinds: `mountain`, `water`, `wall`.

A road that crosses a blocked area is not used for routes. The engine leaves it out and reports a notice.

## Refusal

A file that does not fit the format is refused with a plain message that names the problem. The engine never keeps a half-loaded map, and a failed load keeps the previous map.

## Screen convention

- x grows to the right, y grows down the screen.
- A heading is in degrees clockwise from the positive x axis: 0 points right, 90 points down the screen, 180 points left, -90 points up.
- Distances are in world units.

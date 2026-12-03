# Map file format

A map is one JSON file. The engine reads it with `Engine.loadMap(text)`.
A file that does not fit this format is refused with a plain message that
names the problem. The engine never keeps a half-loaded map.

## Format version

The top-level field `formatVersion` is required and must be a whole number.
The only supported version is `1`. Any other number is refused with a message
that lists the supported versions.

## Screen_Convention

- `x` grows to the right and `y` grows down the screen.
- A heading is in degrees clockwise from the positive x axis. 0 points right,
  90 points down the screen, 180 points left and -90 points up.
- All distances are in world units.

## Top-level fields

| Field               | Type   | Required | Notes                                  |
| ------------------- | ------ | -------- | -------------------------------------- |
| `formatVersion`     | number | yes      | Whole number, must be `1`.             |
| `nodes`             | list   | yes      | See Nodes.                             |
| `roads`             | list   | yes      | See Roads.                             |
| `places`            | list   | yes      | See Places.                            |
| `blockedAreas`      | list   | yes      | See Blocked areas.                     |
| `props`             | list   | yes      | See Props.                             |
| `groundAreas`       | list   | no       | See Ground areas.                      |
| `backgroundPicture` | object | no       | See Background picture.                |
| `style`             | object | yes      | See Style.                             |

The file itself must be an object. Every list entry must be an object. Every
`id` is a non-empty text and is unique within its own list. Fields not listed
here are ignored.

## Nodes

| Field | Type   | Rule                 |
| ----- | ------ | -------------------- |
| `id`  | text   | Non-empty, unique.   |
| `x`   | number | Finite.              |
| `y`   | number | Finite.              |

A node may also carry `elevation`: an optional number, finite and 0 or more,
its height above the ground in world units. A road rises evenly between its
two nodes. Only the tilted views use it: they draw the road, the route line
on it and the player marker at that height, so a bridge stands above the
water. Routing, distances and the flat views do not change.

## Roads

| Field        | Type    | Rule                                                        |
| ------------ | ------- | ----------------------------------------------------------- |
| `id`         | text    | Non-empty, unique.                                          |
| `fromNodeId` | text    | Id of an existing node.                                     |
| `toNodeId`   | text    | Id of an existing node, different from `fromNodeId`.        |
| `width`      | number  | Finite and greater than 0.                                  |
| `kind`       | text    | One of `main`, `side`, `footpath`, `corridor`.              |
| `oneWay`     | boolean | Optional. When `true`, travel is allowed only from `fromNodeId` to `toNodeId`. |
| `centerLine` | text    | Optional. A CSS colour; a thin line in it is drawn along the middle of the road. |
| `name`       | text    | Optional. Not empty. The name of the street; roads of one name that follow one another are one street, and the full map and the tilted view write the name along it. |
| `speed`      | number  | Optional. Finite and greater than 0; 1 is an ordinary road. With it the route finder looks for the quickest way: a road counts as its length divided by its speed. |

A road that crosses a blocked area is not used for routes. The engine reports
it as a notice.

## Places

| Field      | Type   | Rule                          |
| ---------- | ------ | ----------------------------- |
| `id`       | text   | Non-empty, unique.            |
| `name`     | text   | Non-empty.                    |
| `category` | text   | Non-empty.                    |
| `icon`     | text   | Optional. A kit icon for the marker: `food`, `shop`, `park`, `civic`, `depot` or `star`. Another name gives the plain marker. |
| `color`    | text   | Optional. A CSS colour for the marker when it has an icon. |
| `x`        | number | Finite.                       |
| `y`        | number | Finite.                       |

## Blocked areas

| Field     | Type | Rule                                                  |
| --------- | ---- | ----------------------------------------------------- |
| `id`      | text | Non-empty, unique.                                    |
| `kind`    | text | One of `mountain`, `water`, `wall`.                   |
| `polygon` | list | Three or more points. Each point is an object with finite numbers `x` and `y`. |

## Props

Props are decoration only.

| Field             | Type   | Rule                       |
| ----------------- | ------ | -------------------------- |
| `id`              | text   | Non-empty, unique.         |
| `kind`            | text   | Non-empty.                 |
| `x`               | number | Finite.                    |
| `y`               | number | Finite.                    |
| `width`           | number | Finite and greater than 0. |
| `height`          | number | Finite and greater than 0. |
| `rotationDegrees` | number | Finite.                    |
| `blockHeight`     | number | Optional. Finite, 0 or more, in world units. |
| `color`           | text   | Optional. A CSS colour for this prop instead of the style's; the roof of a raised block. |
| `sideColor`       | text   | Optional. A CSS colour for the walls of a raised block. |
| `shape`           | object | Optional. The shape of a raised block above its base; see below. |

`blockHeight` is how tall a prop stands when a view draws it as a raised
block. It is not called `height` because `width` and `height` are the
ground footprint of the prop. When it is absent, a view uses a default
for the kind: `building` 12, `house` 6, `tower` 24, `wall-block` 3, and
0 for any other kind. A file without `blockHeight` keeps its meaning.

`shape` makes a raised block more than one box. Its block of
`blockHeight` is the base; on it stand the `tiers`, lowest first (at
most 12), and the top part has a `roof`.

| Field         | Type   | Rule |
| ------------- | ------ | ---- |
| `tiers`       | list   | Optional. Each `{ "inset": number, "height": number }`: `inset` finite, 0 or more, how far each side moves in from the part below; `height` finite, greater than 0. |
| `roof`        | text   | Optional. `"flat"` (the default), `"pitched"` or `"spire"`. |
| `spireHeight` | number | Optional. Finite, greater than 0: how high a spire rises above the top part. Absent: the top part's shorter side. |

```json
{ "id": "tower-1", "kind": "tower", "x": 400, "y": 300, "width": 30, "height": 30, "rotationDegrees": 0,
  "blockHeight": 30, "shape": { "tiers": [{ "inset": 4, "height": 24 }, { "inset": 3, "height": 16 }], "roof": "spire" } }
```

Views that draw on the graphics card draw the tiers and the roof; canvas
2D draws the base block. A tier whose inset leaves no footprint is left
out, with the tiers above it.

## Ground areas

Optional. Shapes of the ground: land, sand, a park, a pavement. Each is a
filled polygon in its own colour, drawn on the ground colour and under the
background picture and everything else, in list order, so a later area lies
on an earlier one. A ground area is decoration only: it blocks no road and
no route. In the tilted views each area is projected point by point, so its
edge is exact at any zoom and tilt.

| Field     | Type   | Required | Rule                                             |
| --------- | ------ | -------- | ------------------------------------------------ |
| `id`      | text   | yes      | Not empty, used once among the ground areas.     |
| `color`   | text   | yes      | Not empty; a CSS colour such as `#e3e0d8`.       |
| `polygon` | list   | yes      | Three or more points, each a finite `x` and `y`. |

## Background picture

Optional. When present it must be an object.

| Field     | Type   | Rule                          |
| --------- | ------ | ----------------------------- |
| `ref`     | text   | Non-empty.                    |
| `scale`   | number | Finite and greater than 0.    |
| `opacity` | number | Finite, from 0 to 1 inclusive.|

## Style

`style` is an object with two objects, `colors` and `lineStyles`. Both are
required. These are the rules the loader checks:

- `colors`: every value is a text. The key is the colour name.
- `lineStyles`: every value is an object. The key is the line style name.
  - `width` is required, a finite number greater than 0.
  - `dash` is optional. When present it is a list of finite numbers, each 0 or
    more. An empty list is allowed.

The Engine loader accepts any colour text. The Views apply the colour rule.

### Colour rule

A colour is usable when it is a text of `#rgb`, `#rrggbb` or `#rrggbbaa`
(hex digits of either case) and nothing else. When a colour in the map is not
usable, the Views use the default colour for that key and give a Notice such
as: The style colour "ground" is not a colour like #rgb, #rrggbb or #rrggbbaa,
so the default colour #f0ecdf is used.

A key the Views do not read is ignored. A key the map does not set takes its
default.

### Colour keys

| Key | Default |
| --- | --- |
| `road.main` | `#fffdf7` |
| `road.side` | `#ece6d6` |
| `road.footpath` | `#d9cfb6` |
| `road.corridor` | `#dcd3e6` |
| `roadOutline` | `#8a8272` |
| `ground` | `#f0ecdf` |
| `blockedArea.mountain` | `#9a8f7e` |
| `blockedArea.water` | `#9cc4dc` |
| `blockedArea.wall` | `#6e6a66` |
| `blockedRoad` | `#b3261e` |
| `prop` | `#b8b09c` |
| `raisedBlockTop` | `#c9c2ae` |
| `raisedBlockSide` | `#a39b86` |
| `raisedBlockWindow` | `#6b5a46` |
| `raisedBlockRoofRim` | `#e8e2d0` |
| `raisedBlockShadow` | `#3a2f2060` |
| `routeLine` | `#0b4fb3` |
| `routeLineOutline` | `#06285c` |
| `playerMarker` | `#d1360f` |
| `destinationMarker` | `#7a1fa2` |
| `placeLabelText` | `#1a1a1a` |
| `placeLabelBackground` | `#ffffff` |
| `rim` | `#3a3a3a` |
| `northMark` | `#08203a` |

### Line style keys

Width is in CSS pixels. Dash is a list of lengths in CSS pixels, `none` when
there is no dash.

| Key | Default width | Default dash |
| --- | --- | --- |
| `road.main` | 1 | none |
| `road.side` | 1 | none |
| `road.footpath` | 1 | 6, 4 |
| `road.corridor` | 1 | none |
| `roadOutline` | 2 | none |
| `blockedRoad` | 2 | 8, 5 |
| `blockedAreaOutline` | 1.5 | none |
| `propOutline` | 1 | none |
| `routeLine` | 6 | none |
| `routeLineOutline` | 2 | none |
| `rim` | 3 | none |

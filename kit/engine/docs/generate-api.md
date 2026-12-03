# Generators

The kit can make parts of a map for you. Everything here is pure and
seeded: the same input always gives the same result. All names are exported
from the kit's entry point, beside the engine and the views.

## Smooth lines

- `smooth(points, step, closed?)`: a smooth line through the given points, as
  a dense list of points about `step` units apart. It passes through every
  given point. With `closed` it returns to its first point.
- `totalTurn(points)`: the sum of the direction changes along a line, in
  degrees.
- `lengthOf(points)`: the length of a line.
- `pointAlong(points, distance)`: the point that far along a line, and the
  direction of travel there in radians.

## A road network from hand-drawn streets

`buildRoadNet(streets)` turns streets drawn as short lists of points into the
`nodes` and `roads` of a map file.

A street (`StreetPlan`) has an `id`, a `kind`, a `width`, its `points` as
`[x, y]` pairs and, optionally, `closed`, `oneWay`, `frontage` (false for a
street no building may face) and `centerLine`.

Each street is smoothed. Where two streets cross, or one ends on or within 14
units of another, they get one shared node; the author never names a
junction. Each stretch between two junctions is cut into straight pieces, at
most about 26 units long and shorter where the street bends, so no piece
turns more than about 12 degrees from the one before.

The result (`RoadNet`) has `nodes`, `roads` and `chains`: one `StreetChain`
for each street, with the positions of its nodes in order.

## Buildings along streets

`buildFrontage(input)` walks along both sides of every street chain that
allows frontage and sets buildings down facing the street, each turned to
the street's direction where it stands. It returns block props
(`BuildingPart`) ready for the `props` of a map file.
`buildFrontageLots(input)` also returns every lot it found, built on or left
empty.

The input (`FrontageInput`):

| Field | Meaning |
| --- | --- |
| `chains` | The streets, as `StreetChain`s. |
| `land` | Closed outlines; a building stands wholly inside one of them. |
| `shoreMargin` | The least distance kept from the edge of the land. |
| `keepOut` | Outlines no building may touch: water, parks, other blocks. |
| `keepClear` | Circles no building may touch: places, squares. |
| `profileAt(x, y)` | The `FrontageProfile` at a spot, or `undefined` where nothing is built. |
| `seed` | A whole number; another seed gives another town. |

A `FrontageProfile` gives, each as a low and a high value, the `lot` width,
the `depth`, the `height` and the `gap` between neighbours; the `setback`
from the road edge; the chance to `skip` a lot and to `split` a building in
two parts of different height; `houses`, true where the buildings are
houses; and, optionally, `colors`, pairs of roof and wall colour to choose
from. One function serves a dense centre and low suburbs: return a
different profile for each.

No building touches a road (two units are kept from every road edge) or
another building.

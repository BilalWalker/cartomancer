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

## Buildings in every block

`buildBlockLots(input)` starts from the blocks: every piece of ground the
streets enclose. Each block is moved in from its streets, cut into lots by
straight cuts until every lot is small enough, and each lot gets one
building. A block is then full from edge to edge, as a town centre is.
Ground that no ring of streets encloses stays open, so use it with a street
network that has rings, or beside `buildFrontage` on another part of the
map.

The input (`LotsInput`) has `nodes` and `roads` (those of a `RoadNet` or of
a map file) in place of `chains`, the same `land`, `shoreMargin`, `keepOut`,
`keepClear`, `profileAt` and `seed` as `FrontageInput`, and `largestBlock`:
a block of a greater area (60000 by default) is left open. Of the profile,
`lot` is the greatest width of a lot and `depth` its greatest depth; `split`
is not used. A street with an end on a bridge (a node with an `elevation`)
bounds no block, and no building stands nearer to a dead end inside a block
than to any other street.

It returns `parts` (the block props), `lots` (each lot's outline, and
whether it is built on) and `blocks` (the outline of each block that was
cut, moved in from its streets). The steps are exported too: `findBlocks`,
`insetBlock` and `cutIntoLots`.

## Street patterns

Two helpers return whole districts of streets as `StreetPlan`s for
`buildRoadNet`.

`gridStreets(pattern)` fills a closed shape (`within`, as `[x, y]` corners)
with two families of straight streets: one along `angleDegrees`, one across
it, `spacing` apart. Each street runs from edge to edge of the shape, so when
the edge is itself a street (an avenue round the district) the road network
joins them. `holes` are circles the grid stays out of, for a round district
or a park; `through` is a point one street of each family passes; `mainEvery`
with `mainWidth` makes every n-th street a main street; a stretch shorter
than `shortest` (by default the smaller spacing) is left out.

`ringStreets(pattern)` makes a round district: a closed ring for each of
`radii` about `centre`, `spokes` straight streets from the innermost ring to
the outermost, and `extraSpokes` shorter ones between each two, starting one
ring further out. `outerWidth` makes the outermost ring a main street;
`toCentre` runs the spokes on to the centre.

Give a grid a hole of the round district's outer radius and the two become
one network. With `buildBlockLots` on the result, every block of both is
built on.

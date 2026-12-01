# Design Document

## Overview

Today a City Run building is one flat-topped box (`kind: "building" | "house" | "tower" | "wall-block"`, an
optional `blockHeight`), drawn by `TiltedView.drawRaisedBlocks` (`kit/engine/src/views/tilted-view.ts`) as a
top face and the side faces that face the eye. This spec gives the town shaped, multi-part buildings and a
richer raised-block look, in the kit's look, without changing the map file format (Requirement 2) or the
engine's knowledge of applications (the engine still knows nothing of cars, missions or rooms).

Four kit changes, usable by both applications:

1. **`Block_Drawing`**: one shared function that draws raised blocks — sorted so touching blocks never
   show a wall through a neighbour, with window rows, a roof rim and a ground shadow behind
   `Block_Detail_Options`, all off by default. Extracted from `TiltedView.drawRaisedBlocks` /
   `tilted-ground.ts`'s per-prop block loop so the Tilted_View, the Tilted_Full_Map and the Tilted_Minimap
   call the same code (Requirement 3 glossary; Requirements 3–7).
2. **`tilted` option on `FullMap`**: reuses `Block_Drawing` and `unprojectTilted` to draw a north-up map
   under the tilted projection, with the same pan/zoom/fit/select/keyboard contract (Requirements 8–9).
3. **`tilted` option on `Minimap`**: a small tilted follow view, windows and roof rim always off because
   they are unreadable at minimap size (Requirement 10).
4. **Still-layer cache changes**: the `Layer_Key` gains the tilt angle and the block-detail options so the
   cache invalidates correctly when either view draws tilted (Requirement 11; see "Gap: the still-layer
   cache and the tilted views" below, since `TiltedView` itself has no cache today and keeps none).

City Run turns the new look on (Requirement 12); Room Finder opts into nothing and stays flat
(Requirement 14), plus two unrelated Room Finder fixes that ride along in their own commits
(Requirements 15–16).

### Gap: the still-layer cache and the tilted full map and minimap

Requirement 11.1 says the Full_Map and the Minimap keep using the `Still_Layer_Cache` when tilted, with a
`Layer_Key` that includes the tilt angle, the block detail options and the camera. Today `StillLayerCache`
(`kit/engine/src/views/still-layer-cache.ts`) is drawn through `drawMapLayersCached`, which calls
`drawBelowGroup` / `drawAboveGroup` from `draw-map-layers.ts` — flat, camera-transform code that knows
nothing about raised blocks or tilt. `TiltedView` does not use `StillLayerCache` at all: it always draws
directly (`views-api.md`, "When the cache is not used" — "The Tilted_View never uses the cache").

So there is no existing "tilted still-layer drawing" to extend; this design adds one. `FullMap` and
`Minimap`, when `tilted` is true, draw their below-group content (ground, blocked areas, flat props, roads,
raised blocks) through a new tilted below-group function that calls `Block_Drawing`, and this becomes the
function cached by a `StillKeyInputs` whose stored key additionally carries `tiltAngleDegrees` and a
canonical string of the block-detail options (see "Still-layer cache" in Components and Interfaces). The
Tilted_View itself keeps drawing directly, exactly as before — Requirement 11 does not ask the Tilted_View
to gain a cache, only the Full_Map and the Minimap, and criterion 11.4 ("the Frame_Gate_Test shall keep its
limits unchanged") implies no behaviour change to the Tilted_View's own frame timing.

## Architecture

```
kit/engine/src/views/
  block-drawing.ts        NEW: Block_Drawing — sort, side faces, windows, roof rim, shadow
  tilted-view.ts           CHANGED: drawRaisedBlocks delegates to Block_Drawing
  tilted-ground.ts         CHANGED: ground-layer shadow pass hook; exports used by Block_Drawing
  tilted-projection.ts      used as-is (projectTilted, unprojectTilted, sortByDepth, eyeGroundPoint)
  full-map.ts              CHANGED: `tilted` + `tiltAngleDegrees` + `blockDetail` options, tilted pan/zoom/
                            fit/select math, tilted below-group paint
  minimap.ts                CHANGED: `tilted` + `blockDetail` options, tilted follow camera, tilted paint
  draw-map-layers.ts        unchanged (flat path keeps today's calls exactly)
  draw-tilted-map-layers.ts NEW: the tilted analogue of draw-map-layers.ts, used by FullMap/Minimap/tilted
  still-layer-cache.ts      CHANGED: StillKeyInputs gains tiltAngleDegrees + blockDetailKey
  style.ts                  CHANGED: 3 new colour keys (raisedBlockWindow, raisedBlockRoofRim,
                            raisedBlockShadow); STYLE_COLOR_KEYS grows from 21 to 24
  mount.ts                  CHANGED: TiltedViewMountOptions, FullMapMountOptions, MinimapMountOptions gain
                            blockDetail (and FullMap/Minimap gain tilted, tiltAngleDegrees)
  docs/map-file-format.md   CHANGED: 3 new colour rows
  docs/views-api.md         CHANGED: tilted/blockDetail options documented, one line each
  .kiro/steering/engine-api.md CHANGED: colour key list grows by 3

apps/city-run/
  src/city-layout.ts        CHANGED: buildProps() replaced by a composite-building generator
  src/building-generator.ts NEW: shape families, seeded rng, placement checks (pure, engine-independent)
  src/views.ts               CHANGED: turns on blockDetail/tilted options
  src/palette.ts             CHANGED: 3 new colour keys
  scripts/make-map.ts        unchanged entry point; city-map-text.ts unchanged; city-layout.ts changed

apps/room-finder/
  src/floor-view.ts          CHANGED (Req 15 fix): fit() retried once the canvas has a real size and on
                              every resize, verified at 375 px
  src/main.ts                CHANGED (Req 16 fix): a `hashchange` listener applies a new Route_Link, guarded
                              against the page's own `replaceState`
```

### Gap: the engine word-ban checks

"Engine_Word_Bans" (glossary) names the checks that already exist and that the new engine source must keep
passing:

- `kit/engine/tests/smoke.test.ts`, "mentions no application concept in any source file": every file under
  `kit/engine/src/**` is scanned for `/\b(car|mission|hospital|room)\b/i`.
- `kit/engine/tests/views/views-boundary.test.ts`, "mentions no application concept in any scanned Views
  file": the same pattern over `kit/engine/src/views/**/*.ts` (excluding the three browser-facing files).
- `kit/engine/tests/errors.test.ts` and `kit/engine/tests/views/view-errors.test.ts`: every `EngineError` /
  `ViewError` message is checked against a `denylist` of `["undefined", "NaN", "at ", "Error:", "stack"]`.
- `kit/scripts/steering-facts.test.ts`: checks that `kit/.kiro/steering/*.md` names no API symbol, style
  key or path that the real kit does not have (`readKnownFacts`, `checkSteering`).

`block-drawing.ts`, `draw-tilted-map-layers.ts` and every changed file under `kit/engine/src/views/` must
keep clear of `car`, `mission`, `hospital`, `room` in both code and comments (the shape-family names in
`building-generator.ts` live in `apps/city-run/`, outside this scan, but still avoid those words since they
name no existing product either way per Requirement 12.8). Every new `Notice`/`ViewError` message avoids
the denylisted substrings. The new `kit/.kiro/steering/engine-api.md` lines (the three colour keys) are
added so `steering-facts.test.ts`'s existing check — which already fails on an invented style key — keeps
passing without being loosened.

## Components and Interfaces

### `block-drawing.ts` — Block_Drawing

```ts
// kit/engine/src/views/block-drawing.ts

/** The three options of Requirement 7.1, each boolean, default false. */
export interface BlockDetailOptions {
  windows?: boolean;
  roofRim?: boolean;
  shadow?: boolean;
}

/** Resolved options with every field present; what Block_Drawing itself takes. */
export interface ResolvedBlockDetail {
  windows: boolean;
  roofRim: boolean;
  shadow: boolean;
}

export const DEFAULT_BLOCK_DETAIL: ResolvedBlockDetail = { windows: false, roofRim: false, shadow: false };

/** Fills in absent fields with false (Requirement 7.1). */
export function resolveBlockDetail(options: BlockDetailOptions | undefined): ResolvedBlockDetail;

/** A canonical string of a ResolvedBlockDetail, used in the Layer_Key (Requirement 11.1). */
export function blockDetailKey(detail: ResolvedBlockDetail): string; // e.g. "w1r0s1"

/** One block ready to draw: a footprint, a height and the prop it came from. */
export interface RaisedBlock {
  id: string;
  ground: Point;         // prop.x, prop.y — the existing sortByDepth key shape
  prop: PropData;
  height: number;
}

/**
 * Draws every block of `blocks`, farther before nearer, with side faces,
 * windows, roof and roof rim, each behind `detail`, and one ground shadow per
 * block drawn first when `detail.shadow` is true. Delegates depth order to
 * `sortByDepth`, visibility of faces to the existing `facesTowardsEye` rule
 * (moved here from tilted-view.ts), and projection to `projectTilted`. A block
 * under the near clip is skipped with the existing `nearClipPropNotice`
 * (Requirement 3.6). Returns the Notices raised while drawing.
 */
export function drawRaisedBlocks(
  canvas: CanvasInterface,
  blocks: readonly RaisedBlock[],
  view: TiltedGroundView,       // { camera, tiltAngleDegrees, focalDistancePx? }
  style: ResolvedStyle,
  detail: ResolvedBlockDetail,
): Notice[];
```

`TiltedView.drawRaisedBlocks` (private method, `tilted-view.ts` lines ~455–505) becomes a thin call:
`drawRaisedBlocks(canvas, raised, view, this.style, DEFAULT_BLOCK_DETAIL)` for the Tilted_View itself (it
gains no `blockDetail` option per the requirements — only `windows`, `roofRim`, `shadow` are introduced for
"the Views" collectively in Requirement 7, and the Tilted_View's own mount option surface in
`TiltedViewMountOptions` gains `blockDetail?: BlockDetailOptions` so all three views share one option
shape). `facesTowardsEye` and `tracePolygon` move from `tilted-view.ts` into `block-drawing.ts` unchanged;
`tilted-view.ts` keeps only its camera/frame-gate bookkeeping and calls the shared function.

### Face sorting for touching blocks

The existing `sortByDepth` (`tilted-projection.ts`) orders blocks by their footprint centre's screen-space
depth (`depthOf`), farther first. That order is right for most pairs, but not for all of them: two blocks
that share a footprint edge can have centres whose depth order does not match every face's true
visibility (one block's near wall can be farther from the eye than the other's far wall when the shapes
interlock, an L or a step). Property 8 showed that the same holds for some blocks that do not touch:
blocks in one row across the screen have equal centre depth, so the id tie-break can draw a side block
over a nearer middle block, and blocks a hair apart that interlock on the screen can be drawn in the wrong
order by centre depth. Requirement 3.5 asks for a "plain pairwise reference check" that treats this as the
thing under test, not an assumption.

**Why the projection centre decides.** Under the Perspective_Projection a screen column is
`x = W/2 + f X / z` with `z = f + g cos t`, which does not depend on height. Every screen column is
therefore one ground line through the projection centre, the ground point at forward offset
`g = -f / cos t`, and along that line the depth `z` grows with the distance from the projection centre.
For two footprints that do not overlap in area (touching or apart), take a line that separates them: every
screen column that meets both footprints meets the one on the projection centre's side first, so that
block is nearer wherever the two overlap on the screen. (`eyeGroundPoint`, at `-f cos t`, stays the point
that chooses the visible side faces.)

**Design.** `drawRaisedBlocks` keeps `sortByDepth` as the starting order. It then finds the pairs whose
drawn shapes can overlap on the screen (the convex hull of the eight projected corners of each block,
found by a sweep over screen boxes) and every pair of touching blocks, and gives each pair a direction by
the projection-centre rule. The drawing order is a stable topological sort of `sortByDepth`'s order under
these directions: among the blocks that may be drawn next, the one earliest in `sortByDepth`'s order goes
first. Where today's order already satisfies every direction the result is today's order, so the drawing
calls do not change (Requirement 3.7); only pairs drawn in a wrong order move. A cycle, which disjoint
convex footprints seen from one point cannot form but rounding could, is broken by taking the earliest
remaining block. For touching pairs the rule reads:

- Two blocks are `Touching_Blocks` when their footprint polygons share part of an edge or a corner and do
  not overlap in area (the glossary's definition; computed with `propFootprintCorners` plus a segment/point
  intersection test — reusing the clip-geometry style already in `tilted-ground.ts`'s `clipSegment`/
  `clipPolygon`, no new geometry primitive).
- For a touching pair, the near/far order is decided per shared edge: the block whose centre lies on the
  eye side of the shared edge's line (same sign test `facesTowardsEye` already uses: `nx*(eye.x-mid.x) +
  ny*(eye.y-mid.y)`) is drawn after (nearer) the other, regardless of the two centres' raw depth. This
  matches painter's-algorithm practice for convex, non-overlapping, coplanar-base footprints and needs no
  new tie-break state — it is a local comparator, not a second global sort.
- The "eye" in the sign test is the projection centre described above. The same side test, on a
  separating line between two footprints that are apart, orders separate blocks that overlap on the
  screen (Requirement 3.2, 3.7).

**The pairwise reference check (Requirement 3.5 test design).** The property test does not reimplement
this rule to check it — that would test the implementation against itself. Instead it builds an
independent reference: for every unordered pair of blocks in the drawn set, and for every pair of their
projected faces (the triangulated side quads and top), decide independently of `Block_Drawing` whether face
A occludes any part of face B on screen (project both to 2D, check polygon overlap, and use world depth —
not screen depth — along the camera's view ray at the overlap region to decide which is nearer). The
reference check then asserts: wherever two faces overlap on screen, the drawing order recorded by
`RecordingCanvas` draws the nearer one later (on top). This is exactly the `Face_Order_Property` from the
glossary, checked the way Requirement 3.5 specifies — pairwise, after the fact, on the recorded calls —
rather than re-deriving `Block_Drawing`'s own sort order as the oracle.

### The shared `Block_Drawing` extraction

Before this spec, raised-block drawing is private to `TiltedView` (`drawRaisedBlocks`, `facesTowardsEye`,
`tracePolygon` — all module-private in `tilted-view.ts`) plus the ground-layer prop clipping helpers already
exported from `tilted-ground.ts` (`propFootprintCorners`, `footprintUnderNearClip`, `nearClipPropNotice`).
Extraction moves the three `tilted-view.ts` privates verbatim into the new `block-drawing.ts`, adds the
detail passes (windows, roof rim, shadow) as additional drawing steps inside the same per-block loop, and
keeps every existing import (`projectTilted`, `sortByDepth`, `eyeGroundPoint`, `propFootprintCorners`,
`footprintUnderNearClip`, `nearClipPropNotice`) as `block-drawing.ts`'s own imports from
`tilted-projection.ts` and `tilted-ground.ts`. `TiltedView`, the new tilted `FullMap` paint path and the new
tilted `Minimap` paint path all call `drawRaisedBlocks` with their own `TiltedGroundView` (camera + tilt +
optional focal distance) and `ResolvedBlockDetail`, so there is exactly one place that sorts, culls and
draws a raised block, satisfying the glossary's definition of `Block_Drawing` as "the one shared drawing
code" for all three views (Requirement 7.2's recorded-call equality is the direct test of this: with all
options false, `TiltedView`'s calls from `block-drawing.ts` are byte-for-byte what `tilted-view.ts` emitted
before the extraction).

**Window rows.** Drawn per visible side face, after that face's base fill, inside the same per-face loop
that `facesTowardsEye` already iterates. Row count is `Math.floor(height / 4)` (Requirement 4.2's floor
rule, floor height fixed at 4 world units); a face under 6 CSS pixels wide on screen (measured as the
screen distance between its two base corners) draws none (Requirement 4.6). Each row is two short filled
rectangles (plain marks, Requirement 4.1 — "no picture") positioned at even world-unit intervals up the
face and inset from both vertical edges, built from the same `base`/`top` projected corners
`drawRaisedBlocks` already computes, by linear interpolation along the face's base and vertical edges —
which keeps every mark inside the face's own projected quadrilateral by construction (Requirement 4.7's
containment property; no separate clip is needed because the interpolation parameters are kept in `[0,1]`
of the already-projected face). Fill colour: `style.raisedBlockWindowColor` (Requirement 4.5).

**Roof rim.** Drawn after the top face fill, as a second, smaller polygon: the footprint corners scaled
toward the footprint centroid by an inset of `min(1, shorterFootprintSide / 4)` world units (Requirement
5.2), projected the same way as the outer top face, then stroked (or filled, with the rim colour, and the
outer top redrawn around it — implementation picks whichever gives a crisp inset ring with the existing
`CanvasInterface`, most simply: fill outer top in `raisedBlockTopColor`, then fill the inset polygon in
`raisedBlockRoofRimColor`... but Requirement 5.3 is explicit that the *rim* carries `raisedBlockRoofRim` and
the *top* keeps `raisedBlockTop`, so the design fills the full top in `raisedBlockTopColor` first, then
strokes the inset polygon's outline in `raisedBlockRoofRimColor` with a thin width — an outline, not a
fill, so the rim reads as an inset line on top of the roof colour, not a second filled region that would
hide most of the roof colour). Because the inset is a uniform shrink of the same corner set used for the
top face, the rim polygon is always inside the top face's projected polygon for any positive inset less
than half the shorter side, which the `min(1, side/4)` rule guarantees, giving Requirement 5.6's
containment property directly from the construction. A top face whose shorter projected screen extent is
under 6 CSS pixels draws no rim (Requirement 5.5).

**Ground shadow.** One quadrilateral per block, drawn in a first pass over all blocks, strictly before any
block's own faces (Requirement 6.1, 6.5 lower bound "after road fills" — the shadow pass happens inside
`drawRaisedBlocks`, which is itself already called after `drawTiltedRoadFills`/`drawRoadFills` in every
caller, and strictly before the route line / destination marker / place markers / player marker, which are
drawn by the callers after `drawRaisedBlocks` returns, matching Requirement 6.5's upper bound without any
new ordering code). The shadow footprint is the block's own footprint corners offset by a fixed **world**
vector of length `0.5 * height` in the `(+1, +1)` world direction, normalised (Requirement 6.2, 6.3) —
computed before projection, in world space, so camera rotation never changes the cast direction. Because
every block's shadow is drawn in the same early pass, before any block's walls or roof, no shadow can ever
paint over a neighbour's wall or roof face later in the frame (Requirement 6.6 falls out of the fixed
ordering, not a per-pair occlusion test). Fill colour `style.raisedBlockShadowColor`, an `#rrggbbaa` value
so the shadow is translucent over the ground and roads already drawn (Requirement 6.4). A block of height 0
casts a shadow of length 0, i.e. none (Requirement 6.7 — the same formula, no special case).

### Inverse tilted projection for picking

`unprojectTilted(screen, tiltAngleDegrees, camera, focalDistancePx?, heightWorldUnits = 0)` already exists
in `tilted-projection.ts` and is exactly the function Requirement 9.1 asks for: the inverse of
`projectTilted` at a given height, returning a `ViewError` for a screen point at or above the horizon row
(Requirement 8.10, 9.1). `FullMap.select` (today: hit-test markers in screen space via `worldToScreen`, then
`screenToWorld` + `snapToRoad` for a plain point, both flat-projection functions) gains a tilted branch:

```ts
// full-map.ts, inside select(), when this.tilted is true
const markers: HitPlace[] = [];
for (const place of this.map.places) {
  const screen = projectTilted({ x: place.x, y: place.y }, 0, this.tiltAngleDegrees, this.camera);
  if (isViewError(screen)) continue;             // off-screen or above horizon: not a candidate
  markers.push({ id: place.id, screenX: screen.x, screenY: screen.y });
}
const hit = hitTestPlace(markers, screenPoint, HIT_RADIUS_PX);   // unchanged tie-break: nearer, then id order
if (hit !== undefined) return this.deliver(...);

const world = unprojectTilted(screenPoint, this.tiltAngleDegrees, this.camera);  // height 0 (Req 9.1, 9.7)
if (isViewError(world)) return world;                                            // horizon: refuse, keep camera (Req 8.10)
const snapped = snapToRoad(this.map, world);      // unchanged flat-map logic from here down (Req 9.4)
```

Because place markers are projected with the *same* `projectTilted` call the drawing code uses
(`drawTiltedPlaceMarkers` in `tilted-ground.ts`, reused for the tilted Full_Map's place-marker layer), a tap
exactly at a marker's drawn screen position always finds that marker first — this is the "pick matches
draw" property (Requirement 9.6) by construction, not by a separate geometric argument, the same way the
flat `FullMap.select` already guarantees it today with `worldToScreen`. `unprojectTilted`'s existing
near-clip and horizon checks (`NEAR_CLIP_FRACTION`, the `denominator > 0` horizon test) are exactly the
round-trip domain Requirement 9.5 asks to hold within 0.001 world units — `projectTilted` then
`unprojectTilted` are algebraic inverses of the same `z = f + g·cos(t)` relation (see
`tilted-projection.ts`'s header comment), so the round trip is exact up to floating-point error, which the
existing `tilted-round-trip.test.ts` already measures for the Tilted_View's own camera; this spec extends
that test's camera generator to also build `FullMap`-shaped cameras (`rotationDegrees: 0`, since
Requirement 8.3 keeps north up) and ties it to `FullMap.select`'s new branch.

Requirement 9.7's rule — a tap on a roof or a wall still resolves to the ground point *of the tapped
screen pixel*, not of whatever world point is visually under that pixel on the raised surface — is exactly
what `unprojectTilted(..., heightWorldUnits = 0)` already computes (it only ever solves for the height-0
ground plane); the design adds no special-casing for taps that land visually on a building, and documents
this choice as a one-line rule in `views-api.md` per Requirement 9.7.

### `FullMap` and `Minimap` tilted drawing

```ts
// full-map.ts — new option surface
export interface FullMapOptions {
  // ...existing fields...
  tilted?: boolean;                 // default false (Req 8.1)
  tiltAngleDegrees?: number;        // 20–70, default DEFAULT_TILT_DEGREES (Req 8.8); ignored when !tilted
  blockDetail?: BlockDetailOptions; // Req 7.1; windows/roofRim meaningful only when tilted
}
```

`FullMap.paint` gains a branch: when `this.tilted` is false (today's path, unchanged — Requirement 8.9,
7.2), it calls `drawMapLayersCached` exactly as today. When true, it calls a new
`drawTiltedMapLayersCached`, built the same way `drawMapLayersCached` wraps `drawMapLayers`: a new
`draw-tilted-map-layers.ts` exports `drawTiltedBelowGroup` / `drawTiltedAboveGroup` / `drawTiltedRouteOverlay`
/ `drawTiltedPlayerLayer`, mirroring `draw-map-layers.ts`'s four groups but calling the `tilted-ground.ts`
point-by-point drawing functions (`drawTiltedGround`, `drawTiltedBlockedAreas`, `drawTiltedFlatProps`,
`drawTiltedRoadFills`/`drawTiltedRoadOutlines`/`drawTiltedBlockedRoadMarks`, `drawTiltedRouteLine`,
`drawTiltedDestinationMarker`, `drawTiltedPlaceMarkers`, `drawPlaceLabels` with a tilted projector, and
`drawRaisedBlocks` for the below group) instead of the flat camera-transform ones — the same split into
below/route/above/player groups the cache already expects (`StillKeyInputs`, `drawGroup`). `FullMap`'s
camera keeps `rotationDegrees: 0` always (Requirement 8.3); pan/zoom/fit math is untouched (it operates on
the same `Camera` object regardless of `tilted`, satisfying Requirement 8.4's "same commands and limits"
directly, since tilt only changes *how* the camera is painted, never how pan/zoom/fit compute the camera).
`Minimap` gets the matching `tilted` + `blockDetail` surface, but its tilted paint path always calls
`drawRaisedBlocks` with `windows: false, roofRim: false` regardless of the caller's `blockDetail` (Requirement
10.6) and only honours `shadow`, and its camera keeps `headingUpRotation` exactly as today (Requirement
10.2's "player's heading up").

### Still-layer cache

```ts
// still-layer-cache.ts
export interface StillKeyInputs {
  mapVersion: number;
  styleVersion: number;
  camera: Camera;
  pixelRatio: number;
  imagesSignature: string;
  destinationPlaceId?: string;
  tiltAngleDegrees?: number;   // NEW — absent (undefined) for the flat views, unchanged StoredKey shape otherwise
  blockDetailKey?: string;     // NEW — from blockDetailKey(), "" when blockDetail is not applicable
}
```

`storeKey`/`sameKey` gain the two new fields in the exact-equality comparison already used for every other
field, so a change in tilt angle or any block-detail option invalidates the layer exactly like a change in
`centerX` does today (Requirement 11.1, 11.3). When `tilted` is false both new fields are `undefined` on
every call, so `sameKey` behaves exactly as before for the flat path — no behaviour change for Room Finder
or the demo page (Requirement 7.9, 14.1). Because the route line, player marker and destination marker stay
outside the cached groups (today's `drawRouteOverlay`/`drawPlayerLayer`, now `drawTiltedRouteOverlay`/
`drawTiltedPlayerLayer`), a frame where only the route, player or destination changes still redraws only
those live layers and reuses the still layers — the same mechanism that already makes this true for the
flat views, now also true for the tilted ones because the key's new fields are unchanged across such a
frame (Requirement 11.2).

### The composite building generator (City Run)

```ts
// apps/city-run/src/building-generator.ts — pure, no @kit import besides PropData's shape
export type ShapeFamily = "l" | "u" | "tower-on-base" | "stepped-roof";

export interface BuildingSite {
  id: string;            // e.g. "bld-3-5"
  cx: number; cy: number; // centre of the block the building sits in (today's buildProps() grid cell centre)
  rotationDegrees: 0 | 90;
}

/** One generated building: 1 part (Simple_Building) or 2-4 parts (Composite_Building). */
export interface GeneratedBuilding {
  id: string;
  parts: PropData[];     // each part's id is `${building.id}-${partIndex}` (Requirement 1.8)
}

/** Builds every building of the city from the sites and a City_Seed, deterministically (Requirement 1.4). */
export function buildBuildings(sites: readonly BuildingSite[], seed: number): GeneratedBuilding[];
```

**Shape families.** Each family is a pure function `(site, rng) => PropData[]` returning 2–4 touching boxes
of unequal height, called only when the site is chosen (by the seeded `rng`) to be a `Composite_Building`:

- **L**: a wide low base box plus a narrower, taller box occupying one corner of the base footprint,
  sharing one full edge segment with the base (2 parts).
- **U**: a base box plus two taller "arm" boxes at opposite ends of one side, each sharing an edge segment
  with the base, leaving a notch between them (3 parts).
- **Tower on a wide base**: a wide low base box plus a narrower, taller tower box centred on top of (i.e.
  footprint strictly inside, sharing no full edge but touching per the glossary's corner/edge-share
  definition at its own base edges with the base's top-face projection — in practice: the tower footprint
  is placed so its edges lie exactly on the base footprint, satisfying `Touching_Blocks`) the base (2 parts).
- **Stepped roof**: three or four boxes of strictly increasing height, each inset from the previous and
  sharing a full edge with it, like a wedding cake (3–4 parts).

Each family keeps every part's footprint inside the site's single grid-cell budget (the same cell size
`buildProps()` already uses, `SPACING` from `city-layout.ts`), so composite buildings need no change to the
existing per-cell `NO_PROP_BLOCKS` placement logic (Requirement 1.6's "outside the footprint of every other
Building" is automatic because sites are the existing one-building-per-cell grid, and the generator itself
only ever places parts within one site's cell boundary, sharing no cell with another site).

**Seeded rng.** Reuses `createRng` (mulberry32, `apps/city-run/src/run/rng.ts`) seeded from the `City_Seed`.
For each site, in a fixed site order (row-major, matching `buildProps()`'s existing iteration order), the
generator draws: whether the site is Simple or Composite (weighted so the overall Simple fraction lands in
25–40%, Requirement 1.3 — a fixed per-site probability `p` tuned once so that for every seed the expected
fraction is inside the range with enough margin that the realised fraction over ~70–100 sites stays in
range with high probability, verified by the property test across seeds 0–99), which shape family (when
composite), each part's height (3–40 world units, Requirement 1.10) and the small per-family footprint
parameters (arm length, inset, step count). Every draw is one `rng()` call in a fixed sequence per site, so
the same seed reproduces the same map byte-for-byte (`JSON.stringify` of the same object graph — Requirement
1.4) and two different seeds almost certainly draw a different sequence and so a different Block list
(Requirement 1.5).

**Placement checks.** Before a generated building's parts are accepted, the generator checks (reusing
simple polygon/point helpers, no engine import needed since these are the same footprint-rectangle shapes
`propBounds`-style math already used in `kit/engine/src/views/visible-set.ts`, reimplemented locally to keep
`building-generator.ts` free of any `@kit` dependency per the "pure, no @kit import" boundary):

- every part's rotated rectangle footprint lies outside every `BlockedAreaData` polygon (reuses the same
  point-in-polygon test style as the engine's own `blocked-roads.ts`, written locally);
- every part's footprint lies outside every road's buffered centreline (`road.width / 2` plus a small
  margin, mirroring how `buildProps()` already keeps today's single boxes off the grid lines);
- every part's footprint lies outside every other building's site cell (automatic from the one-cell-per-site
  layout, checked anyway as a defensive assertion in the property test).

A site whose drawn shape would fail a check (only possible at the grid's lake/ridge edge cells, already
excluded via `NO_PROP_BLOCKS`) is treated as `NO_PROP_BLOCKS` already treats it today — skipped entirely,
no building emitted for that cell, matching today's behaviour for those cells exactly.

`city-layout.ts`'s `buildProps()` is replaced by a thin adapter that builds `BuildingSite[]` from the
existing grid-cell loop (same `cx`/`cy`/rotation logic, same `NO_PROP_BLOCKS` exclusion, same tree
placement — Requirement 1.7 keeps roads, places, blocked areas and trees untouched) and flattens
`buildBuildings(sites, seed).flatMap(b => b.parts)` plus the existing tree props into the final
`props: PropData[]` for `CityLayout`. The `City_Seed` (default 1, Requirement 12.1) threads from
`make-map.ts` through a new optional parameter on `layout`'s construction (today `layout` is a module-level
constant; it becomes a function `buildLayout(seed)` with the existing constant kept as `buildLayout(1)` for
backward-compatible imports in tests that import `layout` directly).

## Data Models

The map file format is unchanged (Requirement 2). A `Composite_Building`'s parts are ordinary `props`
entries:

```ts
// no new fields; existing PropData (kit/engine/src/types.ts), unchanged
interface PropData {
  id: string;            // "bld-3-5-0", "bld-3-5-1", ... (Requirement 1.8: building id + part index)
  kind: "building" | "house" | "tower" | "wall-block" | ...;
  x: number; y: number;
  width: number; height: number;       // footprint, ground size
  rotationDegrees: number;
  blockHeight?: number;                 // 3-40 world units for every generated part (Requirement 1.10)
}
```

```ts
// style.ts — ResolvedStyle gains three colour fields (Requirement 7.3)
interface ResolvedStyle {
  // ...existing fields...
  raisedBlockWindowColor: string;   // key "raisedBlockWindow"
  raisedBlockRoofRimColor: string;  // key "raisedBlockRoofRim"
  raisedBlockShadowColor: string;   // key "raisedBlockShadow", #rrggbbaa (carries alpha)
}
```

`STYLE_COLOR_FIELDS` gains three entries (`raisedBlockWindow`, `raisedBlockRoofRim`, `raisedBlockShadow`),
inserted immediately after `raisedBlockSide` to keep the existing `raisedBlock*` grouping in table order;
`STYLE_COLOR_KEYS.length` becomes 24 (was 21). `STYLE_LINE_KEYS` is unchanged — none of the three new keys
is a line style. `style-doc-drift.test.ts`'s "has 21 colour rows" assertion becomes 24, and its drift check
keeps passing unmodified in logic (only the fixture counts and the format document table change).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a
system — essentially, a formal statement about what the system should do. Properties serve as the bridge
between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Composite buildings are 2–4 touching, unequal-height, in-bounds blocks

For all City_Seeds (including every seed 0 to 99), every Composite_Building the City_Map_Script writes has
2 to 4 parts whose footprints are pairwise Touching_Blocks (or non-overlapping and separate), whose heights
are not all equal, whose heights each lie in 3 to 40 world units, and whose footprints each lie outside
every blocked area polygon, outside every road's buffered width, and outside every other Building's site.

**Validates: Requirements 1.1, 1.6, 1.10, 1.11**

### Property 2: Every shape family appears across the seed range

For the seeds 0 to 99 generated together, the union of shape families used across all Composite_Buildings
produced includes the L shape, the U shape, the tower-on-a-wide-base shape and the stepped-roof shape.

**Validates: Requirements 1.2**

### Property 3: Simple-building share stays in range

For all City_Seeds (sampled across 0 to 99), the fraction of Buildings written as Simple_Buildings (exactly
one part) lies between 25% and 40%.

**Validates: Requirements 1.3**

### Property 4: Same seed, same output; different seeds, different output

For any City_Seed, running the City_Map_Script twice gives byte-identical Map_File text; for any two
different City_Seeds, the written Block lists differ.

**Validates: Requirements 1.4, 1.5**

### Property 5: Block ids trace back to their building

For all generated Blocks, the id contains both an identifier of the Building it belongs to and an
identifier of its part, and no two Blocks of the whole map share an id.

**Validates: Requirements 1.8**

### Property 6: Generated maps load cleanly

For all City_Seeds, loading the written Map_File with the Engine's unchanged loader succeeds, reports
format version 1, and raises no notice beyond the set the pre-feature map already raised for the same
roads, places, blocked areas and style.

**Validates: Requirements 1.9, 2.1**

### Property 7: Generated props use only existing fields

For all City_Seeds, every generated Block is a `props` entry using only the fields `PropData` already
defines (`id`, `kind`, `x`, `y`, `width`, `height`, `rotationDegrees`, `blockHeight`), with no other key.

**Validates: Requirements 2.2**

### Property 8: Face order holds for touching and separate blocks alike

For all generated sets of 2 to 4 Blocks (touching or separate), generated cameras (north-up and rotated)
and tilt angles from 20 to 70 degrees, an independent pairwise reference check over every pair of projected
faces finds no face drawn before a face that occludes it and lies nearer the eye at the overlap.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

### Property 9: Window row count follows the floor-height rule and stays inside its face

For all generated Blocks and cameras with `windows` true, the number of Window_Rows drawn on a visible side
face equals the block height divided by 4, rounded down (0 when the height is under 4, and 0 when the
face's projected screen width is under 6 CSS pixels), and every drawn Window_Row's points lie inside the
projected quadrilateral of that face.

**Validates: Requirements 4.2, 4.3, 4.4, 4.6, 4.7**

### Property 10: Roof rim is inset correctly and stays inside the top face

For all generated Blocks and cameras with `roofRim` true, the Roof_Rim is inset from the footprint edge by
the lesser of 1 world unit and a quarter of the shorter footprint side, its projected points lie inside the
projected top face, and no rim is drawn when the top face's shorter projected screen extent is under 6 CSS
pixels.

**Validates: Requirements 5.2, 5.5, 5.6**

### Property 11: Shadows are cast in a fixed world direction, sized by height, and drawn before any block

For all generated Blocks and cameras (any rotation) with `shadow` true, every Ground_Shadow is cast toward
the fixed world direction `(+1, +1)` regardless of camera rotation, has a length of `0.5 * height` world
units (0 when the height is 0, so no shadow is drawn), and every shadow's draw call precedes every block's
own wall and roof draw calls in the recorded order.

**Validates: Requirements 6.2, 6.3, 6.6, 6.7**

### Property 12: North stays up and the camera anchor is preserved under tilt

For all generated tilted Full_Map cameras and pan or zoom operations, the camera's `rotationDegrees` stays
0 before and after the operation, the world point under the pointer at the start of a pan stays under the
pointer afterward within 0.001 CSS pixels, and the world point under a zoom anchor stays under it within
0.001 CSS pixels.

**Validates: Requirements 8.3, 8.5, 8.6**

### Property 13: Fit covers the whole extent under tilt

For all generated map extents, after `fit()` on a tilted Full_Map, projecting every extent corner (at
height 0) onto the screen lands within the viewport bounds. (Fix_Round: Property 26 adds the tight-fit
and block-height part; this property stays as written.)

**Validates: Requirements 8.7**

### Property 14: Tilt angle range is enforced

For all numbers given as `tiltAngleDegrees` to a tilted Full_Map, the view accepts the value exactly when
it is 20 to 70 inclusive, and otherwise returns a `ViewError` naming the field; an absent value resolves to
the Tilted_View's default.

**Validates: Requirements 8.8**

### Property 15: Projection and picking round-trip under tilt

For all generated tilted Full_Map cameras and ground points on the near side of the horizon, projecting the
point to the screen and then picking it back (the inverse projection at height 0) returns a point within
0.001 world units of the original; for all generated places, cameras and tilt angles, tapping the screen
point at which a place's marker is drawn selects that place.

**Validates: Requirements 9.1, 9.5, 9.6, 9.7**

### Property 16: Place selection breaks ties by screen distance then id

For all generated pairs of place markers both within the hit radius of a tapped screen point on a tilted
Full_Map, the selected place is the one nearer to the tapped point on the screen, and when the two
distances differ by less than the existing tie tolerance, the place with the lower id is selected.

**Validates: Requirements 9.3**

### Property 17: A tap that misses every marker snaps to the nearest road point

For all generated tilted Full_Map taps that hit no place marker, the chosen destination point equals the
nearest usable-road point to the tap's ground point, refused when farther than the same limit the flat
Full_Map uses.

**Validates: Requirements 9.4**

### Property 18: A point above the horizon is refused without changing the camera

For all generated tilted Full_Map cameras and screen points at or above the horizon row, `select` returns a
view error and the camera object afterward equals the camera object before.

**Validates: Requirements 8.10**

### Property 19: The minimum-size rule holds for the tilted minimap

For all viewport sizes, a tilted Minimap below 40 by 40 CSS pixels draws nothing and raises the existing
too-small notice, and a tilted Minimap at or above that size draws.

**Validates: Requirements 10.4**

### Property 20: The minimap never draws windows or a roof rim, and draws shadows only when asked

For all generated block-detail option combinations on a tilted Minimap, the recorded drawing calls include
no window-coloured mark and no roof-rim-coloured stroke, and include a shadow-coloured fill if and only if
the `shadow` option is true.

**Validates: Requirements 10.6**

### Property 21: The still-layer key changes exactly when a cache-relevant input changes

For all pairs of draw states that differ in at least one of camera, tilt angle or a block-detail option,
the stored `StillKeyInputs` differ and the still layers are redrawn; for all pairs that differ only in
position, route or destination, the stored below/above keys are equal and the still layers are reused while
the live layers (route line, destination marker, player marker) redraw.

**Validates: Requirements 11.1, 11.2, 11.3**

### Property 22: The style colour rule covers the three new keys

For all candidate values given for `raisedBlockWindow`, `raisedBlockRoofRim` or `raisedBlockShadow`, the
resolved colour equals the given value exactly when it is a usable colour (`#rgb`, `#rrggbb` or
`#rrggbbaa`), and otherwise equals the documented default and raises the existing style notice naming the
key.

**Validates: Requirements 7.3, 7.4, 7.5**

### Property 23: With every detail option off, the Tilted_View's drawing calls are unchanged

For all existing test maps, drawing a Tilted_View with `blockDetail` absent (or every field false) produces
exactly the recorded canvas calls it produced before this feature, except for the maps in the
Changed_Test_List whose old order broke the Face_Order_Property and was corrected by the projection-centre
rule.

**Validates: Requirements 3.7, 7.2**

### Property 24: A Room Finder route-link change applies the same way on load and in place

For all generated pairs of place ids drawn from the floor's room set (some valid on the floor, some not),
dispatching a hash change to `#from=<a>&to=<b>` applies the same outcome `applyRouteLink` already gives on
load: a valid id sets that half and an invalid id is told in plain words and dropped, without reloading the
page.

**Validates: Requirements 16.1, 16.2**

### Property 25: A drag keeps the grabbed ground point under the pointer

For all generated Full_Map cameras (flat and tilted, north-up), drag start points on the ground (near side of
the horizon) and pointer moves, panning with `from` set to the drag's start point leaves the ground point
that was under the start point under the moved pointer within 0.001 CSS pixels; and for all drag event
sequences fed to the input state machine, the `from` argument passed to `FullMap.pan` equals the pointer
start point of the drag, while a keyboard pan passes the viewport centre.

**Validates: Requirements 19.1, 19.2, 19.3, 19.4**

### Property 26: Fit under tilt fills the margin box and stays inside it

For all generated map extents (with block heights), canvas sizes and tilt angles from 20 to 70, after `fit()`
on a tilted Full_Map the projected Fitted_Extent lies inside the Margin_Box (within the same small tolerance
used for the touch test), and in at least one direction pair (top and bottom, or left and right) both sides
touch the Margin_Box edges within that tolerance.

**Validates: Requirements 21.1, 21.2, 21.5**

## Error Handling

- **Bad `tiltAngleDegrees` on `FullMap`/`Minimap` (new, mirrors the existing `TiltedView` rule):** a value
  outside 20–70 or non-finite returns the existing `validateTilt` `ViewError`, naming the field; the
  previous angle (or the default, at construction) is kept.
- **Bad `blockDetail`:** not an object, or a field present but not boolean, returns the existing
  `outOfRange`-style `ViewError` naming `blockDetail`; construction is refused with nothing left mounted
  (the same "mounting order" discipline `mount.ts` already documents).
- **Unusable new style colour:** handled by the existing `resolveStyle` mechanism unchanged — the default
  is used and the existing Notice text format is reused, now also for the three new keys (Requirement 7.5).
- **Block under the near clip:** unchanged — `drawRaisedBlocks` reuses `footprintUnderNearClip` and
  `nearClipPropNotice` exactly as `TiltedView` does today, for all three views (Requirement 3.6).
- **Tilted `FullMap.select` above the horizon:** `unprojectTilted`'s existing horizon `ViewError` is
  returned as-is; `select` makes no change to `this.camera` before returning it (Requirement 8.10).
  Off-screen or near-clipped place markers are simply excluded from the marker candidate list (continue on
  `isViewError(screen)`), never thrown.
  the project build.
- **Generator placement failure (a site at a blocked-area/road edge where no shape fits):** the generator
  skips that site and emits no building for it, the same outcome `NO_PROP_BLOCKS` already gives today for
  those cells — never a half-built Building and never a Block that fails a placement check.
- **Map file format:** unchanged; a map that does not fit format version 1 is still refused by the existing
  loader with its existing plain-worded errors (Requirement 2; no new error path is introduced by this
  spec).

## Testing Strategy

**Unit and example tests** (specific scenarios, edge cases, non-regression):

- Recorded-call equality fixtures for Requirement 7.2/3.7/8.9/10.5/7.9/14.1/14.3 (Tilted_View, Full_Map,
  Minimap, demo page and Room Finder all unchanged when the new options are absent or false) — the house
  style already used throughout `kit/engine/tests/views/*.test.ts` with `RecordingCanvas`.
  - Oracle for these fixtures: the git history (the pre-feature call log, captured once as a snapshot before
    `drawRaisedBlocks` is extracted) — not a hand-written expected list, so the refactor itself cannot
    silently drift.
- `style-doc-drift.test.ts`, `style-colour-rule.test.ts`, `exports.test.ts`, `views-boundary.test.ts`,
  `steering-facts.test.ts` extended with the three new keys and (where applicable) the new exported names —
  doc/API-surface consistency, not PBT.
- `layer-order.test.ts`-style extension for the tilted below/above/route/player grouping, and for the
  shadow pass sitting after road fills and before the route line (Requirement 6.5).
- Default-colour fixed-value checks: `raisedBlockTop` unchanged, `raisedBlockRoofRim` differs in lightness
  from it, `routeLine` unchanged at `#0b4fb3` / `#06285c` (Requirements 5.4, 12.6).
  - City Run: `layout.props`/`buildBuildings` fixtures asserting roads, places, blocked areas and tree
  props are byte-identical to the pre-feature layout (Requirement 1.7), and the existing mission/places/
  routes/autopilot test suites pass unchanged (Requirement 12.7) because the engine-visible graph (nodes,
  roads, places, blocked areas) is untouched.
- Room Finder: the 375 px fit regression (Requirement 15) and the hash-change-with-no-link-part /
  self-triggered-write-guard edge cases (Requirement 16.3, 16.4) as targeted example tests alongside
  Property 24's generated id pairs.
- `tilted-criteria-26.test.ts`-style measured checks are extended, not replaced, to also run with
  `blockDetail` on, so the existing look-quality measurements stay meaningful with the richer drawing.

**Property tests** (`fast-check`, already the kit's library of choice — see `kit/engine/package.json`'s
`fast-check` dependency and the existing `tests/views/*-property*.test.ts`, `route-finder-optimality.test.ts`
etc.): every property above is implemented as one `fast-check` test, minimum 100 runs, tagged with a
comment of the form `// Feature: city-buildings, Property N: <text>` referencing this design, placed
alongside the files they exercise (`kit/engine/tests/views/block-drawing-*.test.ts`,
`kit/engine/tests/views/full-map-tilted-*.test.ts`, `kit/engine/tests/views/minimap-tilted-*.test.ts`,
`kit/engine/tests/views/still-layer-cache-tilted.test.ts`, `apps/city-run/tests/building-generator-*.test.ts`,
`apps/room-finder/tests/route-link-live.test.ts`). Generators:

- **Blocks/footprints:** reuse the existing `arbitraries.ts` prop/footprint generators
  (`kit/engine/tests/helpers/arbitraries.ts`) restricted to the four raised kinds, extended with a generator
  for *touching* footprint pairs (one footprint, then a second built by translating a copy along one of its
  own edges by a random fraction, guaranteeing an edge/corner share with no area overlap) for Properties 1
  and 8.
- **Cameras and tilt angles:** reuse the existing camera generator used by `tilted-round-trip.test.ts` and
  `full-map-camera.test.ts`, extended with a `tiltAngleDegrees` arbitrary in `[20, 70]` and, for Full_Map
  properties, constrained to `rotationDegrees: 0`.
- **City_Seeds:** `fc.integer({ min: 0, max: 99 })` for the properties that must hold "for all seeds 0 to
  99" (Property 1, 2), plus a wider `fc.nat()` range for determinism/difference properties that do not
  depend on the fixed range (Property 3, 4).
- **Place-id pairs for Room Finder:** drawn from the real floor's room id list plus a small set of invented,
  off-floor ids, so both the valid and invalid branches of Property 24 are exercised.

Both kinds of test are necessary: unit/example tests pin exact, specific outputs (the shared refactor must
not silently change one byte of existing output) while property tests give the "for all seeds / cameras /
footprints" coverage the requirements explicitly ask for (Requirement 1.11, 3.5, 4.7, 5.6, 8.5–8.7,
9.5–9.6). The `Default_Suite` (property + unit) is run with `vitest --run` under its existing 60-second
budget (Requirement 17.4/11.7); the `Route_Benchmark` and `Frame_Gate_Test` (browser, Playwright) stay
separate commands, unchanged in their pass/fail thresholds (Requirement 11.4, 11.5), and are re-measured
with `Block_Detail_Options` off and on for the report (Requirement 11.6).

## Fix Round Notes (task group 7, Requirements 18 to 21)

Added after the first review. No new files in the map format; no change to loader or types.

**Test speed (Requirement 18).** Each property keeps its `numRuns` (at least 100), its assertions and its
time limit. Only the generated cases shrink or the work per case drops.
- `kit/engine/tests/views/full-map-tilted-select.test.ts`, Property 15: fewer places and smaller maps per
  case, a small canvas, no per-case map build beyond what the assertion reads.
- `apps/city-run/tests/city-buildings-map.test.ts`, Property 4: build a small layout (few sites, few roads)
  per run through the same `buildLayout(seed)` path instead of the whole city; the same-seed and
  different-seed statements show the same on a small layout. The whole-city file check stays an example test.
- Every other test added in this spec is timed alone (`vitest --run <file>`, one file per call, the test
  name filter for single properties). Any 1 s or more is listed in the commit body and the report; a
  property test among them is fixed the same way. Three-suite timing is checked in the checkpoint (7.6).

**Drag (Requirement 19).** `FullMap.pan` already takes a `from` argument for the anchored ground point.
The input state machine reports the pointer start point with a drag, and the input binding passes it as
`from`. Keyboard pan keeps the viewport centre. The Node test drives the state machine and a `FullMap`
(flat and tilted) with generated drags and compares the ground point under the pointer before and after
(Property 25). One Playwright check does a real `page.mouse` drag on City Run's full map and compares the
ground point under the pointer through the page's test probe.

**Drive-keys (Requirement 20).** Cause first: read the failing run's trace and the page's first frames
(is the player moved before the car has a state, or does the key press land before the first frame?).
The cause goes into the commit body. If it is a race, the check waits on a page-reported state (for
example a ready flag in the test probe) and not on a timeout. The asked distance (5) stays unless the
commit body gives the reason.

**Tilted fit (Requirement 21).** The fit for a tilted Full_Map takes the Fitted_Extent as the map extent
corners at height 0 plus the same corners raised by the greatest block height, projects them through the
tilted projection at the current tilt, and picks the zoom and centre so the projected box fills the Margin_Box
(5 percent) on the limiting axis and is centred on the other. It runs on load, on every resize and for the
fit command, through the same function. A small tolerance (a fraction of a CSS pixel) is used in
Property 26 for the touch test; the inside test uses the same tolerance.

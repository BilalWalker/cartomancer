# Requirements Document

## Introduction

This spec is Block D2. In City Run every building is one plain box, the full map is flat and the minimap is flat, so the town looks like a field of cubes. This feature makes the town read as a town, in the kit's own look, in four parts:

- City Run's map script writes each building as two to four touching boxes of different heights, from a seeded generator (Requirements 1 and 2).
- The kit's tilted view draws touching boxes in the right order and adds window rows, a lighter roof with a thin inset rim, and a soft ground shadow, all behind options that default to today's output (Requirements 3 to 7).
- The kit's full map and minimap get an option to draw tilted with the same drawing code (Requirements 8 to 11).
- City Run turns the new options on, Room Finder keeps its flat plan, and speed stays within today's limits (Requirements 12 to 14).

Two Room Finder fixes ride along, each with its own commit and test (Requirements 15 and 16). Requirement 17 holds the working rules of this spec.

The map file format does not change. A building stays a set of ordinary `block` props (kind `building`, `house`, `tower` or `wall-block`) with a position, a size, a rotation and an optional `blockHeight`. The kit changes are options of the views, new style keys, and documents. Everything is original: no look, colour, name or screen layout of any existing game or product is copied, and none is named in the interface, the documents, the code or the report.

## Glossary

- **Kit_Views**: the views in `kit/engine/src/views/`: Minimap, Full_Map and Tilted_View.
- **Tilted_View**: the existing kit view that draws the map from a raised angle, centred on the player with the heading up.
- **Full_Map**: the existing kit view with pan, zoom, fit, click or tap selection and keyboard use, north up and flat.
- **Minimap**: the existing kit view, round and flat, that turns with the player.
- **Tilted_Full_Map**: the Full_Map when its `tilted` option is on: north up, drawn under the tilted projection, with raised blocks.
- **Tilted_Minimap**: the Minimap when its `tilted` option is on: a small tilted follow view with the player's heading up.
- **Block_Drawing**: the one shared drawing code that draws raised blocks (sorting, side faces, roofs, windows, shadows) for the Tilted_View, the Tilted_Full_Map and the Tilted_Minimap.
- **Block_Detail_Options**: the options `windows`, `roofRim` and `shadow`, each a boolean, default false, passed to a Kit_View through one `blockDetail` option object.
- **Block**: a prop of kind `building`, `house`, `tower` or `wall-block` that is drawn raised.
- **Touching_Blocks**: Blocks whose footprints share part of an edge or a corner and do not overlap in area.
- **Building**: in City Run, a group of one to four Blocks that belong together (the map file holds only the Blocks).
- **Composite_Building**: a Building of two to four Blocks of different heights.
- **Simple_Building**: a Building of exactly one Block.
- **Window_Row**: one horizontal band of window marks on a side face, drawn from the height of the Block.
- **Roof_Rim**: the thin inset outline drawn inside the top face of a Block.
- **Ground_Shadow**: the soft darker shape a Block casts on the ground towards one fixed world direction.
- **Face_Order_Property**: for any set of Touching_Blocks and any camera, no drawn face covers on the screen a face that is nearer to the eye.
- **Still_Layer_Cache**: the existing cache of the still layers of the Full_Map and the Minimap (`still-layer-cache.ts`).
- **Frame_Gate**: the existing kit gate that makes a frame due only when something changed.
- **City_Map_Script**: `apps/city-run/scripts/make-map.ts` with the pure code it calls (`map-builder.ts`, `city-layout.ts`).
- **City_Seed**: the whole number that drives the seeded generator of the City_Map_Script.
- **Map_File**: `apps/city-run/maps/city.map.json`.
- **Style_Key_List_Test**: the existing test that fails when the style keys or defaults in `kit/engine/docs/map-file-format.md` differ from `style.ts`.
- **Frame_Gate_Test**: the existing City Run browser check of frame time and the existing kit check of view frame time on the 5,000-road map.
- **Route_Benchmark**: the existing benchmark of route time on the generated 5,000-road map.
- **Room_Finder**: the application in `apps/room-finder/`.
- **Route_Link**: the `#from=<id>&to=<id>` part of the Room_Finder address.
- **Engine_Word_Bans**: the existing checks on the words that engine source and engine messages may not use.
- **Changed_Test_List**: the list, in the report, of every existing test changed on purpose, with the reason for each.
- **Fix_Round**: task group 7, added after the first review of groups 1 to 6; it holds Requirements 18 to 21.
- **Slow_Test**: a test added in this spec that takes 1 second or more when run alone.
- **Drag**: a pointer press, move and release on the Full_Map that pans the map.
- **Drag_Handling**: the kit's input state machine (`input-state-machine`) and the input binding that feeds it to the Full_Map.
- **Fitted_Extent**: the map extent, with the heights of the raised Blocks included, that the fit command puts on the screen.
- **Margin_Box**: the canvas rectangle inset by the existing 5 percent fit margin on each side.

## Requirements

### Requirement 1: Buildings made of parts

**User Story:** As a player, I want buildings with different shapes and heights, so that the town does not look like a field of cubes.

#### Acceptance Criteria

1. THE City_Map_Script SHALL write each Composite_Building as 2 to 4 Blocks whose footprints are Touching_Blocks and whose heights are not all equal.
2. THE City_Map_Script SHALL produce at least these four shape families: an L shape, a U shape, a tower on a wide base, and a stepped roof.
3. THE City_Map_Script SHALL write between 25% and 40% of all Buildings as Simple_Buildings.
4. WHEN the City_Map_Script runs twice with the same City_Seed, THE City_Map_Script SHALL write identical Map_File content.
5. WHEN the City_Map_Script runs with two different City_Seeds, THE City_Map_Script SHALL write different Block lists.
6. THE City_Map_Script SHALL keep every Block outside every blocked area, outside every road's width, and outside the footprint of every other Building.
7. THE City_Map_Script SHALL leave the roads, the places, the blocked areas (parks, lake and ridge) and the trees as they are today.
8. THE City_Map_Script SHALL give every Block an id that names its Building and its part, so that one Building can be found in the Map_File.
9. THE City_Map_Script SHALL write the Map_File so that it loads in the Engine with no loader error and with no notice that was not present before this feature.
10. THE City_Map_Script SHALL give every Block a height of 3 to 40 world units.
11. FOR ALL City_Seeds from 0 to 99 (generated), THE City_Map_Script SHALL write a Map_File whose Blocks satisfy criteria 1, 6 and 10.

### Requirement 2: The map file format does not change

**User Story:** As a kit user, I want existing maps and tools to keep working, so that this feature costs me nothing.

#### Acceptance Criteria

1. THE Engine SHALL load the new Map_File with the unchanged loader and the unchanged format version 1.
2. THE Map_File SHALL hold Blocks only as props with the fields that format version 1 already defines.
3. THE kit SHALL make no change to `kit/engine/src/types.ts` fields of the map data and no change to the loader.
4. FOR ALL maps accepted by the loader before this feature, THE Engine SHALL accept the same map after this feature (round-trip: load, save, load gives the same map).

### Requirement 3: Touching blocks sort correctly

**User Story:** As a player, I want touching boxes to look like one solid building, so that no wall is drawn over a nearer wall.

#### Acceptance Criteria

1. THE Block_Drawing SHALL draw Touching_Blocks so that the Face_Order_Property holds.
2. THE Block_Drawing SHALL draw the faces of Blocks that do not touch in an order that keeps the Face_Order_Property.
3. THE Block_Drawing SHALL draw no side face that lies between two Touching_Blocks and is hidden by them completely.
4. WHEN two Touching_Blocks have different heights, THE Block_Drawing SHALL draw the exposed part of the taller block's side face above the lower block's roof.
5. FOR ALL generated sets of 2 to 4 Touching_Blocks, generated cameras (north-up and rotated) and tilt angles from 20 to 70 degrees, THE Block_Drawing SHALL hold the Face_Order_Property, checked against a plain pairwise reference check on the recorded drawing calls.
6. IF a Block cannot be placed on the screen (a corner under the near clip), THEN THE Block_Drawing SHALL skip that Block and report the notice the Tilted_View reports today.
7. WHERE every Block_Detail_Option is false, THE Block_Drawing SHALL keep today's order and today's drawing calls wherever today's order already satisfies the Face_Order_Property; WHERE two Blocks overlap on the screen and today's order draws them in a wrong order, THE Block_Drawing SHALL order them by the projection-centre rule (the Block on the projection centre's side of a line that separates the two footprints is drawn later), whether the Blocks touch or not.

### Requirement 4: Window rows

**User Story:** As a player, I want windows on the walls, so that a tall building reads as tall.

#### Acceptance Criteria

1. WHERE the option `windows` is true, THE Block_Drawing SHALL draw Window_Rows on each visible side face as plain darker stripes or small rectangles and no picture.
2. WHERE the option `windows` is true, THE Block_Drawing SHALL draw a number of Window_Rows that is the block height divided by the floor height, rounded down, where the floor height is 4 world units.
3. WHERE the option `windows` is true and the block height is under 4 world units, THE Block_Drawing SHALL draw no Window_Row on that Block.
4. THE Block_Drawing SHALL keep every Window_Row inside its side face.
5. THE Block_Drawing SHALL draw Window_Rows with a new style colour key `raisedBlockWindow`.
6. WHILE a side face is under 6 CSS pixels wide on the screen, THE Block_Drawing SHALL draw no Window_Row on that face.
7. FOR ALL generated Blocks and cameras, THE Window_Rows of a face SHALL lie inside the projected quadrilateral of that face (containment property).

### Requirement 5: Roofs with a rim

**User Story:** As a player, I want roofs that look lighter than walls, so that I can tell a roof from a wall.

#### Acceptance Criteria

1. WHERE the option `roofRim` is true, THE Block_Drawing SHALL draw the top face of a Block in the roof colour and SHALL draw a Roof_Rim inset from the top face edge.
2. WHERE the option `roofRim` is true, THE Block_Drawing SHALL inset the Roof_Rim by 1 world unit, or by a quarter of the shorter footprint side when that is less.
3. THE Block_Drawing SHALL draw the roof with the style key `raisedBlockTop` and the Roof_Rim with a new style colour key `raisedBlockRoofRim`.
4. WHERE the option `roofRim` is true, THE default `raisedBlockTop` colour SHALL be unchanged and THE default `raisedBlockRoofRim` colour SHALL differ from it in lightness.
5. WHILE the top face of a Block is under 6 CSS pixels in its shorter screen extent, THE Block_Drawing SHALL draw no Roof_Rim.
6. FOR ALL generated Blocks and cameras, THE Roof_Rim SHALL lie inside the projected top face (containment property).

### Requirement 6: Ground shadows

**User Story:** As a player, I want soft shadows under buildings, so that they stand on the ground.

#### Acceptance Criteria

1. WHERE the option `shadow` is true, THE Block_Drawing SHALL draw one Ground_Shadow per Block before any Block is drawn (the order is fixed by criterion 5).
2. WHERE the option `shadow` is true, THE Block_Drawing SHALL cast every Ground_Shadow towards the same fixed world direction, the positive x and positive y direction, whatever the camera rotation.
3. WHERE the option `shadow` is true, THE Block_Drawing SHALL give each Ground_Shadow a length in world units equal to 0.5 times the block height.
4. THE Block_Drawing SHALL draw the Ground_Shadow with a new style colour key `raisedBlockShadow` that carries an alpha value (`#rrggbbaa`).
5. THE Block_Drawing SHALL draw every Ground_Shadow after the road fills and before the route line, so that no Ground_Shadow darkens the route line, the destination marker, a place marker, the player marker or a place label.
6. WHEN two Blocks touch, THE Block_Drawing SHALL draw their shadows so that a shadow does not darken the side face or roof of a neighbouring Block.
7. IF the block height is 0, THEN THE Block_Drawing SHALL draw no Ground_Shadow for that Block.

### Requirement 7: Options, style keys and documents

**User Story:** As a kit user, I want the new drawing behind options, so that my existing maps look exactly as before until I choose otherwise.

#### Acceptance Criteria

1. THE Kit_Views SHALL take a `blockDetail` option with the Block_Detail_Options, and SHALL treat an absent option and an absent field as false.
2. WHEN all Block_Detail_Options are false, THE Tilted_View SHALL make the same drawing calls as before this feature for every map in the existing tests (recorded-call equality), except for the maps listed in the Changed_Test_List because the ordering correction of Requirement 3.7 changes their order.
3. THE kit SHALL add the colour keys `raisedBlockWindow`, `raisedBlockRoofRim` and `raisedBlockShadow` to `style.ts`, to the tables of `kit/engine/docs/map-file-format.md` with their defaults, and to the key lists of `kit/.kiro/steering/engine-api.md`.
4. THE Style_Key_List_Test SHALL cover the new keys and SHALL pass without being loosened.
5. IF a style colour is not usable, THEN THE Kit_Views SHALL use the default and report the notice that the existing style rule reports.
6. THE kit SHALL state each new option in `kit/engine/docs/views-api.md`, in one line each, with its default.
7. THE kit SHALL keep the statements in `kit/.kiro/steering/` true, including the count of colour keys and the style key list.
8. THE new default colours SHALL be an original palette of warm walls and light roofs, with the route line colour unchanged.
9. THE demo page and Room_Finder SHALL draw as before when they do not opt in.

### Requirement 8: Tilted full map

**User Story:** As a player, I want the full map in the raised view too, so that the whole town reads as a town.

#### Acceptance Criteria

1. THE Full_Map SHALL take an option `tilted`, default false.
2. WHERE `tilted` is true, THE Full_Map SHALL draw ground, roads, route line, markers, place names and Blocks with the Block_Drawing, the same code the Tilted_View uses.
3. WHERE `tilted` is true, THE Full_Map SHALL keep world north up the screen.
4. WHERE `tilted` is true, THE Full_Map SHALL keep pan, zoom, fit, follow, selection by click or tap, and keyboard use working with the same commands and limits as the flat Full_Map.
5. WHERE `tilted` is true, WHEN a pan input moves by a screen distance on the ground, THE Full_Map SHALL keep the ground point under the pointer at the start of the move under the pointer within 0.001 CSS pixels.
6. WHERE `tilted` is true, WHEN a zoom input is applied at an anchor point on the ground, THE Full_Map SHALL keep the ground point under the anchor under it within 0.001 CSS pixels.
7. WHERE `tilted` is true, THE Full_Map SHALL keep the fit command putting the whole map extent inside the viewport.
8. WHERE `tilted` is true, THE Full_Map SHALL take a `tiltAngleDegrees` option from 20 to 70, default the Tilted_View default, and SHALL return a plain-worded view error for a value out of range.
9. WHEN `tilted` is false or absent, THE Full_Map SHALL make the same drawing calls as before this feature.
10. IF the screen has a point that cannot be put on the ground (above the horizon), THEN THE Full_Map SHALL refuse to select there and SHALL leave the camera unchanged.

### Requirement 9: Picking under tilt

**User Story:** As a player, I want a tap on a place to pick that place, so that the tilt never sends me to the wrong place.

#### Acceptance Criteria

1. WHERE `tilted` is true, THE Full_Map SHALL turn a screen point into a ground point by the inverse of the tilted projection at height 0.
2. WHERE `tilted` is true, WHEN the screen point is the drawn position of a place marker, THE Full_Map SHALL select that place.
3. WHERE `tilted` is true, WHEN a screen point is within the marker hit radius of two place markers, THE Full_Map SHALL select the place nearer to the point on the screen and SHALL break a tie by the place id order.
4. WHERE `tilted` is true, WHEN a screen point is not on any place marker, THE Full_Map SHALL select the nearest road point to the ground point, within the limits the flat Full_Map uses.
5. FOR ALL generated cameras (centre, zoom, tilt) and ground points on the near side of the horizon, THE Full_Map SHALL project the ground point to the screen and pick back a ground point within 0.001 world units (round-trip property).
6. FOR ALL generated places, cameras and tilt angles, THE Full_Map SHALL select the place whose marker is drawn at the tapped screen point (pick-matches-draw property).
7. WHERE `tilted` is true, THE Full_Map SHALL take the ground point under a tap on a roof or a wall to be the ground point of the screen point, and SHALL document that rule in `kit/engine/docs/views-api.md`.
8. THE Full_Map SHALL give the keyboard focus order of places and announcements as the flat Full_Map does, the same text for the same place.

### Requirement 10: Tilted minimap

**User Story:** As a player, I want the minimap to show raised buildings if it reads well at its size, so that it matches the main view.

#### Acceptance Criteria

1. THE Minimap SHALL take an option `tilted`, default false.
2. WHERE `tilted` is true, THE Minimap SHALL draw a small tilted follow view with the player's heading up the screen and the player on the player row, using the Block_Drawing.
3. WHERE `tilted` is true, THE Minimap SHALL draw the route line, the player marker and the place markers.
4. WHERE `tilted` is true, THE Minimap SHALL keep the minimum size rule of 40 by 40 CSS pixels and its notice.
5. WHEN `tilted` is false or absent, THE Minimap SHALL make the same drawing calls as before this feature.
6. WHERE `tilted` is true, THE Minimap SHALL draw its Blocks without Window_Rows and without a Roof_Rim, because those marks are not readable at minimap size, and SHALL draw Ground_Shadows only when the `shadow` option is true.
7. THE report SHALL show a real-browser screenshot of the flat Minimap and a real-browser screenshot of the Tilted_Minimap at City Run's minimap size, and SHALL state which one City Run uses and why.

### Requirement 11: Cache and speed in the kit

**User Story:** As a maintainer, I want the new drawing to stay fast, so that frames stay smooth on the 5,000-road map.

#### Acceptance Criteria

1. WHERE `tilted` is true, THE Full_Map and THE Minimap SHALL keep using the Still_Layer_Cache for the still layers, with a Layer_Key that includes the tilt angle, the block detail options and the camera.
2. WHEN only the route, the player or the destination changes, THE Tilted_Full_Map and THE Tilted_Minimap SHALL redraw the live layers and SHALL NOT redraw the still layers.
3. WHEN the tilt angle, a block detail option or the camera changes, THE Still_Layer_Cache SHALL redraw the still layers.
4. THE Frame_Gate_Test SHALL keep its limits unchanged and SHALL pass.
5. THE Route_Benchmark SHALL keep its limit unchanged and SHALL pass.
6. THE report SHALL give the measured route time and the measured frame time of each view on the 5,000-road map before and after this feature, with the Block_Detail_Options off and on.
7. THE Default_Suite SHALL run in under 60 seconds.

### Requirement 12: City Run uses the new look

**User Story:** As a player, I want the town to look like a town, so that driving through it is pleasant.

#### Acceptance Criteria

1. THE City_Map_Script SHALL write a new Map_File with Composite_Buildings and Simple_Buildings from the City_Seed 1.
2. THE City Run main view SHALL turn on `windows`, `roofRim` and `shadow`.
3. THE City Run full map overlay SHALL turn on `tilted` and the same Block_Detail_Options.
4. WHERE the Tilted_Minimap reads well at City Run's minimap size, THE City Run minimap SHALL turn on `tilted`.
5. IF the Tilted_Minimap does not read well at City Run's minimap size, THEN THE City Run minimap SHALL stay flat and THE report SHALL say so with a screenshot of each.
6. THE City Run palette file SHALL hold every new colour and SHALL keep warm walls, light roofs and the route colour `#0b4fb3` with its outline `#06285c`.
7. THE City Run missions, places, routes and autopilot tests SHALL pass without change, because roads and places do not change.
8. THE City Run texts, documents and code SHALL name no existing game or product and SHALL copy no look, colour or screen layout of one.
9. THE City Run layout SHALL work at 375 px width and the keyboard SHALL keep working everywhere.

### Requirement 13: Early real-browser look

**User Story:** As the owner, I want to see the first composite buildings in a real browser early, so that a bad look is caught before polish.

#### Acceptance Criteria

1. WHEN the first build that draws Composite_Buildings in the Tilted_View exists, THE team SHALL look at it in a real browser and keep one screenshot before the detail options are built.
2. THE report SHALL list what the early look found and what was changed because of it.
3. THE early look SHALL cover the main view and the full map overlay of City Run.

### Requirement 14: Room Finder stays flat

**User Story:** As a maintainer, I want Room Finder unchanged by this feature, so that its tests and look stay as they are.

#### Acceptance Criteria

1. THE Room_Finder full map SHALL stay flat and SHALL NOT pass `tilted` or `blockDetail`.
2. THE Room_Finder Default_Suite and E2E_Suite SHALL pass with no change other than those of Requirements 15 and 16.
3. THE kit demo page SHALL draw as before.

### Requirement 15: Room Finder fits the whole floor on a phone

**User Story:** As a visitor on a phone, I want to see the whole floor plan, so that no room is cut off at the top.

#### Acceptance Criteria

1. WHEN Room_Finder loads at a viewport width of 375 px, THE Room_Finder full map SHALL fit the whole floor, including the top edge of the floor plan, inside the canvas.
2. WHEN the canvas is resized, THE Room_Finder full map SHALL fit the whole floor again.
3. IF the canvas has no size, THEN THE Room_Finder SHALL wait and fit when the canvas has a size.
4. THE Room_Finder SHALL add a test that fails before the fix and passes after it, checking that the top of the floor extent is inside the canvas at 375 px on load and after a resize.
5. THE fix SHALL be one commit that holds the fix and its test.

### Requirement 16: Room Finder follows address changes

**User Story:** As a visitor, I want a new `#from=...&to=...` address to apply without a reload, so that a link pasted into the same tab works.

#### Acceptance Criteria

1. WHEN the Route_Link part of the address changes without a page reload, THE Room_Finder SHALL apply the new Route_Link as the page applies a Route_Link on load.
2. IF the new Route_Link names a place that is not on the floor, THEN THE Room_Finder SHALL tell the visitor in plain words and SHALL drop that half, as it does on load.
3. WHEN the new address has no Route_Link part, THE Room_Finder SHALL keep the current choice.
4. WHEN the page itself writes the Route_Link to the address, THE Room_Finder SHALL NOT apply it again.
5. THE Room_Finder SHALL add a test that fails before the fix and passes after it.
6. THE fix SHALL be one commit that holds the fix and its test.

### Requirement 17: Working rules of this spec

**User Story:** As the reviewer, I want small safe steps and an honest report, so that I can check each step.

#### Acceptance Criteria

1. THE work SHALL use at most 7 task groups and at most 21 commits, on branch `wip/build` only (groups 1 to 6 and commits 1 to 14 as first planned, then the Fix_Round: group 7 and commits 15 to 21).
2. THE kit changes SHALL each come with their own tests and API document lines, in the same commit as the code.
3. THE kit engine source SHALL pass the Engine_Word_Bans.
4. THE work SHALL skip no test, raise no time limit and loosen no threshold.
5. THE work SHALL change an existing test only where behaviour changed on purpose, and THE report SHALL list each in the Changed_Test_List.
6. EACH commit SHALL build and pass the Default_Suite, with a subject `Area: what changed` of at most 72 characters and a body wrapped at 72 characters that says why and how it was verified, with no attribution line.
7. THE work SHALL aim at 150 credits and SHALL stop and report at 180.
8. IF the work finds something in the scope too big for the budget, THEN THE report SHALL say so plainly and SHALL name the part that was cut or not done.
9. AT the end, THE report SHALL give real `git status` output, the commit list, test results with time, the speeds before and after, and what was not done or not verified.

### Requirement 18: Property tests of this spec run fast

**User Story:** As a maintainer, I want every test added in this spec to be quick, so that three suites run at once without timeouts.

#### Acceptance Criteria

1. THE property tests added in this spec SHALL each run in under 1 second when run alone, with the same number of runs (at least 100), the same assertions and the same time limit as before.
2. THE Fix_Round SHALL make a slow property test fast only by smaller generated cases or less work per case, and SHALL NOT raise a timeout, lower a number of runs or loosen a threshold.
3. THE Fix_Round SHALL make Property 15 in `kit/engine/tests/views/full-map-tilted-select.test.ts` run in under 1 second alone.
4. THE Fix_Round SHALL make Property 4 in `apps/city-run/tests/city-buildings-map.test.ts` run in under 1 second alone, by building a small layout per run instead of the whole city, which shows the same thing.
5. THE Fix_Round SHALL time every other test added in this spec alone, and THE report SHALL list each Slow_Test with its time.
6. IF a Slow_Test is a property test, THEN THE Fix_Round SHALL fix it under criterion 2.
7. WHEN the engine, City Run and Room Finder suites run at the same time in three rounds, THE suites SHALL show no test timeout of 5 seconds in any round.

### Requirement 19: Dragging the full map keeps the ground under the pointer

**User Story:** As a player, I want the map to follow my mouse during a drag, so that the spot I grabbed stays under the pointer.

#### Acceptance Criteria

1. WHEN a Drag moves the pointer on the flat Full_Map, THE Full_Map SHALL keep the ground point under the pointer at the start of the Drag under the pointer within 0.001 CSS pixels.
2. WHEN a Drag moves the pointer on the Tilted_Full_Map, THE Full_Map SHALL keep the ground point under the pointer at the start of the Drag under the pointer within 0.001 CSS pixels.
3. WHEN the Drag_Handling reports a Drag, THE Drag_Handling SHALL pass the pointer start point of the Drag to `FullMap.pan` as the `from` argument.
4. WHEN a pan comes from the keyboard, THE Drag_Handling SHALL keep using the viewport centre as the `from` point.
5. THE kit SHALL test criteria 1 to 4 in Node with a property test or an example test.
6. THE kit SHALL check one real mouse Drag in a browser, flat or tilted, and the check SHALL fail when the ground point moves away from the pointer.

### Requirement 20: The drive-keys check is not flaky

**User Story:** As a reviewer, I want the City Run drive-keys check to pass every time for a stated reason, so that a pass means something.

#### Acceptance Criteria

1. THE Fix_Round SHALL find the cause of the failure of `apps/city-run/e2e/drive-keys.spec.ts` at line 24 (moved 2.3 against a limit of 5), and SHALL write the cause down in the commit body before the check is changed.
2. IF the check races the first frames, THEN THE check SHALL wait on a state that the page reports and SHALL NOT wait on time.
3. THE check SHALL keep the distance it asks for, and SHALL change it only when the commit body states the reason.
4. WHEN the check is run three times in a row, THE check SHALL pass each time.

### Requirement 21: The tilted view fits the city to the canvas

**User Story:** As a player, I want the tilted town to fill the screen, so that no large empty bands sit above and below it.

#### Acceptance Criteria

1. WHILE `tilted` is true, THE Full_Map SHALL fit the Fitted_Extent, which includes the heights of the raised Blocks, inside the Margin_Box.
2. WHILE `tilted` is true, THE Full_Map SHALL make the projected Fitted_Extent touch the Margin_Box within a small tolerance on at least one axis in each direction pair (top and bottom, or left and right) and SHALL keep the projected Fitted_Extent inside the Margin_Box.
3. WHEN the City Run full map overlay loads with `tilted` true, THE Full_Map SHALL fit as in criteria 1 and 2.
4. WHEN the canvas is resized, THE Full_Map SHALL fit again as in criteria 1 and 2.
5. WHEN the fit command runs under tilt, THE Full_Map SHALL fit as in criteria 1 and 2.
6. THE City Run full map overlay SHALL show no large empty band above or below the city after criteria 3 and 4.
7. THE kit SHALL test criteria 1 and 2 with a property test, and SHALL test criteria 3 and 4 with an example or browser check.

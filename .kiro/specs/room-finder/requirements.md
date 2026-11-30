# Requirements Document

## Introduction

Room Finder is an indoor guide for one floor of an invented building, in `apps/room-finder/`. The visitor says where they are and where they want to go, from a searchable list or by tapping the floor plan. The page draws the route on the floor plan and lists short plain steps. There is no driving, no timer and no score. This is application 2 of the kit's Skeleton Crew entry (Block E). It is built from the kit's spec template `kit/.kiro/templates/new-application/`, and the write-up will say how that went, including the lessons City Run left open.

Room Finder uses the kit's engine and views through their public API only and does not change them. It must look and feel clearly unlike City Run, so that a reader sees one kit carrying two different applications. City Run is a tilted driving view with a minimap, a timer and a score on a dark page. Room Finder is a flat, north-up floor plan on a light page, with a list of steps, and no game.

A kit change is allowed only for a real defect found while building, and for one planned export, KE1: the engine exports its two turn helpers `classifyTurn` and `headingOfSegment` so that Room_Finder does not copy them (Requirement 15). One City Run fix rides along as its own task (Requirement 14). The only edits outside `apps/room-finder/` are that City Run fix, its test, the planned export KE1 with its doc lines and test, and any kit defect fix of Requirement 15.

## Glossary

- **Room_Finder**: the application in `apps/room-finder/`.
- **City_Run**: the application in `apps/city-run/`.
- **Engine**: the kit's `Engine` class from `kit/engine/`, used through its exported API.
- **Map_File**: the JSON file `apps/room-finder/maps/clinic.map.json`, in the kit's map file format version 1.
- **Floor_Plan_Picture**: the picture of the floor that Room_Finder draws itself (an original SVG file), used as the `backgroundPicture` of the Map_File.
- **Layout_Data**: the application's own data file that describes rooms, corridors, doors and closed ways; the Map_Script reads it.
- **Map_Script**: the small script that writes the Map_File and the Floor_Plan_Picture from the Layout_Data and the Palette_File.
- **Map_Builder**: the pure code the Map_Script calls to build the Map_File content.
- **Palette_File**: `apps/room-finder/src/palette.ts`, the one file that holds every colour of Room_Finder.
- **Room**: a place of the Map_File that a visitor can choose, with an invented name such as "Room 214".
- **Start_Spot**: the place or point where the visitor says they are.
- **Destination**: the Room the visitor wants to reach.
- **Visitor_Position**: the position Room_Finder feeds to the Engine; it has x, y and a heading.
- **Position_Step**: one move of the Visitor_Position by a fixed distance, made with an arrow key or a tap.
- **Chooser**: the page control that lets the visitor pick a Room by searching a list. There is one for the Start_Spot and one for the Destination.
- **Step_Builder**: the application's pure function that turns an Engine `Route` into a list of Steps.
- **Step**: one line of plain words with a distance, such as "Turn left and walk 12 m".
- **Step_List**: the ordered list of Steps shown on the page as real text.
- **Route_Link**: a link whose address fragment holds a Start_Spot and a Destination, so that the same route opens on another device.
- **Full_Map**: the Engine's full map view, mounted with `mountFullMap`; it is the only map view Room_Finder uses.
- **Voice_Layer**: the file `apps/room-finder/src/voice.ts`, the one place of Room_Finder's player-facing sentences, written in a calm, slightly dry front-desk voice.
- **Guidance_Sentence**: the sentence from `Engine.getGuidanceSentence`; it stays plain.
- **Live_Region**: the page element that announces changes to a screen reader.
- **Test_Probe**: the object `window.__roomFinder`, available only when the page is opened with the query `?test`.
- **Kit_Hooks**: the hooks in `kit/.kiro/hooks/`: `check-map-file` and `kit-tests-after-task`.
- **Default_Suite**: the application's Vitest tests, run with `npm test` inside `apps/room-finder/`.
- **E2E_Suite**: the application's Playwright checks, run with `npm run test:e2e` inside `apps/room-finder/`.
- **Kit_Defect**: an error in `kit/engine/` or the kit template found while building Room_Finder, as opposed to a missing feature.
- **Voice_Fix**: the City_Run change of Requirement 14.
- **Turn_Helpers**: the two engine functions `headingOfSegment(a, b)` and `classifyTurn(delta)` from `kit/engine/src/geometry.ts`, exported from `kit/engine/src/index.ts` by the planned kit change KE1.
- **KE1**: the planned kit change that exports the Turn_Helpers; one commit of its own, not a Kit_Defect.
- **Compare_Test**: the one file `apps/room-finder/tests/compare-with-city-run.test.ts`, which holds the voice-phrase disjointness test and the palette inequality test.
- **Template_Notes**: the "Template feedback" section of this spec's `design.md`.

## Engine support for indoor use

This section is read from `kit/engine/src/types.ts`, `kit/engine/docs/views-api.md` and the kit steering files. It lists what Room_Finder can rely on and what it cannot. The design repeats the list and marks each point as confirmed by a test or not yet checked.

Supported:

- **Corridors as roads.** A road has the kind `corridor`, a width and optional one-way. The style keys `road.corridor` (colour and line) exist.
- **Rooms as places.** A place has an id, a name, a category and a position. The Engine routes to a `placeId` or to a clicked point snapped to the nearest road.
- **Blocked ways.** A blocked area has the kind `wall`, `water` or `mountain` and a polygon. A road that crosses one is left out of routing, the Engine reports a notice, and the views mark the road. A route that cannot be found returns a `NoWayResult` with a reason and a plain message.
- **Floor plan as background.** The map file has an optional `backgroundPicture` with `ref`, `scale` and `opacity`. The views draw it when the application gives them an `images` lookup; the views never load pictures themselves, and a missing picture is a notice, not an error.
- **Full map view.** North-up, pan, zoom, fit, click or tap to select a place or a spot, keyboard input on the canvas, a `liveRegion` option, an `onSelect` option that hands the selection to the application, and the options `playerMarker` `"arrow"` or `"vehicle"`.
- **Guidance.** Distance left, next turn (left, right, turn back) with its distance, arrival, and a plain sentence, with the `distanceUnitLabel` option and `arrivalRadius` option. Rerouting with a margin and delay, and `getRerouteCount()`.
- **Views that wait.** A view mounted on a canvas of size 0 waits and starts drawing when the size becomes 1 to 16384 each way (K3 of City_Run).

Not supported, so Room_Finder does not offer it:

- **More than one floor.** The map format has no floor, level, stairs or lift. Room_Finder builds one floor and says so on the page. It adds no floors to the kit.
- **Locating a person indoors.** A browser cannot do it. The visitor says where they are.
- **A list of all turns of a route.** The Engine reports the next turn only. Room_Finder builds the full Step_List itself from `Route.parts` (Requirement 7).
- **Route options such as step-free.** A road has no such attribute. Room_Finder offers none.
- **Rotating minimap and tilted view for indoor use.** They exist in the kit and Room_Finder does not mount them.

## Requirements

### Requirement 1: Map and floor plan

**User Story:** As a visitor, I want a floor plan of one building, so that I can see where rooms and corridors are.

#### Acceptance Criteria

1. THE Room_Finder SHALL load the Map_File with `Engine.loadMap` from a text bundled into the build.
2. IF `Engine.loadMap` returns errors, THEN THE Room_Finder SHALL show the first error message in plain words through the Voice_Layer and SHALL show no map and no route.
3. THE Map_File SHALL describe one invented floor with invented room names, no real-world place name, no real address and no real-world map data.
4. THE Map_File SHALL contain at least 16 Rooms in at least 4 categories, roads of kind `corridor` only, at least one loop of corridors, and at least one blocked area of kind `wall` that crosses one corridor of that loop, so that the Engine leaves that corridor out and routes around it.
5. THE Map_File SHALL carry a `backgroundPicture` whose `ref` names the Floor_Plan_Picture.
6. THE Floor_Plan_Picture SHALL be an original picture drawn by the Map_Script from the Layout_Data, showing room outlines, door gaps and room names, so that picture and map cannot differ.
7. WHEN the Map_File is loaded, THE Engine SHALL be able to route from the entrance to every Room.
8. THE Map_Builder SHALL write the `style.colors` and `style.lineStyles` of the Map_File from the Palette_File, using the kit's style keys only.
9. THE Room_Finder SHALL include a script `npm run make-map` that writes the Map_File and the Floor_Plan_Picture from the Layout_Data, and a test that fails when either file differs from the Map_Builder output.
10. FOR ALL Map_File contents produced by the Map_Builder, saving with `JSON.stringify` and loading with `Engine.loadMap` SHALL produce an equal map (round-trip property).
11. WHERE the Map_File is later made in the maker, THE write-up SHALL say which map was made how; for this block THE write-up SHALL state that the map was written by the Map_Script from hand-written Layout_Data and traced over a picture the team drew.

### Requirement 2: One floor, said plainly

**User Story:** As a visitor, I want to know what the guide covers, so that I do not look for rooms on another floor.

#### Acceptance Criteria

1. THE Room_Finder SHALL show on the page, from the Voice_Layer, that the guide covers one floor only.
2. THE Room_Finder SHALL show on the page that a browser cannot find where a person is indoors, and that the visitor says where they are.
3. THE Room_Finder SHALL offer no choice of floor and SHALL NOT change any file under `kit/engine/` to add floors.

### Requirement 3: Choosing where I am and where I go

**User Story:** As a visitor, I want to pick my start and my destination from a searchable list or by tapping the map, so that I can set a route my own way.

#### Acceptance Criteria

1. THE Room_Finder SHALL show two Choosers, labelled "I am at" and "I want to go to", each with a text search field and a list of all Rooms.
2. WHEN the visitor types in a Chooser search field, THE Room_Finder SHALL show only the Rooms whose name or category contains the typed text, ignoring letter case, and SHALL say the number of matches in the Live_Region.
3. IF no Room matches the typed text, THEN THE Room_Finder SHALL show the no-match line of the Voice_Layer and keep the previous choice.
4. WHEN the visitor chooses a Room in the "I am at" Chooser, THE Room_Finder SHALL set the Visitor_Position to that Room's position and feed it to the Engine.
5. WHEN the visitor chooses a Room in the "I want to go to" Chooser, THE Room_Finder SHALL set the Destination with `Engine.setDestination` and show the route and the Step_List.
6. WHEN the visitor taps a Room or a spot on the Full_Map, THE Room_Finder SHALL receive the selection through the `onSelect` option and apply it to the Chooser that was last used, or to the Destination when none was used.
7. WHEN the visitor taps a spot that is not a Room, THE Room_Finder SHALL use the nearest point on a corridor that the Engine snaps to, and SHALL say in the Live_Region which point was chosen.
8. IF the Engine returns a `NoWayResult` for a Destination, THEN THE Room_Finder SHALL show the no-way line of the Voice_Layer with the Engine's plain reason, SHALL draw no route and SHALL show no Steps.
9. IF the Start_Spot and the Destination are the same Room, THEN THE Room_Finder SHALL say that the visitor is already there and SHALL show no route.
10. WHEN the Destination is reached, THE Room_Finder SHALL show the arrival line of the Voice_Layer with the Room name.

### Requirement 4: Moving the position

**User Story:** As a visitor, I want to move my position by tapping or with the arrow keys, so that the guide can follow me without any location sensor.

#### Acceptance Criteria

1. WHEN the visitor presses an arrow key with the focus on the position control, THE Room_Finder SHALL make one Position_Step along the corridors in that screen direction and call `Engine.feedPosition` once with the new position, the heading of the move and a timestamp from the frame loop.
2. THE Position_Step SHALL keep the Visitor_Position on a usable corridor and outside every blocked area.
3. WHEN the visitor taps a spot on the Full_Map while the "move me here" control is on, THE Room_Finder SHALL set the Visitor_Position to the snapped point and feed it to the Engine.
4. THE Room_Finder SHALL offer buttons "Step forward", "Step back", "Step left" and "Step right" that make the same Position_Step as the arrow keys.
5. WHEN the Visitor_Position leaves the route and stays away longer than the Engine's reroute delay, THE Room_Finder SHALL show the reroute line of the Voice_Layer, using `Engine.getRerouteCount()`.
6. WHILE the Visitor_Position stays on the route, THE Room_Finder SHALL show no reroute line.
7. FOR ALL sequences of Position_Steps from a Room, THE Visitor_Position SHALL stay finite, on a usable corridor and outside every blocked area (invariant property).
8. FOR ALL sequences of Position_Steps along the route, THE distance left from `Engine.getGuidance` SHALL never rise (property of the whole loop).
9. THE Room_Finder logic SHALL read no system clock; the caller SHALL pass the time in milliseconds.

### Requirement 5: Guidance display

**User Story:** As a visitor, I want to see how far I am from the destination and what to do next, so that I can walk without looking at the whole route.

#### Acceptance Criteria

1. WHILE a route exists, THE Room_Finder SHALL show the Guidance_Sentence and the distance left in one text block.
2. WHEN the Guidance_Sentence changes, THE Room_Finder SHALL announce it through the Live_Region politely.
3. THE Room_Finder SHALL set `distanceUnitLabel` to "m".
4. WHEN `Engine.getGuidance` reports `arrived`, THE Room_Finder SHALL show the arrival line and SHALL mark the last Step as done.
5. THE Room_Finder SHALL pass the Guidance_Sentence to the page unchanged and SHALL NOT put it into the Voice_Layer.

### Requirement 6: Floor plan view

**User Story:** As a visitor, I want the route drawn on the floor plan, so that I can see the way.

#### Acceptance Criteria

1. THE Room_Finder SHALL mount the Full_Map with `mountFullMap` once, on one canvas, and SHALL mount no minimap and no tilted view.
2. THE Room_Finder SHALL load the Floor_Plan_Picture, decode it, and give the Full_Map an `images` lookup before the first map frame.
3. IF the Floor_Plan_Picture cannot be loaded, THEN THE Room_Finder SHALL show the picture-missing line of the Voice_Layer and SHALL keep the corridors, Rooms and route working.
4. THE Room_Finder SHALL pass `onNotice` and `liveRegion` to the mount and show each notice message through the Voice_Layer.
5. IF the mount returns a `ViewError`, THEN THE Room_Finder SHALL show its message through the Voice_Layer and keep the Choosers and the Step_List working.
6. WHEN the page is resized, THE Room_Finder SHALL call `resize()` on the Full_Map handle.
7. WHEN the canvas is inside an area that was hidden or had size 0 and is shown, THE Room_Finder SHALL call `resize()` and the Full_Map SHALL draw the floor plan on the next frame without a new mount.
8. WHEN the page opens, THE Full_Map SHALL show the whole floor plan fitted to the canvas.
9. THE Room_Finder SHALL use no function of the engine or the views that is not exported by `kit/engine/src/index.ts`.
10. THE Room_Finder SHALL pass `playerMarker: "arrow"` and SHALL draw the Start_Spot and the Destination with the Engine's own markers.

### Requirement 7: Steps in plain words

**User Story:** As a visitor, I want a short list of plain steps, so that I can follow the route in words, with a screen reader or without looking at the map.

#### Acceptance Criteria

1. THE Step_Builder SHALL turn an Engine `Route` into a Step_List using the `Route.parts` geometry only, with one Step per turn of left, right or turn back, and with the walking distance before that turn, and SHALL join consecutive parts that go straight on into one distance. THE Step_Builder SHALL classify each turn with the Turn_Helpers exported by the engine (KE1) and SHALL NOT keep its own copy of them.
2. THE Step_Builder SHALL end the Step_List with an arrival Step that names the Destination.
3. THE Step_Builder SHALL take every sentence from the Voice_Layer and the distances from the route.
4. THE Room_Finder SHALL show the Step_List as an ordered list of real text, not drawn on the canvas.
5. WHEN the route is replaced after a reroute or a new Destination, THE Room_Finder SHALL replace the Step_List and SHALL announce in the Live_Region that the steps changed.
6. IF there is no route, THEN THE Room_Finder SHALL show no Steps and SHALL NOT keep the Steps of an older route.
7. FOR ALL generated routes, THE sum of the Step distances SHALL equal the route length within 0.01 world units (invariant property).
8. FOR ALL generated routes, THE Step_List SHALL have no more Steps than the number of turns plus the arrival Step (invariant property).
9. FOR ALL generated maps, THE Step_List of the mirrored map SHALL swap every "left" Step for a "right" Step and change nothing else (metamorphic property, using `mirrorMap`).
10. THE Step_Builder SHALL read no system clock and no DOM.

### Requirement 8: Link to the same route

**User Story:** As a visitor, I want a link that opens the same route on my phone, so that I can carry the directions with me.

#### Acceptance Criteria

1. WHEN a Start_Spot and a Destination are both set, THE Room_Finder SHALL offer a "Copy link" button and a read-only text field that shows the Route_Link.
2. THE Route_Link SHALL put the Start_Spot and the Destination in the address fragment as place ids, so that a static host sees no change of the page.
3. WHEN the page opens with a valid Route_Link, THE Room_Finder SHALL set the Start_Spot and the Destination from it and show the route and the Step_List without any further action.
4. IF the Route_Link names a place id that is not on the map, THEN THE Room_Finder SHALL show the unknown-place line of the Voice_Layer, SHALL ignore the unknown part and SHALL draw no route that does not arrive.
5. WHEN the Start_Spot or the Destination changes, THE Room_Finder SHALL update the address fragment without adding a history entry for each change.
6. IF the clipboard is not available, THEN THE Room_Finder SHALL leave the read-only text field selected and SHALL say in the Voice_Layer that the link can be copied by hand.
7. FOR ALL pairs of place ids of the Map_File, parsing the Route_Link built from them SHALL return the same pair (round-trip property).
8. FOR ALL texts, parsing the address fragment SHALL return a pair or a plain error and SHALL throw no exception (error condition property).

### Requirement 9: Look, one palette, different from City Run

**User Story:** As the owner, I want an original plain look that is clearly different from City Run, so that two unlike applications show what the kit can carry.

#### Acceptance Criteria

1. THE Palette_File SHALL hold every colour Room_Finder uses, for the map style keys and for the page.
2. THE Room_Finder SHALL set the page colours from the Palette_File as CSS custom properties at start.
3. THE Room_Finder SHALL draw every shape with canvas drawing, SVG or CSS and SHALL load no font file and no picture other than the Floor_Plan_Picture.
4. THE Room_Finder SHALL use a light page with dark text and a flat, north-up floor plan, and SHALL show no car marker, no timer, no score, no speed and no tilted view.
5. THE Palette_File SHALL share no colour value for page background, route line or text with the City_Run Palette_File, and the Compare_Test SHALL check it.
6. THE Room_Finder SHALL name no existing game or product in its code, text, documents, Map_File or Floor_Plan_Picture.
7. THE Room_Finder SHALL draw the room names of the Floor_Plan_Picture and the place labels of the Full_Map without hiding each other's text where the Engine gives a choice.

### Requirement 10: Contrast

**User Story:** As a visitor with low vision, I want text and controls that are easy to read, so that I can use the guide.

#### Acceptance Criteria

1. THE Palette_File text colours on their background colours SHALL have a contrast ratio of at least 4.5 to 1, and a test over every listed text and background pair SHALL fail when a pair falls below it.
2. THE Palette_File colours of focus rings, control borders and the route line against the page or floor plan background they sit on SHALL have a contrast ratio of at least 3 to 1, and a test SHALL fail when a pair falls below it.
3. THE Room_Finder SHALL NOT use colour alone to tell the route, a blocked corridor and a Room apart; the blocked corridor SHALL use a dashed line and the route SHALL use a thicker line.
4. THE E2E_Suite SHALL check the contrast of the rendered text on the page at 1280 by 800 and at 375 by 667 against the 4.5 to 1 bound using computed styles.

### Requirement 11: Keyboard, screen reader and phone

**User Story:** As a visitor who uses only a keyboard, a screen reader or a phone, I want every function to work for me, so that nothing is out of reach.

#### Acceptance Criteria

1. THE Room_Finder SHALL offer every function (search a Room, choose start, choose destination, move the position, copy the link, pan and zoom the map, clear the route) with the keyboard alone.
2. THE Room_Finder SHALL use real form controls: a labelled search input, a list of options that are real buttons, radio buttons or a select element, and real buttons for actions.
3. THE Room_Finder SHALL show a visible focus outline on every focusable element and SHALL keep the tab order the same as the reading order.
4. THE Room_Finder SHALL set the `lang` attribute, a page title, and landmark regions for the header, the Choosers, the Step_List and the map.
5. THE Room_Finder SHALL give the canvas an accessible name and a short text alternative that points to the Step_List.
6. WHILE the window is 375 CSS pixels wide, THE Room_Finder SHALL show the page without horizontal scrolling with the Choosers, the Full_Map, the Step_List and the position controls all reachable.
7. WHILE the pointer is coarse, THE Room_Finder SHALL give every button and every list option a touch target of at least 48 by 48 CSS pixels.
8. THE Room_Finder SHALL show a short help text with the keys and the tap actions.
9. WHEN the page has loaded, THE Room_Finder SHALL make no network request.
10. THE Room_Finder SHALL build with `vite build` into static files with relative paths and SHALL need no server, no account and no AI model at run time.

### Requirement 12: Voice

**User Story:** As the owner, I want one calm, slightly dry front-desk voice kept in one file, so that the text has character and is easy to change.

#### Acceptance Criteria

1. THE Voice_Layer SHALL provide every player-facing sentence of Room_Finder: the page title text, the one-floor line, the cannot-locate-you line, the Chooser labels and help lines, the no-match line, the already-there line, the no-way line, the reroute line, the arrival line, the Step sentences, the Route_Link lines, the unknown-place line, the picture-missing line, the map load error wrapper, the view error and notice wrappers and the help text.
2. THE Voice_Layer lines SHALL state the fact first, and then, where it applies, what to do next, and SHALL keep the key fact (a Room name, the Engine's plain reason) whole.
3. THE Guidance_Sentence from the Engine SHALL stay plain and SHALL NOT pass through the Voice_Layer.
4. FOR ALL generated Room names, each Voice_Layer function SHALL return a non-empty text of at most 120 characters that includes the name when the function takes one.
5. THE Default_Suite SHALL include a test that no other source file under `src/` hard-codes a Voice_Layer sentence.
6. THE Voice_Layer SHALL share no sentence with the City_Run Voice_Layer, and the Compare_Test SHALL check it. The Compare_Test SHALL carry a comment at its top saying that a City_Run change to its voice or palette can break it, and that the fix is to update the Room_Finder side to stay different and never to loosen the test.
7. THE Voice_Layer SHALL be pure functions that read no clock and no DOM.

### Requirement 13: Checks

**User Story:** As the author, I want automatic checks that are fast and honest, so that the application keeps working and a failure always means a bug.

#### Acceptance Criteria

1. THE Default_Suite SHALL contain unit tests and fast-check property tests for the Map_Builder, the Chooser filter, the Step_Builder, the Position_Step, the Route_Link and the Voice_Layer.
2. THE Default_Suite SHALL run in under 60 seconds.
3. EACH property test of Room_Finder SHALL run alone in under 1 second, with `numRuns` of at least 100, and the task report SHALL give the time of each property test measured alone.
4. THE Room_Finder tasks SHALL NOT skip a test, raise a time limit, loosen a threshold or weaken an assertion; IF a test cannot pass, THEN THE task report SHALL say so.
5. THE E2E_Suite SHALL run at 1280 by 800 pixels with the real keyboard and at 375 by 667 pixels with real touches, including the first load of the page and a first route.
6. THE E2E_Suite SHALL contain a check that types in a Chooser, picks a Room with the keyboard alone and verifies the Step_List and the route.
7. THE E2E_Suite SHALL contain a check that presses real arrow keys and verifies through the Test_Probe that the Visitor_Position changes and that a reroute line appears after the visitor leaves the route.
8. THE E2E_Suite SHALL contain a check at 375 by 667 that taps a Room on the Full_Map with a real touch and verifies the route and the Step_List.
9. THE E2E_Suite SHALL contain a check that opens a Route_Link and verifies the route and the Step_List.
10. THE E2E_Suite SHALL check that the page makes no network request after load, that the 375 pixel layout does not scroll sideways, and that the Full_Map is not blank when its area is first shown.
11. THE Test_Probe SHALL expose only a read-only snapshot (the Visitor_Position, the Destination, the route length, the Steps as text, the reroute count and the Full_Map camera) and the functions `setPosition(x, y)` and `getPlaces()`, and SHALL NOT be set unless the query `?test` is present.
12. THE Room_Finder SHALL schedule an early browser look, with a real Chromium window at both sizes and saved screenshots, right after the first build that draws the floor plan, before any polish task, and SHALL record what the look found.
13. THE Room_Finder tasks SHALL include a task that verifies whether each Kit_Hook fired, records the result in `apps/room-finder/docs/hook-log.md`, and states that the Kit_Hooks fire when `kit/` is the workspace folder and are run by hand otherwise.
14. THE Room_Finder SHALL read the system clock only in the frame loop module and the page entry module, and a test SHALL fail when another source file uses `Date.now`, `new Date`, `performance.now` or `setTimeout`.
15. THE Room_Finder SHALL run `npm --prefix kit/engine run test` and `npm run test:kit` in `kit/` before each commit that touches `kit/`, and the Default_Suite before each commit.
16. THE Room_Finder SHALL measure the median and 95th percentile frame time of the page in the E2E_Suite, and the route time on the Map_File, and report them without a threshold that is later changed.

### Requirement 14: City Run voice fix

**User Story:** As a player of City Run, I want the no-way line to blame the lake only when the lake is the reason, so that the joke is true.

#### Acceptance Criteria

1. THE City_Run Voice_Layer function `noWay` SHALL include the sentence "The lake disagrees." only WHEN the Engine's reason is `blocked-roads-cut-the-way` and every road left out because of a blocked area is left out by an area of kind `water`.
2. IF the reason is any other `NoWayReason`, or a left-out road crosses an area of kind `mountain` or `wall`, THEN THE City_Run Voice_Layer SHALL use a neutral no-way line that keeps the Engine's plain message and does not name the lake.
3. THE City_Run SHALL decide the cause from the Engine's `NoWayResult` reason and `Engine.getBlockedRoads()` and the map's blocked areas, in application code, and SHALL change no file under `kit/`.
4. THE City_Run Default_Suite SHALL test every `NoWayReason` value and a left-out road by a lake, by a mountain and by both, and the test SHALL fail when the lake sentence appears for a reason other than the lake.
5. THE City_Run SHALL keep its source scan that no other file hard-codes a Voice_Layer sentence, and its `VOICE_PHRASES` list SHALL name the neutral line.
6. THE Voice_Fix SHALL be one task of its own with its own commit, listed in the report, and SHALL change no test except tests that asserted the old no-way text, each named in the report.

### Requirement 15: Kit changes and template lessons

**User Story:** As the kit maintainer, I want the kit changed only for real defects and the template lessons of City Run applied, so that the kit stays lean and the second application tests it honestly.

#### Acceptance Criteria

1. THE Room_Finder SHALL change nothing under `kit/` unless a Kit_Defect is found while building, with one planned exception: KE1, the export of the Turn_Helpers from `kit/engine/src/index.ts`. KE1 is one kit commit of its own with one line each in `kit/engine/docs/api.md` and `kit/.kiro/steering/engine-api.md`, and a test that both functions are exported and behave as before; it changes no behaviour.
2. WHEN a Kit_Defect is found, THE Room_Finder tasks SHALL fix it in its own commit with its own test, an entry in the matching kit doc and the steering facts test where the API text changes, and SHALL list it in the report as Kit_Defect KD1, KD2 and so on. THE Room_Finder block SHALL reserve two kit commits: one for KE1 and one for a single Kit_Defect fix; a second Kit_Defect SHALL be reported to the user before any further kit change.
3. IF a need is a missing feature and not a defect, THEN THE Room_Finder SHALL work with the existing API, SHALL record the need in the Template_Notes and the report, and SHALL NOT change the kit; KE1 is the only stated exception and is planned, not a defect.
4. THE Room_Finder tasks SHALL contain an explicit task, to be marked "not needed" when no Kit_Defect is found, that decides each reported Kit_Defect before the tasks that depend on it.
5. THE Room_Finder tasks SHALL group the work in at most 8 task groups and at most 40 commits for the whole block, and closely related sub-tasks of one task group MAY share a commit.
6. THE Room_Finder commit bodies SHALL be wrapped at 72 columns, and each commit SHALL hold a piece of code together with its tests.
7. THE Room_Finder tasks SHALL give Goal and result (here: route and steps, no timer, no score), build and hosting, error handling, the hook check and the early browser look each an explicit sub-task, because the template test of six top-level tasks left them hidden in City_Run.
8. THE Template_Notes SHALL answer each lesson City_Run listed as still short: the six-task count, no slot for a kit change found during a build, no early real-browser look, nothing on views mounted in hidden or zero-size areas, nothing on slow property tests, the hook scope (`kit/` workspace folder), and nothing on a test-only probe; for each THE Template_Notes SHALL say whether it helped, what was done in Room_Finder and whether the template still lacks it.
9. THE Room_Finder SHALL NOT change the kit template in this block; the template change MAY be proposed to the kit maintainer in the Template_Notes.
10. THE Room_Finder SHALL list in the checkpoint report the real `git status` output, the commit list, the test results with times, the measured speeds and anything not done or not verified, said plainly, without credit figures.
11. WHEN a spec amendment is made, THE Room_Finder SHALL change `requirements.md`, `design.md` and `tasks.md` in one commit.
12. THE Room_Finder commits SHALL be made on the branch `wip/build` only, staged by path, with no attribution lines and no push.

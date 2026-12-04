# Requirements Document

## Introduction

The Map_Maker is a page in `kit/maker/` where a person draws a map and gets a Map_File that the kit loads. It is Block F of the Skeleton Crew entry and the proof that the kit is a starter and not two fixed demos: draw a map, press "Try it", and navigation works on it at once. There is no server, no network request after the page has loaded, no AI model at run time, no real-world map data, and no name of an existing product or game anywhere.

The Map_Maker uses the kit's public API only, as the two applications do (`@kit/index.js`). It is built in stages, each usable when it ends. Stage 1 (core) is finished. The rest is built in this order, with a short report and a wait for the user's answer "go" after part B and after part D:

1. Stage 1, core (done): new map with a size, roads with snapping and junctions, select, move, delete, pan, zoom, undo, redo, live check, export, import.
2. Review fixes (inside `kit/maker/` only): no list of product names anywhere, a cheap build test, a one-line hint per tool.
3. Part A, places: the Place tool.
4. Part B, try it: a Try_It panel that mounts the kit views on the map being drawn. Stop and report.
5. Part C, things on the map: blocked areas and block props.
6. Part D, comfort: autosave and start over, keyboard use for every tool, a help panel, a small-screen layout. Stop and report.

Out of scope here, built later by the user on another branch: the move of the building generator into the kit, the building tool (Requirement 14) and the background picture (Requirement 15). All remaining work stays inside `kit/maker/`: no remaining task touches `apps/`, `kit/engine/` or `kit/starter/`.

One City Run change (Requirement 24) and the export of the kit's `saveMap` (Requirement 23) were made in finished tasks and stand as history. The remaining work makes no kit or application change; a fault that needs one stops the work and is reported. This spec is built from the kit's spec template `kit/.kiro/templates/new-application/`, adapted to a tool: the template's Goal, Timer and Score parts do not apply, and Requirement 27 records how each lesson left open by City Run and Room Finder is applied.

## Glossary

- **Map_Maker**: the application in `kit/maker/`, the subject of this spec.
- **Engine**: the kit's `Engine` class, used through `@kit/index.js` only.
- **Map_File**: a JSON file in the kit's map file format version 1 (`kit/engine/docs/map-file-format.md`).
- **Document**: the Map_Maker's in-memory map being drawn: nodes, roads, places, blocked areas, props, an optional background picture, a style, and a Work_Area_Size.
- **Work_Area_Size**: the width and height in world units of the area in which the Map_Maker lets the user draw. It is a setting of the Map_Maker and is not a field of the Map_File.
- **Node**, **Road**, **Place**, **Blocked_Area**, **Prop**: the items of the Map_File with the same names. A Road joins two Nodes, and has a kind (`main`, `side`, `footpath` or `corridor`), a width and an optional one-way flag.
- **Junction**: a Node shared by two or more Roads.
- **Grid**: the set of points whose coordinates are multiples of the Grid_Step.
- **Grid_Step**: the distance between Grid points, 10 world units by default.
- **Snap**: moving a pointer position to a nearby Node, to the nearest point on a nearby Road, or to a Grid point, in that order of priority.
- **Snap_Radius**: the pointer distance within which a Node or a Road attracts the pointer, 12 CSS pixels.
- **Tool**: one drawing or editing mode: Select, Road, Place, Area, Block. (The Building and Picture Tools are out of scope here.)
- **Block_Prop**: a Prop of kind `building`, `house`, `tower` or `wall-block` that has a `blockHeight`.
- **Building**, **Building_Generator**, **Background_Picture**: out of scope here (Requirements 14 and 15); built later by the user on another branch. An imported file that holds a `backgroundPicture` or Props with `bld-` ids keeps them unchanged.
- **History**: the undo and redo stack of the Document.
- **Check**: the live validation of the Document.
- **Problem**: one finding of the Check, written in plain words, naming an item and marked on the canvas.
- **Try_It**: the panel on the same page that mounts the kit views on the Document.
- **Start_Point**: the position of the player in Try_It. **Destination**: the Place or point Try_It finds a route to.
- **Autosave**: the copy of the Document the Map_Maker keeps in the browser's local storage.
- **Editing_Width**: the page width, 720 CSS pixels, from which editing is offered.
- **Voice_File**: `kit/maker/src/voice.ts`, the one place of player-facing text.
- **Palette_File**: `kit/maker/src/palette.ts`, the one place of colours.
- **Pure_Code**: code with no DOM, no clock and no storage; clock, storage and files are passed in.
- **Default_Suite**: the Vitest tests run with `npm test` in `kit/maker/`.
- **E2E_Suite**: the Playwright checks run with `npm run test:e2e` in `kit/maker/`.
- **Timing_Harness**: the script `npm run test:timing` that runs the Default_Suite alone and then three times at once, and fails when any single test takes 1 second or more.
- **Early_Look**: the first look at the Map_Maker in a real browser, at the end of Stage 1.
- **Kit_Support_Log**: `kit/maker/docs/kit-support.md`, the list of kit behaviours the Map_Maker relies on, each marked confirmed or not.
- **City_Run**: the application in `apps/city-run/`. **Room_Finder**: the application in `apps/room-finder/`.
- **Stage_Report**: the short report given after each Stage.
- **Template_Notes**: the "Template feedback" section of this spec's `design.md`.

## Requirements

### Requirement 1: Project, public API and static build

**User Story:** As a kit user, I want the maker to be built only on what the kit offers, so that it shows the kit is a starter that others can build on.

#### Acceptance Criteria

1. THE Map_Maker SHALL live in `kit/maker/` as a Vite and TypeScript (strict) project that builds to static files with relative paths.
2. THE Map_Maker SHALL import from the kit only through `@kit/index.js`; a test SHALL fail when a source file imports any other kit path.
3. WHEN the page has loaded, THE Map_Maker SHALL make no network request; a browser check SHALL record every request and expect none beyond the page's own build files.
4. THE Map_Maker SHALL contain no server code, no account, no AI model call and no real-world map data.
5. THE Map_Maker SHALL name no existing product or game in its code, text, docs, tests or write-up. No scan and no word list of such names is kept anywhere in the repository, test files included; the names simply do not appear.
6. THE Map_Maker SHALL keep its Pure_Code free of clock reads; a test SHALL fail when a Pure_Code file uses `Date.now`, `new Date`, `performance.now`, `setTimeout` or `localStorage`.

### Requirement 2: New map and size

**User Story:** As a map author, I want to start an empty map of a size I choose, so that I have the right amount of room to draw.

#### Acceptance Criteria

1. WHEN the page opens with no Autosave, THE Map_Maker SHALL show an empty Document of 800 by 600 world units.
2. WHEN the user chooses "New map", THE Map_Maker SHALL ask for a width and a height, each a whole number from 100 to 4000, and SHALL create an empty Document of that size.
3. IF the width or the height is not a whole number from 100 to 4000, THEN THE Map_Maker SHALL say in plain words which field is wrong and keep the current Document.
4. WHEN the Document has changes since the last export or the last New map, THE Map_Maker SHALL ask for confirmation before it replaces the Document with a new one.
5. THE Map_Maker SHALL give a new Document the style `{ "colors": {}, "lineStyles": {} }`, so that every view uses the kit's default colours.
6. THE Map_Maker SHALL keep every item inside the Work_Area_Size from 0 to the width and from 0 to the height, with the origin at the top left.

### Requirement 3: Drawing roads

**User Story:** As a map author, I want to draw roads by clicking points, so that I can lay out streets and corridors quickly.

#### Acceptance Criteria

1. WHILE the Road tool is active, WHEN the user clicks, taps or presses Space at a point, THE Map_Maker SHALL add that point to the road being drawn.
2. WHEN the user finishes the road with Enter or a double click, THE Map_Maker SHALL create one Road for each pair of consecutive points as a single History step.
3. WHEN the user presses Escape while a road is being drawn, THE Map_Maker SHALL discard the road being drawn and change nothing in the Document.
4. THE Map_Maker SHALL offer the four kinds `main`, `side`, `footpath` and `corridor`, and SHALL write the chosen kind in each Road it creates.
5. THE Map_Maker SHALL give a new Road the width 12 for `main`, 8 for `side`, 3 for `footpath` and 6 for `corridor`.
6. WHEN a Road is selected, THE Map_Maker SHALL let the user change its kind, its width (a number above 0) and its one-way flag, and SHALL offer "Reverse direction" for a one-way Road.
7. IF two consecutive points of a road being drawn are the same point, THEN THE Map_Maker SHALL ignore the second one and say so in plain words.
8. WHILE a road is being drawn, THE Map_Maker SHALL draw the next segment from the last point to the Snapped pointer position and mark what the pointer will snap to.

### Requirement 4: Snap and junctions

**User Story:** As a map author, I want roads to join where they meet, so that routes can run from one road to another without gaps.

#### Acceptance Criteria

1. WHEN a pointer position lies within the Snap_Radius of a Node, THE Map_Maker SHALL snap it to that Node, and the nearest Node SHALL win.
2. WHEN a pointer position lies within the Snap_Radius of a Road and of no Node, THE Map_Maker SHALL snap it to the nearest point on that Road.
3. WHEN a pointer position is within the Snap_Radius of no Node and no Road and the Grid is on, THE Map_Maker SHALL snap it to the nearest Grid point.
4. WHEN a new Road ends on a point inside an existing Road, THE Map_Maker SHALL split the existing Road at that point into two Roads that share a new Node, and each half SHALL keep the kind, the width and the one-way direction of the original.
5. WHEN a new Road crosses an existing Road at a point that is not a Node, THE Map_Maker SHALL create a Node at the crossing and split both Roads there.
6. WHEN a new Road overlaps part of an existing Road, THE Map_Maker SHALL not create a second Road over the same stretch and SHALL tell the user in plain words.
7. THE Map_Maker SHALL let the user turn the Grid on and off and choose the Grid_Step from 5, 10, 20 and 50 world units.
8. THE Map_Maker SHALL give every Node, Road and other item an id that is unique in its list, also when the Document was imported with ids of its own.

### Requirement 5: Select, move and delete

**User Story:** As a map author, I want to select, move and delete what I drew, so that I can correct mistakes.

#### Acceptance Criteria

1. WHILE the Select tool is active, WHEN the user clicks or taps within the Snap_Radius of an item, THE Map_Maker SHALL select the nearest item, with Nodes before Places before Props before Roads before Blocked_Areas when distances are equal.
2. WHEN the user drags a selected Node, Place, Prop or Blocked_Area vertex, THE Map_Maker SHALL move it with Snap and record the whole drag as one History step.
3. WHEN a Node moves, THE Map_Maker SHALL keep every Road that uses it attached and SHALL keep every id unchanged.
4. WHEN the user presses Delete or Backspace with an item selected, THE Map_Maker SHALL delete it as one History step.
5. WHEN a Node is deleted, THE Map_Maker SHALL delete every Road that uses it.
6. WHEN a Road is deleted and a Node is left with no Road and no other reason to stay, THE Map_Maker SHALL keep the Node and report it as a loose end in the Check.
7. WHEN the user presses an arrow key with an item selected, THE Map_Maker SHALL move it by one Grid_Step.
8. THE Map_Maker SHALL show the selected item with a visible mark and describe it in a text line for a screen reader.

### Requirement 6: Pan and zoom

**User Story:** As a map author, I want to move around and zoom the drawing, so that I can work on a large map and on small details.

#### Acceptance Criteria

1. WHEN the user turns the mouse wheel over the canvas, THE Map_Maker SHALL zoom around the pointer position.
2. WHEN the user drags empty canvas with the Select tool, drags with the middle mouse button or the Space key held, or drags with one finger on a view-only canvas, THE Map_Maker SHALL pan.
3. WHEN the user pinches with two fingers, THE Map_Maker SHALL zoom around the middle of the two fingers.
4. WHEN the user presses `+`, `-` or `0` on the canvas, THE Map_Maker SHALL zoom in, zoom out, or fit the whole Work_Area_Size in the canvas.
5. WHEN nothing is selected and the user presses an arrow key on the canvas, THE Map_Maker SHALL pan by one tenth of the canvas size.
6. THE Map_Maker SHALL limit the zoom to the kit camera's zoom range and SHALL report in plain words when a limit is reached.
7. THE Map_Maker SHALL use the kit's camera functions for the world and screen conversions.

### Requirement 7: Undo and redo

**User Story:** As a map author, I want to undo and redo my changes, so that I can try things without fear.

#### Acceptance Criteria

1. WHEN the user presses Ctrl+Z or the Undo button, THE Map_Maker SHALL restore the Document as it was before the last History step.
2. WHEN the user presses Ctrl+Y, Ctrl+Shift+Z or the Redo button, THE Map_Maker SHALL restore the last undone step.
3. WHEN the user makes a change while undone steps exist, THE Map_Maker SHALL drop the undone steps.
4. THE Map_Maker SHALL record one drawn road, one finished drag, one deletion and one import each as a single History step.
5. THE Map_Maker SHALL keep at least the last 200 steps.
6. WHILE no step can be undone or redone, THE Map_Maker SHALL show the matching button as disabled.

### Requirement 8: Live check

**User Story:** As a map author, I want to be told what is wrong with my map while I draw, so that the map works when I try it.

#### Acceptance Criteria

1. WHEN the Document changes, THE Map_Maker SHALL run the Check on the Document after a pause of 250 ms with no further change, by writing the Document as Map_File text and loading it into a separate Engine with `loadMap`.
2. IF `loadMap` returns errors, THEN THE Map_Maker SHALL list each error message of the kit as a Problem.
3. WHEN the loaded map has Roads left out because they cross a Blocked_Area, THE Map_Maker SHALL list one Problem for each such Road with the kit's message and SHALL mark the Road in red on the canvas.
4. WHEN a Place cannot be reached from the first Place of the Document, THE Map_Maker SHALL list a Problem that names both Places, found with the Engine's `setDestination`.
5. WHEN a Place lies farther than 20 world units from the nearest usable Road, or the map has no usable Road, THE Map_Maker SHALL list a Problem.
6. WHEN a Node has no Road, or two Roads cross without a shared Node, THE Map_Maker SHALL list a Problem; for crossings it SHALL offer "Join crossings", which splits both Roads at each crossing as one History step.
7. WHEN the user chooses a Problem in the list, THE Map_Maker SHALL select the named item and bring it into view.
8. WHILE the Document has no Problem, THE Map_Maker SHALL say so in plain words.
9. THE Map_Maker SHALL show each Problem as a mark on the canvas next to the item, with a shape or a label that does not rely on colour alone.
10. THE Map_Maker SHALL write each Problem in the Voice_File's words, and SHALL show the kit's own message text where the kit gave one.

### Requirement 9: Export

**User Story:** As a map author, I want to download my map as a Map_File, so that I can use it in my own page.

#### Acceptance Criteria

1. WHEN the user chooses "Save map file", THE Map_Maker SHALL download one file named `map.map.json` (or the name the user gave), written in the format of `kit/engine/docs/map-file-format.md`.
2. THE Map_Maker SHALL produce the file text with the kit's saver (`saveMap`, exported from `@kit/index.js`) and no serializer of its own, so that the file holds only fields that the map file format lists, with the keys in the kit's fixed order and two-space indentation, and exporting the same Document twice gives the same text.
3. IF the Check has a kit error, THEN THE Map_Maker SHALL refuse the download and say which Problem to fix.
4. WHEN the Check has only other Problems, THE Map_Maker SHALL still download the file and SHALL say how many Problems it holds.
5. THE Map_Maker SHALL show a short "use it in your page" snippet beside the export that loads the downloaded file with `Engine.loadMap`.
6. WHERE an imported file holds a `backgroundPicture`, THE Map_Maker SHALL write it back unchanged (Requirement 15 is out of scope here).

### Requirement 10: Import

**User Story:** As a map author, I want to open a Map_File, so that I can edit the city and clinic maps or any map made with the kit.

#### Acceptance Criteria

1. WHEN the user opens a file, THE Map_Maker SHALL load its text with the Engine, and IF the Engine returns errors, THEN THE Map_Maker SHALL show the first error message in plain words and keep the current Document.
2. WHEN the load succeeds, THE Map_Maker SHALL replace the Document, keep every id, order and value of the file, and record the import as one History step.
3. THE Map_Maker SHALL keep the `style` object of an imported file unchanged and write it back unchanged.
4. WHEN the imported file has fields that the format does not list, THE Map_Maker SHALL tell the user in plain words that these fields are not kept.
5. WHEN the imported items reach outside the Document's Work_Area_Size, THE Map_Maker SHALL set the Work_Area_Size to the smallest size that holds every item plus a margin of 50 world units, rounded up to a multiple of 100.
6. (Out of scope here: choosing a missing background picture file; see Requirement 15.)
7. WHEN the maps `apps/city-run/maps/city.map.json` and `apps/room-finder/maps/clinic.map.json` are opened and saved again, THE Map_Maker SHALL write a file with the same content as the original, field by field.
8. IF the file is not text, is larger than 20 MB, or is not valid JSON, THEN THE Map_Maker SHALL say so in plain words and keep the current Document.

### Requirement 11: Places

**User Story:** As a map author, I want to name places, so that people can choose where to go.

#### Acceptance Criteria

1. WHILE the Place tool is active, WHEN the user clicks, taps or presses Space at a point, THE Map_Maker SHALL ask for a name and a category and add a Place there as one History step.
2. THE Map_Maker SHALL require a name of 1 to 60 characters that is not only spaces, and SHALL offer the categories `shop`, `home`, `service`, `room` and `other` and any text of 1 to 30 characters.
3. IF the name is empty or longer than 60 characters, THEN THE Map_Maker SHALL say what is wrong in plain words and add no Place.
4. WHEN a Place is selected, THE Map_Maker SHALL let the user rename it, change its category and move it.
5. WHEN two Places have the same name, THE Map_Maker SHALL keep both and SHALL list a hint in the Check.
6. THE Map_Maker SHALL draw each Place's name on the canvas with the kit's place layers.

### Requirement 12: Blocked areas

**User Story:** As a map author, I want to draw mountains, water and walls that roads cannot cross, so that the map has natural limits.

#### Acceptance Criteria

1. WHILE the Area tool is active, WHEN the user clicks, taps or presses Space, THE Map_Maker SHALL add a point to the polygon being drawn.
2. WHEN the user finishes the polygon with Enter or a double click and it has at least 3 points, THE Map_Maker SHALL create one Blocked_Area of the chosen kind as one History step.
3. IF the user finishes a polygon with fewer than 3 points, THEN THE Map_Maker SHALL say in plain words that an area needs 3 points and keep drawing.
4. THE Map_Maker SHALL offer the kinds `mountain`, `water` and `wall`.
5. WHEN a Blocked_Area is selected, THE Map_Maker SHALL let the user change its kind, move its vertices and move the whole area.
6. WHEN a Blocked_Area changes, THE Map_Maker SHALL rerun the Check so that Roads left out are marked in red.

### Requirement 13: Block props

**User Story:** As a map author, I want to put blocks with a height on the map, so that the tilted view shows raised buildings.

#### Acceptance Criteria

1. WHILE the Block tool is active, WHEN the user clicks or taps, THE Map_Maker SHALL add a Block_Prop at the Snapped point with the chosen kind from `building`, `house`, `tower` and `wall-block`.
2. THE Map_Maker SHALL give a new Block_Prop a width, a depth (the Prop's `height`) and a `blockHeight`, defaulting to 24 by 20 by 12 for `building`, 16 by 14 by 6 for `house`, 12 by 12 by 24 for `tower` and 20 by 4 by 3 for `wall-block`.
3. WHEN a Block_Prop is selected, THE Map_Maker SHALL let the user change its width, depth, `blockHeight` (0 or more) and rotation in degrees.
4. IF a typed size is not a number above 0, or a `blockHeight` is not a number of 0 or more, THEN THE Map_Maker SHALL say what is wrong in plain words and keep the old value.
5. THE Map_Maker SHALL keep Props of other kinds that an imported file holds, and SHALL list them as unchanged items in the selection text.

### Requirement 14: Building tool and the generator (out of scope here)

**User Story:** As a map author, I want to drop a whole building made of several boxes; this is built later by the user on another branch.

#### Acceptance Criteria

1. THIS requirement is out of scope here (the move of the building generator into the kit and the building tool). No task of this spec implements it.
2. Building parts in an imported file are ordinary Props and SHALL be kept unchanged.

### Requirement 15: Background picture (out of scope here)

**User Story:** As a map author, I want to trace over a picture such as a floor plan; this is built later by the user on another branch.

#### Acceptance Criteria

1. THIS requirement is out of scope here. No task of this spec implements it.
2. An imported `backgroundPicture` field SHALL be kept unchanged (Requirement 9.6).

### Requirement 16: Try it

**User Story:** As a map author, I want to try navigation on the map I am drawing without leaving the page, so that I see at once whether it works.

#### Acceptance Criteria

1. THE Map_Maker SHALL show a Try_It panel on the same page that mounts the kit's full map view on the Document with `mountFullMap`.
2. THE Try_It panel SHALL have a switch between a flat view and a tilted view, in which Block_Props appear as raised blocks.
3. WHEN the user chooses a Start_Point by clicking the map in start mode or by choosing a Place, THE Try_It panel SHALL feed that position to its Engine with `feedPosition`.
4. WHEN the user chooses a Destination by clicking the map or by choosing a Place, THE Try_It panel SHALL call `setDestination` and SHALL show the route line.
5. THE Try_It panel SHALL show the guidance sentence from `getGuidanceSentence` as text and give it to a live region.
6. IF the Engine finds no way to the Destination, THEN THE Try_It panel SHALL show the Engine's plain message and SHALL draw no route.
7. WHEN the Document changes, THE Try_It panel SHALL, after a pause of 250 ms with no further change, load the new text into its Engine, keep the Start_Point and the Destination when they still exist, and show the new route.
8. IF the Destination Place was deleted, THEN THE Try_It panel SHALL clear the destination and say so in plain words.
9. IF the new Document text is refused by the Engine, THEN THE Try_It panel SHALL keep the last working map and say so in plain words.
10. IF the Try_It canvas is hidden or has no size, THEN THE Try_It panel SHALL wait without error and draw when the canvas has a size.
11. THE Try_It panel SHALL work at 375 px width.
12. WHILE the page is 1100 px wide or more, THE Map_Maker SHALL show the Try_It panel beside the editor (editor left, Try_It right), with the editor canvas and the Try_It canvas both inside the viewport and no page scroll, so that a change in the map shows in Try_It at once; the Details, Problems and Save panels SHALL stay reachable, either by scrolling the right column by itself or by moving under the editor.
13. WHILE the page is under 1100 px wide, THE Map_Maker SHALL show the Try_It panel under the editor, and at widths under the Editing_Width the tab behaviour of Requirement 20 SHALL stay.

### Requirement 17: Autosave and start over

**User Story:** As a map author, I want my work kept between visits, so that closing the page loses nothing.

#### Acceptance Criteria

1. WHEN the Document changes, THE Map_Maker SHALL write the Autosave to local storage after a pause of 1000 ms with no further change.
2. WHEN the page opens and an Autosave exists, THE Map_Maker SHALL load it and say so in plain words.
3. IF the Autosave cannot be read or was written by an unknown version, THEN THE Map_Maker SHALL say so in plain words, keep it unchanged in storage and open an empty Document.
4. IF local storage refuses a write, THEN THE Map_Maker SHALL tell the user in plain words that the work is not being kept and to save a file.
5. WHEN the user chooses "Start over" and confirms, THE Map_Maker SHALL replace the Document with an empty one of the same Work_Area_Size, record it as one History step, and write the Autosave.
6. THE Map_Maker SHALL show the time of the last Autosave in plain words.
7. (Out of scope here: keeping a background picture in the Autosave; see Requirement 15.)

### Requirement 18: Keyboard

**User Story:** As a keyboard user, I want every tool to work without a mouse, so that I can draw a whole map with the keyboard.

#### Acceptance Criteria

1. THE Map_Maker SHALL give each Tool a key: V for Select, R for Road, P for Place, A for Area and B for Block. (G and I, for the out-of-scope Building and Picture Tools, are not offered or tested here.)
2. WHILE a drawing Tool is active and the canvas has focus, THE Map_Maker SHALL show a keyboard cursor that moves by one Grid_Step with the arrow keys, by ten with Shift and arrow keys, and that places a point with Space.
3. THE Map_Maker SHALL let the keyboard reach every button, field and list item in a sensible tab order with a visible focus mark.
4. THE Map_Maker SHALL offer a keyboard way for select (Tab inside the canvas moves to the next item), move (arrow keys), delete (Delete), undo and redo, finish (Enter), cancel (Escape), pan and zoom.
5. WHEN the user presses `?` outside a text field, THE Map_Maker SHALL open the help panel.
6. THE Map_Maker SHALL list every key in the help panel and keep the list in the Voice_File.
7. A test SHALL fail when a Tool has no key in the key table or a key of the table is not listed in the help text.

### Requirement 19: Help panel

**User Story:** As a first-time user, I want a short help text, so that I can start drawing without a manual.

#### Acceptance Criteria

1. WHEN the user chooses "Help" or presses `?`, THE Map_Maker SHALL open a help panel that closes with Escape or its Close button and returns focus to where it was.
2. THE help panel SHALL explain in at most 150 words per Tool how to draw, finish, cancel and undo, and SHALL list every key.
3. WHEN the page opens for the first time with an empty Document, THE Map_Maker SHALL show a one-line hint to draw a first road.
4. THE help panel SHALL state the limits of the Map_Maker (Requirement 26) in plain words.
5. WHILE a Tool is active, THE Map_Maker SHALL show a one-line hint for that Tool near the canvas, with words from the Voice_File, for every Tool that is wired; the hint for the Road Tool SHALL read "Click to add points. Enter finishes. Escape cancels."

### Requirement 20: Small screen

**User Story:** As a phone user, I want to view and try a map on a small screen, so that I can show my map to others.

#### Acceptance Criteria

1. THE Map_Maker SHALL work at 375 px width for viewing the map and for Try_It, with no horizontal scrolling.
2. WHILE the page is narrower than the Editing_Width, THE Map_Maker SHALL show a plain note that editing needs a wider screen and SHALL show the map in view mode with pan, zoom, Try_It, the Check list, the Save button and the Open button.
3. WHERE the input is touch, THE Map_Maker SHALL give every control a target of at least 44 CSS pixels.
4. WHILE the page is at least the Editing_Width wide, THE Map_Maker SHALL offer every Tool, and touch editing SHALL work with taps and drags.
5. WHILE the page is narrower than the Editing_Width, THE Map_Maker SHALL show the Draw view and the Try_It panel one at a time, chosen by two tabs.

### Requirement 21: Look and voice

**User Story:** As a user, I want a calm tool in the same colour family as the kit, so that the maker feels part of the kit.

#### Acceptance Criteria

1. THE Palette_File SHALL hold every colour of the Map_Maker's page and canvas overlays, in the warm paper family of the kit's default map colours with calm slate and teal tool colours.
2. THE Palette_File SHALL give every text colour pair at least 4.5 to 1 contrast and every control outline pair at least 3 to 1, checked in a test with the kit's `contrastRatio`.
3. THE Voice_File SHALL hold every sentence shown to the user, written in plain and friendly words, in one voice, and a test SHALL fail when another source file hard-codes such a sentence.
4. THE Map_Maker SHALL show every Problem, note and error with text and not with colour alone.
5. WHERE a user has asked the system for reduced motion, THE Map_Maker SHALL not animate camera moves.

### Requirement 22: Tests and timing

**User Story:** As the author, I want fast and honest tests, so that the maker stays correct as it grows.

#### Acceptance Criteria

1. THE Map_Maker SHALL write snapping, junction splitting, History, import and export, the Check and the Try_It session as Pure_Code with property tests (fast-check, at least 100 runs, small generated maps).
2. THE Timing_Harness SHALL run the Default_Suite alone and then three times at once and SHALL fail when any single test takes 1 second or more in any of the four runs.
3. THE Default_Suite SHALL finish in under 60 seconds.
4. THE E2E_Suite SHALL check with a real browser, mouse, keyboard and touch: drawing a road with a junction, selecting, moving, deleting, undo and redo, export, import of both shipped maps, Try_It, autosave after a reload, and the 375 px layout.
5. THE Map_Maker SHALL run an Early_Look at the end of Stage 1 and before any Stage 2 work, with screenshots at 1280 by 800, 820 by 1180 and 375 by 667 in `kit/maker/docs/early-look/` and a written record in `kit/maker/docs/early-look.md`, and SHALL turn each finding into a task or list it as open at once.
6. THE Map_Maker SHALL skip no test, raise no time limit and loosen no threshold; a test that cannot be made to pass SHALL be reported.
7. THE Map_Maker SHALL measure and report the time of the Check, of the export and of one canvas frame on a generated map of 5,000 roads, without a pass or fail threshold.

### Requirement 23: Kit changes

**User Story:** As the kit maintainer, I want the kit changed only when needed, so that the kit stays lean and the maker is an honest test of it.

#### Acceptance Criteria

1. THE Map_Maker SHALL change nothing under `kit/engine/`, `kit/starter/` or `apps/` in the remaining work; the earlier changes (the `saveMap` export and the City Run rider) are finished history.
2. THE only planned kit change, the export of the kit's `saveMap` from `kit/engine/src/index.ts` (own commit, with a test and a line in the engine API doc and in the kit steering file), is finished. No further change under `kit/` or `apps/` is planned, and the remaining tasks change files under `kit/maker/` only (and spec files, and one line of the root steering file).
3. IF a fault needs a change outside `kit/maker/`, THEN THE work SHALL stop at once and report it to the user, and SHALL make no such change.
4. IF the maker needs a kit behaviour that is missing, THEN THE Map_Maker SHALL work without it, record the gap in the Template_Notes and change no kit file.
5. THE Stage_Report and the final report SHALL list every change under `kit/` and `apps/` made by this spec, with its commit.

### Requirement 24: City Run full-map opening

**User Story:** As a City Run player, I want the full map to open close on my car with the city filling the screen, so that I do not see empty bands around a tiny city.

#### Acceptance Criteria

1. WHEN the City_Run full-map overlay opens, THE City_Run SHALL open the full map centred on the player at a zoom at which the city's extent covers the canvas in both directions.
2. WHEN the player presses the key F or the "Show whole city" button while the overlay is open, THE City_Run SHALL show the whole city with `fit()`.
3. WHEN the player presses F or the "Follow me" button again, THE City_Run SHALL return to the player-centred view.
4. THE City_Run SHALL compute the opening zoom factor in Pure_Code from the canvas size and the city's extent, and a test SHALL cover it.
5. THE City_Run SHALL make this change in its own commit with a browser check, and the existing browser check `e2e/fit-overlay.spec.ts`, which asserts the old fitted opening, SHALL be rewritten for the new behaviour in the same commit and named in the commit body.
6. THE change SHALL touch no file under `kit/`.

### Requirement 25: Stages, stops, commits and effort

**User Story:** As the user, I want to see each stage working and say when to continue, so that I keep control of scope and effort.

#### Acceptance Criteria

1. THE work SHALL follow the order: Stage 1 (finished), review fixes, part A (places), part B (try it), part C (blocked areas and block props), part D (comfort); and a stop task after part B and after part D SHALL give a short Stage_Report and wait for the user's answer "go".
2. THE Stage_Report SHALL contain the real `git status` output, the commits of the Stage, the test results with times, what works and what is not done or not verified, said plainly, and no credit figures.
3. THE commits SHALL be one logical change each, with the subject `Area: what changed` of at most 72 characters, a body wrapped at 72 characters that says why and how it was verified, no attribution lines, staged by path, never pushed, all on branch `wip/build`.
4. THE code of a task and its tests SHALL be in one commit, and every commit SHALL build and pass the Default_Suite.
5. THE status marks of `tasks.md` and `tasks.meta.json` SHALL be committed at the stops (after part B and after part D) only.
6. THE work SHALL aim for 600 credits and SHALL stop and report at 700 wherever it is, and no credit figure SHALL be written in any file of the repository, in a commit or in a Stage_Report.
7. THE shell use SHALL be one command per call, with no chains and no pipes, and files SHALL be created and edited with file tools.

### Requirement 26: Limits of the maker

**User Story:** As a user, I want to know what the maker does not do, so that I do not look for it.

#### Acceptance Criteria

1. THE Map_Maker SHALL NOT edit the colours and line styles of `style`; it SHALL keep an imported `style` unchanged and write the empty style for a new Document.
2. THE Map_Maker SHALL NOT create Props of the picture kinds (`picture:` and `upload:`); it SHALL keep such Props of an imported file unchanged.
3. THE Map_Maker SHALL NOT place the Background_Picture anywhere but the top left corner, because the format has no position field.
4. THE Map_Maker SHALL NOT store the Background_Picture bytes in the Map_File.
5. THE Map_Maker SHALL NOT draw curved Roads, because the format holds straight Roads only.
6. THE Map_Maker SHALL NOT offer select-many, copy and paste, or group rotation, and SHALL NOT keep History between visits.
7. THE Map_Maker SHALL NOT let the user walk or drive in Try_It; the Start_Point and the Destination are chosen, and a new Start_Point shows how the route changes.
8. THE Map_Maker SHALL NOT keep fields that the format does not list.
9. THE Map_Maker SHALL NOT offer a link that carries the map in the address.
10. THE Map_Maker SHALL NOT check whether a Blocked_Area crosses itself.

### Requirement 27: Template lessons

**User Story:** As the kit maintainer, I want the lessons that City Run and Room Finder left open applied here, so that the template improves with each application.

#### Acceptance Criteria

1. THE tasks of this spec SHALL name every part (Kit changes, Early_Look, fixes from the look, hidden or zero-size views, slow property tests, hook scope, test-only probe, status marks at stops) as its own task or sub-task, without a limit on the number of tasks.
2. THE tasks SHALL start with a "0. Kit changes" group that holds the planned kit list, a defect decision with the outcome "not needed" and a line for kit features found missing late.
3. THE tasks SHALL hold, after the Early_Look, a "fixes from the look" task that is empty at first, with the rule that every finding becomes a task or is listed as open at once, and a note that finished data tasks may be reopened.
4. THE tasks SHALL include a real-browser check that the Try_It canvas and the editing canvas survive being hidden and shown, and that resize and error handling are the application's own.
5. THE Timing_Harness SHALL cover the lesson on slow property tests, with small generated sizes and the alone time of each property test written in its commit body.
6. THE hook check SHALL record in `kit/maker/docs/hook-log.md` whether each kit hook fired, from which workspace folder, and when it did not fire, the by-hand run, said as manual.
7. THE Map_Maker SHALL expose a test-only probe `window.__mapMaker` when opened with the query `?test`, and each probe field SHALL be checked to be fillable from the kit's public API before it is promised.
8. THE Template_Notes SHALL answer each of these lessons with what helped, what was done and whether the template still lacks it, as proposals to the kit maintainer, and SHALL change no template file.

### Requirement 28: Last round (inside kit/maker only)

**User Story:** As a map author, I want Try it to start sensibly, the kind of a new area or block to be my choice, focus to stay with the canvas, and large maps to stay responsive, so that the maker is comfortable to the end.

#### Acceptance Criteria

1. WHEN a Start_Point and a Destination are both set, THE Map_Maker SHALL give the Start_Point a heading equal to the direction of the first stretch of the Route (from the first Route point to the next one with a different position), so that the first guidance line is never a turn-back or any other turn before the player has moved.
2. WHERE the Route has no stretch with length, THE Map_Maker SHALL keep the heading it had.
3. WHILE the Blocked_Area Tool is active, THE Map_Maker SHALL show next to the tool hint a labelled chooser for the kind (mountain, water, wall), and a new Blocked_Area SHALL get the kind chosen.
4. WHILE the Block Tool is active, THE Map_Maker SHALL show next to the tool hint a labelled chooser for the kind (building, house, tower, wall-block), and a new Block_Prop SHALL get the kind chosen.
5. THE choosers SHALL be reachable by keyboard in the tab order, open with the browser's own keys, and keep the canvas state (drawn points, selection, Document) when changed; Escape or Tab SHALL be able to return focus to the canvas.
6. THE words of the choosers SHALL come from the Voice_File.
7. WHEN the New map dialog closes, by creating a map or by cancelling, THE Map_Maker SHALL return focus to the editor canvas.
8. WHEN the Document changes on a map with many Roads, THE Map_Maker SHALL run the Check only after a quiet period without change: 250 ms for a map of fewer than 1,000 Roads and 600 ms for a map of 1,000 Roads or more.
9. WHILE the Check runs, THE Map_Maker SHALL show the text "Checking..." (from the Voice_File) in the Problems panel with `role="status"`; the text SHALL be set, one frame SHALL pass so that it can paint, and then the Check SHALL run.
10. THE change in 8 and 9 SHALL NOT change what the Check finds; `runCheck` and its tests stay unchanged.
11. THE work for this requirement SHALL touch no file outside `kit/maker/` other than the spec files.

## Owner decisions

Rule changes put to the owner, with the question and the reply quoted exactly, whether approved, declined or withdrawn. Numbers only go up.

1. **Criterion 21.1: asked, approved, then withdrawn (2026-12-04).** Asked "So the maker matches Night dispatch: maker rule 21.1 still describes a light paper page with teal, though the maker has been dark for a while. Approve rewording 21.1 to: \"THE Palette_File SHALL hold every colour of the Map_Maker's page and canvas overlays: a dark page in the page colours of the landing page with one accent for what is active, and a map canvas in the warm paper family of the kit's default map colours.\"?", the owner first said: "Yes, approve 21.1". Before the criterion was edited, the owner withdrew that reply with the words: "DONT APPROVE THIS AS WELL". Criterion 21.1 is not changed and was at no time edited. The maker's page gets no new colours and no new fonts in the redesign round; the restyle of task 12.1 is taken back by a revert (task 12.2). The difference between 21.1 and the page that task group 12 of `design.md` describes stands as it stood before the round: the page has been a dark editor since the commits "Maker: a dark editor layout, like 3D and game editors" and "Maker: neutral greys and dense controls, the map as a sheet on a grey desk".

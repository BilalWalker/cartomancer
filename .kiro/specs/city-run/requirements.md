# Requirements Document

## Introduction

City Run is a small driving game in `apps/city-run/`. The player drives a car around an invented town with the keyboard (on-screen buttons on a phone). The game gives a destination, the player drives there with the kit's guidance, and arriving ends the run with a time, a distance and a score. This is application 1 of the kit's Skeleton Crew entry (Block D). It is built from the kit's spec template `kit/.kiro/templates/new-application/`, and the write-up will say how that went.

The application uses the kit's engine and views through their public API only. It does not change the engine or the views. Movement, runs, scores and the look are the application's own code. Two kit changes are decided and made first, before any application task: a reroute count on the Engine (K1) and a vehicle-shaped player marker option on the views (K2), both under Requirement 11. The kit's spec template is also fixed first, for the gaps found while writing this spec (Requirement 12). These are the only edits outside `apps/city-run/`.

## Glossary

- **City_Run**: the application in `apps/city-run/`.
- **Engine**: the kit's `Engine` class from `kit/engine/`, used through its exported API.
- **Map_File**: the JSON file `apps/city-run/maps/city.map.json`, in the kit's map file format version 1.
- **Map_Builder**: the application's pure code that builds the Map_File content from the layout data and the Palette_File.
- **Palette_File**: `apps/city-run/src/palette.ts`, the one file that holds every colour of the application.
- **Car**: the player's vehicle. Its state is a position, a heading in degrees (Screen_Convention of the kit), a speed in world units per second and a distance driven.
- **Control_State**: the player's input at one moment: throttle, brake, steer left and steer right, each on or off.
- **Driving_Logic**: the pure functions that turn a Car, a Control_State and a time step into a new Car.
- **Fixed_Step**: the 1/60 second step the Driving_Logic is advanced by.
- **Touch_Controls**: the on-screen buttons for steering, throttle and brake.
- **Run**: one game round, from a given destination to arrival.
- **Run_State**: one of `ready`, `driving`, `paused` and `arrived`.
- **Run_Result**: the elapsed time in milliseconds, the distance driven in world units and the score of a finished Run.
- **Score**: a whole number from 0 to 1000 computed from the elapsed time and the length of the first route of the Run.
- **Destination_Picker**: the pure function that picks the next destination place.
- **Reroute_Detector**: a thin application wrapper that remembers the last value of `Engine.getRerouteCount()` and reports a reroute when the value goes up.
- **Player_Marker**: the shape the views draw for the player; the kit option `playerMarker` selects `"arrow"` (default) or `"vehicle"`.
- **Kit_Template**: the spec template in `kit/.kiro/templates/new-application/` (`requirements.md`, `design.md`, `tasks.md`).
- **Tilted_Main_View**: the Tilted_View mounted with `mountTiltedView` on the main canvas.
- **Minimap**: the minimap mounted with `mountMinimap` on its own canvas.
- **Full_Map**: the full map mounted with `mountFullMap` on a canvas in the Map_Overlay.
- **Map_Overlay**: the dialog that holds the Full_Map.
- **HUD**: the text on the page that shows guidance, remaining distance, timer, speed and messages.
- **Autopilot**: application code that produces a Control_State that follows the remaining route. It is used by tests and by the Test_Probe.
- **Test_Probe**: the object `window.__cityRun`, available only when the page is opened with the query `?test`.
- **Kit_Hooks**: the hooks in `kit/.kiro/hooks/`: `check-map-file` (on save of a `*.map.json` file) and `kit-tests-after-task` (after a spec task).
- **Default_Suite**: the application's Vitest tests, run with `npm test` inside `apps/city-run/`.
- **E2E_Suite**: the application's Playwright checks, run with `npm run test:e2e` inside `apps/city-run/`.
- **Kit_Change**: one of the two changes to `kit/engine/` decided for this application: K1 (reroute count) and K2 (`playerMarker` option).

## Requirements

### Requirement 1: Map

**User Story:** As a player, I want a town to drive around, so that every run has somewhere to go.

#### Acceptance Criteria

1. THE City_Run SHALL load the Map_File `apps/city-run/maps/city.map.json` with `Engine.loadMap` from a text bundled into the build.
2. IF `Engine.loadMap` returns errors, THEN THE City_Run SHALL show the first error message in plain words in the HUD and SHALL start no Run.
3. THE Map_File SHALL describe an invented town with no real-world place name, no real street name and no real-world map data.
4. THE Map_File SHALL contain at least 12 places in at least 4 categories, at least one one-way road, at least one blocked area of kind `water` and at least one of kind `mountain`.
5. THE Map_File SHALL contain props of kind `building` with a `blockHeight`, so that the Tilted_Main_View shows raised blocks.
6. WHEN the Map_File is loaded, THE Engine SHALL be able to route from the start place to every other place of the Map_File.
7. THE Map_Builder SHALL produce the content of the Map_File from the layout data and the Palette_File, so that the Map_File colours and the Palette_File cannot differ.
8. THE City_Run SHALL include a script that writes the Map_File from the Map_Builder, and a test that fails when the Map_File differs from the Map_Builder output.
9. FOR ALL Map_File contents produced by the Map_Builder, saving with `JSON.stringify` and loading with `Engine.loadMap` SHALL produce an equal map (round-trip property).

### Requirement 2: Driving

**User Story:** As a player, I want to drive a car with the keyboard, so that I can reach the destination myself.

#### Acceptance Criteria

1. WHILE the throttle key is held, THE Driving_Logic SHALL increase the Car speed by 40 world units per second per second up to a top speed of 60 world units per second.
2. WHILE the brake key is held and the Car speed is above 0, THE Driving_Logic SHALL decrease the Car speed by 120 world units per second per second down to 0.
3. WHILE the brake key is held and the Car speed is 0, THE Driving_Logic SHALL move the Car backwards up to 20 world units per second.
4. WHILE neither throttle nor brake is held, THE Driving_Logic SHALL reduce the absolute Car speed by 20 world units per second per second down to 0.
5. WHILE a steer key is held, THE Driving_Logic SHALL turn the Car heading by up to 120 degrees per second, scaled by the smaller of 1 and the absolute Car speed divided by 15.
6. WHILE the Car speed is 0, THE Driving_Logic SHALL leave the Car heading unchanged.
7. WHILE the Car is further from the nearest usable road centre line than half the road width, THE Driving_Logic SHALL limit the absolute Car speed to 40 percent of the top speed.
8. IF a time step would move the Car into a blocked area or outside the map extent, THEN THE Driving_Logic SHALL keep the Car at its previous position and set the Car speed to 0.
9. FOR ALL Control_State sequences and time steps from 0 to 100 milliseconds, THE Driving_Logic SHALL return a Car with finite position, heading and speed.
10. FOR ALL Car states outside every blocked area, THE Driving_Logic SHALL return a Car outside every blocked area (invariant property).
11. THE Driving_Logic SHALL read no system clock; the caller SHALL pass the time step in milliseconds.
12. WHEN a frame lasts longer than 100 milliseconds, THE City_Run SHALL advance the Driving_Logic by 100 milliseconds only, in Fixed_Steps.
13. WHEN the Car moves, THE City_Run SHALL add the length of the movement to the distance driven.
14. WHEN the Car moves, THE City_Run SHALL call `Engine.feedPosition` once per frame with the Car position, heading and a timestamp in milliseconds from the frame loop.

### Requirement 3: Controls on keyboard and touch

**User Story:** As a player on a desktop or a phone, I want to steer with keys or with on-screen buttons, so that I can play on either.

#### Acceptance Criteria

1. THE City_Run SHALL map the keys ArrowUp and W to throttle, ArrowDown, S and Space to brake, ArrowLeft and A to steer left, and ArrowRight and D to steer right.
2. WHEN the window loses focus, THE City_Run SHALL set the Control_State to all off.
3. WHILE the Map_Overlay is open, THE City_Run SHALL ignore the driving keys for the Car.
4. THE Touch_Controls SHALL show four buttons labelled "Left", "Right", "Gas" and "Brake", each at least 44 by 44 CSS pixels.
5. WHILE a pointer is pressed on a Touch_Controls button, THE City_Run SHALL set the matching Control_State field on, and WHEN the pointer is released or cancelled, THE City_Run SHALL set it off.
6. WHILE keyboard and touch input are both active, THE City_Run SHALL combine them, so that a field is on when either source has it on.
7. THE City_Run SHALL prevent the browser from scrolling when an arrow key or Space is used for driving.
8. THE Touch_Controls SHALL carry an accessible name on every button and SHALL be reachable with the Tab key.

### Requirement 4: Runs

**User Story:** As a player, I want a destination given to me and a result when I arrive, so that each drive is a small goal.

#### Acceptance Criteria

1. WHEN the player starts, THE City_Run SHALL pick a destination with the Destination_Picker, set it with `Engine.setDestination` and enter Run_State `driving`.
2. THE Destination_Picker SHALL pick a place that is not the previous destination, is at least 200 world units in a straight line from the Car, and has a route from the Car position.
3. THE Destination_Picker SHALL take its random numbers from a seeded generator passed in, so that the same seed and inputs give the same pick.
4. WHILE the Run_State is `driving`, THE City_Run SHALL add each time step to the elapsed time of the Run.
5. WHEN `Engine.getGuidance` reports `arrived`, THE City_Run SHALL enter Run_State `arrived` and show the Run_Result with the time, the distance and the Score.
6. WHILE the Run_State is `arrived`, THE City_Run SHALL ignore driving input for the Car and SHALL keep the elapsed time fixed.
7. WHEN the player presses the "Next run" button or the Enter key in Run_State `arrived`, THE City_Run SHALL pick a new destination and start a new Run with elapsed time 0 and distance 0.
8. THE City_Run SHALL compute the Score as `min(1000, round(1000 * parMs / max(elapsedMs, 1)))`, where `parMs` is the length of the first route of the Run divided by 40 world units per second, in milliseconds.
9. FOR ALL pairs of elapsed times where the first is shorter, THE City_Run SHALL give a Score at least as high for the first (monotone property).
10. IF `Engine.setDestination` returns a `NoWayResult` for a picked place, THEN THE City_Run SHALL try another place, and IF no place has a route, THEN THE City_Run SHALL show the message of the last `NoWayResult` and stay in Run_State `ready`.
11. THE City_Run SHALL read no system clock in the Run logic; the caller SHALL pass the time step in milliseconds.
12. THE City_Run SHALL show the destination place name in the HUD during a Run.

### Requirement 5: Guidance and rerouting

**User Story:** As a player, I want to be told where to turn and to get a new route when I take another street, so that I am never lost.

#### Acceptance Criteria

1. WHILE the Run_State is `driving`, THE HUD SHALL show the guidance sentence from `Engine.getGuidanceSentence` and the distance left from `Engine.getGuidance`.
2. WHEN the guidance sentence changes, THE City_Run SHALL announce it to screen readers through a polite live region.
3. WHEN the Reroute_Detector sees `Engine.getRerouteCount()` go up, THE HUD SHALL show the message "You left the route. A new route was found." for 4 seconds of game time.
4. WHILE the Car stays on the route, THE Reroute_Detector SHALL report no reroute.
5. IF the Engine has no route from the Car position to the destination, THEN THE HUD SHALL show the message of the `NoWayResult` and SHALL NOT draw a route.
6. WHEN a reroute happens, THE City_Run SHALL keep the elapsed time and distance of the Run running.
7. THE Autopilot SHALL reach the destination of a Run from the start place for every place of the Map_File within 300 seconds of game time (test property of the whole loop).

### Requirement 6: Views

**User Story:** As a player, I want to see the road ahead, a minimap and, when I want, the whole map, so that I can plan.

#### Acceptance Criteria

1. THE City_Run SHALL mount the Tilted_Main_View with `mountTiltedView` once, on the main canvas, when the page starts.
2. THE City_Run SHALL mount the Minimap with `mountMinimap` once, on its own canvas, when the page starts, and SHALL keep it visible during every Run_State.
3. WHEN the player presses the M key or the "Map" button, THE City_Run SHALL open the Map_Overlay, mount the Full_Map with `mountFullMap` and move the keyboard focus into the Map_Overlay.
4. WHILE the Map_Overlay is open, THE City_Run SHALL pause the Car and the Run timer.
5. WHEN the player presses the Escape key or the "Close" button, THE City_Run SHALL destroy the Full_Map, close the Map_Overlay, resume the Run and return the keyboard focus to the control that opened it.
6. WHEN the player selects a place or a spot on the Full_Map, THE City_Run SHALL receive the selection through the `onSelect` option, set the destination with `Engine.setDestination`, close the Map_Overlay and start a new Run with elapsed time 0 and distance 0.
7. IF a mount function returns a `ViewError`, THEN THE City_Run SHALL show its message in the HUD.
8. THE City_Run SHALL pass `onNotice` to every mount and show each notice message in the HUD.
9. THE City_Run SHALL pass `liveRegion` to the Full_Map.
10. THE City_Run SHALL use no function of the engine or the views that is not exported by `kit/engine/src/index.ts`.
11. THE City_Run SHALL pass the option `playerMarker: "vehicle"` to `mountTiltedView`, `mountMinimap` and `mountFullMap`.

### Requirement 7: Look

**User Story:** As the owner, I want an original look made of plain shapes with one palette file, so that art can be swapped in later.

#### Acceptance Criteria

1. THE Palette_File SHALL hold every colour the application uses, for the map style keys and for the HUD.
2. THE Map_Builder SHALL write the `style.colors` and `style.lineStyles` of the Map_File from the Palette_File, using the kit's style keys only.
3. THE City_Run SHALL set the HUD colours from the Palette_File as CSS custom properties at start.
4. THE City_Run SHALL load no picture file, font file or other asset over the network, and SHALL draw every shape with canvas drawing or CSS.
5. THE Palette_File text colours on their background colours SHALL have a contrast ratio of at least 4.5 to 1.
6. THE City_Run SHALL name no existing game or product in its code, text, documents or Map_File.

### Requirement 8: Static build and page size

**User Story:** As the owner, I want a static site that works on a phone and on a desktop, so that it can be hosted anywhere.

#### Acceptance Criteria

1. THE City_Run SHALL build with `vite build` into static files that use relative paths.
2. WHILE the page runs, THE City_Run SHALL make no network request after the first load of its own files.
3. THE City_Run SHALL need no server, no account and no AI model at run time.
4. WHILE the window is 375 CSS pixels wide, THE City_Run SHALL show the page without horizontal scrolling, with the Tilted_Main_View, the Minimap, the HUD and the Touch_Controls all visible.
5. WHILE the window is 1280 CSS pixels wide, THE City_Run SHALL show the Tilted_Main_View, the Minimap and the HUD together, and THE Touch_Controls MAY be hidden.
6. WHEN the window is resized, THE City_Run SHALL call `resize()` on every mounted view handle.

### Requirement 9: Keyboard and screen reader use

**User Story:** As a player who uses only the keyboard, I want every function to work without a pointer, so that nothing is out of reach.

#### Acceptance Criteria

1. THE City_Run SHALL offer every function (drive, open the map, pick a place, close the map, next run) with the keyboard.
2. THE City_Run SHALL show a visible focus outline on every focusable element.
3. WHILE the Map_Overlay is open, THE City_Run SHALL keep the keyboard focus inside the Map_Overlay.
4. THE City_Run SHALL show a short help text with the driving keys and the map key on the page.
5. THE City_Run SHALL set the `lang` attribute, a page title, and landmark regions for the main view, the HUD and the controls.

### Requirement 10: Checks

**User Story:** As the author, I want automatic checks, so that the application keeps working.

#### Acceptance Criteria

1. THE Default_Suite SHALL contain unit tests and fast-check property tests for the Map_Builder, the Driving_Logic, the controls, the Destination_Picker, the Run logic, the Score and the Reroute_Detector.
2. THE Default_Suite SHALL run in under 60 seconds.
3. THE E2E_Suite SHALL play one full Run on a desktop window of 1280 by 800 pixels and one at 375 by 667 pixels with touch: a destination is given, the Car is driven along the route, the Car leaves the route and a new route appears, the Car arrives and the Run_Result is shown.
4. THE E2E_Suite SHALL check that the page makes no network request after load, that the 375 pixel layout does not scroll sideways, and that the Map_Overlay can be opened, used and closed with the keyboard only.
5. THE City_Run SHALL leave every file under `kit/engine/` unchanged, except by the Kit_Changes K1 and K2 of Requirement 11.
6. THE City_Run SHALL read the system clock only in the frame loop module and the page entry module, and a test SHALL fail when another source file uses `Date.now`, `new Date`, `performance.now` or `setTimeout`.
7. THE City_Run tasks SHALL include a task that verifies whether each Kit_Hook fired for this application and records the result in `apps/city-run/docs/hook-log.md`.
8. THE City_Run SHALL measure the median and 95th percentile frame time of the page in the E2E_Suite and the route time on the Map_File, and SHALL report them without a threshold that is later changed.
9. THE City_Run SHALL run `npm --prefix kit/engine run test` and `npm run test:kit` in `kit/` before each commit.
10. THE E2E_Suite SHALL contain a separate check that holds the real keys ArrowUp and ArrowLeft down with `keyboard.down` on a window of 1280 by 800 pixels and verifies through the Test_Probe that the Car position changes and the Car heading changes.
11. THE E2E_Suite SHALL contain a separate check on a window of 375 by 667 pixels with touch that presses the on-screen "Gas" button with a real pointer press and verifies through the Test_Probe that the Car position changes.

### Requirement 11: Kit changes

**User Story:** As the kit maintainer, I want what City Run needs and the kit lacks added to the kit, so that both applications gain.

#### Acceptance Criteria

1. THE Engine SHALL provide `getRerouteCount()` (K1) that returns a whole number that goes up by one each time the Engine replaces the route after the player left it, stays unchanged while the player is on the route, and is 0 after `setDestination` and after `clearDestination`.
2. THE K1 change SHALL come with Engine tests for each rule of criterion 1, an entry in `kit/engine/docs/api.md`, an entry in `kit/.kiro/steering/engine-api.md`, a passing steering facts test, and its own commit, made before the City_Run Run logic tasks.
3. THE mount functions `mountTiltedView`, `mountMinimap` and `mountFullMap` SHALL accept one shared option `playerMarker` (K2) with the values `"arrow"` and `"vehicle"`, where `"arrow"` is the default and keeps the present drawing unchanged. The value is the generic "vehicle" because the engine's boundary tests forbid the word "car" in engine source.
4. WHEN `playerMarker` is `"vehicle"`, THE views SHALL draw the player as a small rounded body with a clear front, turned to the heading, and THE Tilted_Main_View SHALL also draw side faces.
5. IF `playerMarker` is any value other than `"arrow"` or `"vehicle"`, THEN THE mount function SHALL return a `ViewError` with a plain message that names the option and the allowed values.
6. THE K2 change SHALL come with tests, entries in `kit/engine/docs/views-api.md` and in `kit/.kiro/steering/engine-api.md`, a passing steering facts test, and its own small commits, made before the City_Run view mounting task.
7. THE Kit_Changes SHALL keep every existing engine test unchanged and passing, including the two engine tests that scan engine source for the word "car" as an application concept.
8. WHEN a spec amendment is made, THE City_Run SHALL change `requirements.md`, `design.md` and `tasks.md` in one commit.
9. THE City_Run SHALL name each Kit_Change in the checkpoint report.

### Requirement 12: Kit template fixes

**User Story:** As a kit user, I want the spec template to cover the gaps City Run found, so that the second application starts from a better template.

#### Acceptance Criteria

1. THE Kit_Template SHALL contain a Glossary section in `requirements.md`.
2. THE Kit_Template SHALL contain a "Goal and result" section in `requirements.md`, `design.md` and `tasks.md` that covers the goal, the timer, the score and the result.
3. THE Kit_Template SHALL state that logic reads no system clock and that time is passed in, with a requirement line and a test line for it.
4. THE Kit_Template SHALL write the engine folder in every command as the placeholder `<ENGINE_DIR>`.
5. THE Kit_Template SHALL state in its Map part that the map style lives inside the map file and that the palette file feeds a map builder.
6. THE Kit_Template SHALL contain parts for build and hosting (static files, relative paths, no network), error handling, and small screen (375 px) and keyboard use.
7. THE Kit_Template tasks SHALL contain a hook check step and SHALL be written as small tasks with one commit each, code and tests together.
8. THE kit template test SHALL stay passing, and WHEN a test assertion states the old wording, THE City_Run tasks SHALL change only that assertion and the task report SHALL say so.

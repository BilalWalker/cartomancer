# Requirements Document

## Introduction

The landing page is the first page a visitor opens. It is a static page in `site/` that runs the kit itself: the visitor plays with a real map within five seconds, with no screenshot and no video of the product. The page shows a live tilted view of the City Run map with a vehicle that drives on its own, lets the visitor close a street and see the route replan, shows the three map views side by side, previews both applications, replays how a map is drawn in the maker, explains what is in the kit, and ends with a footer. One command at the repository root builds the page, both applications and the maker into one folder that works from any sub-path on static hosting.

The page uses the kit's public API only and imports what City Run, Room Finder and the maker already export. It changes no kit, application or maker code except where an export line is needed, and each such change is listed in the checkpoint report.

**Scope after the amendment.** This spec builds the Hero (full-bleed, close zoom), the root Site_Build with its sub-path browser check, the Block the road Section and the One map three views Section. The Two apps one kit cards (Requirement 8), Draw your own (Requirement 9), In the box with the Counts_Script (Requirement 10), the Footer (Requirement 11) and the final measurements are OUT OF SCOPE: the owner builds them afterwards as further sections. The page structure keeps this possible: `main` holds a list of Sections, and each Section is its own module and its own element.

**Last hero round (amendment).** Three changes to the Hero, all inside `site/`, with no change to the kit, the applications or the maker: (1) a plain mouse wheel and one finger over the Hero scroll the page, the mouse drags the map, two fingers move the map, and the map zooms with Ctrl+wheel, the two-finger pinch, the `+` and `-` keys and two on-canvas zoom buttons (Requirements 3.1, 3.2, 3.13 to 3.17, 14.5); (2) the Hero opens close on the Vehicle from its first drawn frame (Requirement 1.13); (3) the rule that no ground outside the City_Map may show is dropped, ground outside the map is drawn in the City_Map's ground colour, and the Vehicle on the Vehicle_Row and inside the canvas comes first (Requirements 1.9, 1.11, 1.12, 2.4).

## Glossary

- **Landing_Page**: the page in `site/` that a visitor opens first; the system described by this document.
- **Kit**: the engine, the views and the starter pieces in `kit/`.
- **Engine**: the kit's map engine; it finds routes and guidance.
- **City_Map**: the map file `apps/city-run/maps/city.map.json`, loaded as text by the Landing_Page.
- **City_View_Options**: the mount options City Run passes to the kit's tilted view: tilt angle, height factors, block detail and player marker. They are exported by City Run and imported, not copied. The Hero uses the tilt angle, block detail and player marker; it does not use height factors, because the kit's full map has no such option (decision D1).
- **Hero**: the first section: a full-width live tilted view of the City_Map, drawn by the kit's tilted full-map view (`mountFullMap` with `tilted: true`), with the headline, the guidance line and the three buttons.
- **Hero_Engine**: the Engine instance that holds the City_Map for the Hero and the sections that share it.
- **Autopilot**: City Run's function that turns the remaining route and the vehicle into driving controls.
- **Vehicle**: the moving player on the City_Map, driven by the Autopilot using City Run's driving code.
- **Guidance_Line**: the text line under the headline that shows the Engine's guidance sentence for the current route.
- **Dispatcher_Voice**: the voice of City Run's `voice.ts`: one dry, friendly dispatcher.
- **Page_Voice**: the one file in `site/` that holds every sentence the Landing_Page says that is not taken from the Dispatcher_Voice or the Engine.
- **Street_Closure**: a blocked area of kind `wall` added to the loaded City_Map in the Hero_Engine by the Block the road section, removed again by a second press.
- **Section**: one part of the page, each its own module and its own element in the list of Sections held by `main`. In scope: Hero, Block the road, One map three views, in that order. Out of scope (added later by the owner): Two apps one kit, Draw your own, In the box, Footer.
- **First_Screen**: the area of the page visible without scrolling at a viewport of 1280 by 800 px or 375 by 667 px.
- **Hero_Band**: the dark gradient band over the lower part of the Hero canvas that carries the headline, the sentence, the Guidance_Line and the three buttons.
- **Block_Width**: the distance between two neighbouring parallel streets of the City_Map in world units, measured from the City_Map; four blocks across are about four times that distance.
- **Vehicle_Row**: the vertical position of the Vehicle on the Hero canvas, as a fraction of the canvas height measured from the top.
- **Follow_Range**: the zoom range of the Hero while it follows the Vehicle: the zoom at which the canvas width spans between 2 and 4.5 Block_Widths (the zoom the Hero sets itself is 4 Block_Widths, `zoomForBlocks`), held within the kit's own zoom limits.
- **Opening_Frame**: the first frame the Hero draws on its canvas after the page loads, after the page is shown from a hidden tab, and after the Hero is destroyed and mounted again.
- **Zoom_Buttons**: the two real buttons on the Hero canvas, one that zooms in (plus) and one that zooms out (minus).
- **Wheel_Hint**: the short line from the Page_Voice that tells the visitor how to zoom, shown the first time a plain wheel passes over the Hero canvas.
- **Touch_Hint**: the short line from the Page_Voice that tells a touch visitor "two fingers to move the map, pinch to zoom", shown the first time one finger moves over the Hero canvas.
- **Hero_Ground**: the ground colour of the City_Map: the `ground` colour of City Run's palette, carried in the map file's `style` and drawn by the kit's tilted view under the whole canvas below the horizon, so ground outside the City_Map is drawn in it.
- **Live_Canvas**: a canvas on which the Landing_Page runs a kit view or the maker's drawing core. The Live_Canvas of the Hero runs the kit's tilted full-map view (`mountFullMap` with `tilted: true`); the Live_Canvases of the One map three views Section run `mountMinimap`, `mountFullMap` and `mountTiltedView`.
- **Text_Alternative**: a description in text that a screen reader reads for a Live_Canvas.
- **Visible**: a Section whose canvas intersects the viewport while the tab is shown.
- **Reduced_Motion**: the visitor setting `prefers-reduced-motion: reduce`.
- **Replay**: the fixed, scripted sequence in Draw your own that draws roads one by one, adds two places and draws the route between them.
- **Replay_Script**: the fixed list of steps the Replay performs.
- **Maker_Core**: the maker's pure drawing logic in `kit/maker/src/model` (the tool state machine and the junction functions), used without the maker's page.
- **Counts_Script**: the script that reads the repository at build time and writes the numbers of tests and specs.
- **Counts_File**: the file the Counts_Script writes; the page reads its numbers from it.
- **Code_Sample**: the eight-line code sample in the In the box section that loads a map and asks for a route.
- **Site_Build**: the one command at the repository root that writes the Landing_Page, City Run, Room Finder and the maker into one output folder.
- **Site_Folder**: the output folder of the Site_Build: page at the root, applications under `city-run/`, `room-finder/` and `maker/`.
- **Frame_Time**: the time from the start of a frame callback to the end of its drawing, measured in a real browser.
- **Early_Look**: a real-browser check of the Hero made right after the Hero first draws, before the other Sections are built.
- **Checkpoint**: a stop after which the work is reported and reviewed before it goes on.

## Requirements

### Requirement 1: The Hero shows a live City Run map

**User Story:** As a visitor, I want the first screen to be a working map, so that I am playing with the kit within five seconds.

#### Acceptance Criteria

1. THE Hero SHALL show a tilted view of the City_Map, mounted with the kit's tilted full-map view (`mountFullMap` with `tilted: true`) on a full-bleed Live_Canvas that sits behind the header and covers the whole First_Screen: its width equals the width of the browser viewport and its height is at least the viewport height, at every viewport width from 375 px to 2560 px.
2. THE Hero SHALL load the City_Map from the same map file text that City Run loads, and THE Landing_Page SHALL contain no copy of that map file text in `site/`.
3. THE Hero SHALL mount the kit's tilted full-map view with the City_View_Options imported from City Run (tilt angle, block detail and player marker), so that a change to the City_Map or to the City_View_Options shows in the Hero after a rebuild, without any edit in `site/`.
4. THE Hero SHALL turn block detail on, using the same block detail value that City Run passes to its own tilted view. THE Hero's buildings SHALL be drawn with the kit's default height factor, because the kit's full map has no height factor option.
5. WHEN the page has loaded on a desktop computer, THE Hero SHALL draw its first frame within 5000 ms of navigation start, and the frame SHALL show the City_Map's roads and buildings.
6. IF the City_Map cannot be loaded, THEN THE Landing_Page SHALL show the Engine's plain error message, naming the problem, in the Hero's area, SHALL draw no part of the City_Map on the Live_Canvas, and SHALL keep every other Section readable and its links working.
7. IF the kit refuses the mount of a view, THEN THE Landing_Page SHALL show the kit's plain refusal message in the Section of that view, SHALL leave no partly drawn view in that Section, and SHALL keep every other Section working.
8. WHERE the visitor's browser setting asks for reduced motion, THE Hero SHALL draw the tilted view as a still frame and SHALL NOT animate it.
9. WHILE the Hero is running and the camera follows the Vehicle, THE Hero SHALL keep the camera at the Follow_Range, so that the visible width of the canvas spans between 3.5 and 4.5 Block_Widths at a viewport of 1280 by 800 px and at least 2 and at most 4.5 Block_Widths at every viewport width from 375 px to 2560 px. WHEN the visitor has zoomed the camera (Requirement 3.2), THE Hero SHALL keep the zoom the visitor set while the camera returns to the Vehicle (Requirement 3.8). The map bounds do not limit the zoom.
10. THE Hero SHALL keep the headline, the sentence, the Guidance_Line and the three buttons over the Hero canvas on the Hero_Band, so that at 1280 by 800 px and at 375 by 667 px no part of the Hero (canvas, headline, sentence, Guidance_Line or any of the three buttons) lies below the bottom edge of the First_Screen.
11. WHERE the camera shows ground outside the City_Map, THE Hero SHALL draw that ground in the Hero_Ground colour, so that the canvas below the horizon shows no empty or unpainted area, at every viewport width from 375 px to 2560 px. THE Landing_Page SHALL take this colour from City Run's palette through the map file, and SHALL define no ground colour of its own.
12. THE Hero SHALL NOT limit the camera by the bounds of the City_Map, and THE lower limit of the zoom-out SHALL be the kit's own zoom limit.
13. THE Hero SHALL draw the Opening_Frame already at the Follow_Range zoom with the Vehicle on the Vehicle_Row (Requirement 2.4), and SHALL NOT draw any frame that shows the whole City_Map or any other camera before it. This holds after the page has loaded, for a page loaded in a hidden tab (the first frame drawn after the tab is shown), and after the Hero is destroyed and mounted again (Requirements 5.3 to 5.5).
14. IF the Hero cannot frame the Vehicle before the kit draws (for example the camera cannot be read from the view yet), THEN THE Hero SHALL keep the canvas hidden until the camera is framed, and SHALL NOT show a frame at another camera.

### Requirement 2: The Vehicle drives by itself

**User Story:** As a visitor, I want a vehicle to drive on its own and the camera to follow it, so that the page feels alive without any input.

#### Acceptance Criteria

1. WHEN the Hero has drawn its first frame, THE Landing_Page SHALL place the Vehicle on a place of the City_Map that has a route to at least one other place, and SHALL call `setDestination` with a different place that has a route from the Vehicle's position, within 1 frame of that first frame.
2. WHILE the Hero is running, THE Landing_Page SHALL drive the Vehicle with City Run's Autopilot and City Run's driving code.
3. WHILE the Hero is running, THE Landing_Page SHALL call `feedPosition` exactly once per frame, with the Vehicle's position, heading and a timestamp passed in by the frame loop.
4. WHILE the Hero is running and the camera follows the Vehicle, THE tilted view SHALL draw the Vehicle on a Vehicle_Row between 0.55 and 0.65 of the canvas height (about 0.60, so that the view looks ahead of the Vehicle), at the horizontal centre of the canvas within 10% of the canvas width, on every drawn frame, at 1280 by 800 px and at 375 by 667 px, also with the Vehicle at a corner of the City_Map. The Vehicle SHALL stay inside the canvas with a margin of at least 5% of the canvas width and height on every side, so that the Vehicle is always on the screen while the camera follows it. The map bounds do not limit this criterion, and no exception applies to it.
5. WHEN the Engine reports that the Vehicle has arrived, THE Landing_Page SHALL choose a place that has a route from the Vehicle's position and is different from the place just reached, and SHALL call `setDestination` with it within 1 frame of the arrival report.
6. THE Landing_Page SHALL read the system clock only in the frame-loop module. The logic that chooses places and drives the Vehicle SHALL receive time as a numeric value in milliseconds.
7. IF no place other than the one just reached can be reached from the Vehicle's position, THEN THE Landing_Page SHALL show a plain-words message in the Guidance_Line stating that no destination can be reached, SHALL NOT draw a route, and SHALL keep the Vehicle stationary and the Hero running.
8. IF the City_Map has fewer than 2 places, THEN THE Landing_Page SHALL show a plain-words message in the Guidance_Line stating that there is nowhere to drive, SHALL NOT draw a route, and SHALL NOT call `setDestination`.

### Requirement 3: The visitor can drag, zoom and click

The camera is not limited by the City_Map bounds (Requirement 1.12); the zoom limits of criteria 2 and 3 are the kit's own.

**User Story:** As a visitor, I want to drag, zoom and click the live map, so that I can try the kit myself.

#### Acceptance Criteria

1. WHEN the visitor drags on the Hero canvas with the mouse, THE Hero SHALL move the camera so that the grabbed map point stays within 2 pixels of the pointer position on every frame of the drag, and SHALL NOT scroll the page during that drag. One finger does not drag the map (see 3.16).
2. WHEN the visitor turns the mouse wheel while holding the Ctrl key over the Hero canvas (which includes the trackpad pinch that browsers report as Ctrl+wheel), pinches with two fingers on it, presses the `+` or `-` key while the canvas has focus, or presses a Zoom_Button, THE Hero SHALL zoom the camera, keep the map point under the pointer (under the midpoint of the two fingers, or under the canvas centre for a key or a Zoom_Button) within 2 pixels of its position before the zoom step, and keep the zoom level between the kit's minimum and maximum zoom limits.
3. IF a Ctrl+wheel turn, a pinch, a key or a Zoom_Button would take the zoom level beyond the kit's minimum or maximum zoom limit, THEN THE Hero SHALL hold the zoom level at that limit and leave the camera position otherwise unchanged.
4. WHEN the visitor clicks or taps a place on the Hero canvas, THE Landing_Page SHALL set that place as the new destination of the Vehicle.
5. WHEN the visitor clicks or taps a road on the Hero canvas at a spot that is not on a place, THE Landing_Page SHALL set the nearest point on that road as the new destination of the Vehicle.
6. WHEN the destination is changed by a click or a tap, THE Guidance_Line SHALL show the new guidance sentence from the Engine within one frame (at most 17 ms at 60 frames per second).
7. WHEN a pointer press and release moves less than 5 pixels in total, THE Hero SHALL treat the gesture as a click or tap and SHALL NOT move the camera.
8. WHEN the visitor ends a mouse drag, a two-finger move or a zoom, THE Hero SHALL wait 2 seconds without further camera input and then move the camera back to the Vehicle within 1 second, so that the Vehicle is never off screen for longer than 3 seconds. The Landing_Page builds this 1-second glide itself from repeated camera moves and then calls the kit's `follow`, because `follow` alone recentres at once (decision D4).
9. IF the visitor starts a new mouse drag, two-finger move or zoom while the camera is returning to the Vehicle, THEN THE Hero SHALL stop the return and follow the visitor's input.
10. IF a click or tap has no route, THEN THE Landing_Page SHALL show the Engine's plain no-way message in the Dispatcher_Voice in the Guidance_Line, SHALL keep the Vehicle's earlier destination and route unchanged, and SHALL keep the message visible for at least 3 seconds or until the next destination is set.
11. THE Hero SHALL offer the same actions with the keyboard when the Hero canvas has focus: arrow keys move the camera, plus and minus zoom within the kit's zoom limits, the kit's `]` and `[` keys move the focus to the next and the previous place, and Enter sets the focused place as the destination. The Tab key leaves the canvas and does not move between places (see 14.9).
12. WHEN a place has keyboard focus, THE Hero SHALL show a visible focus indicator on that place and SHALL announce the place's name to assistive technology.
13. WHEN the visitor turns the mouse wheel over the Hero canvas without the Ctrl key, THE Hero SHALL leave the wheel event to the browser so that the page scrolls, SHALL NOT call `preventDefault` on it, SHALL NOT zoom the map, and SHALL NOT count it as camera input for Requirement 3.8.
14. THE Hero SHALL show two Zoom_Buttons on the Hero canvas, labelled with an `aria-label` taken from the Page_Voice, each a real button with a touch target of at least 44 px by 44 px, reachable with the Tab key after the canvas and operable with the Enter and Space keys, and placed so that they cover neither the headline, the sentence, the Guidance_Line, the three buttons nor the Play button of Requirement 5.1 at 1280 by 800 px and at 375 by 667 px.
15. WHEN a plain wheel passes over the Hero canvas for the first time since the page loaded, and the browser reports a fine pointer (`any-pointer: fine`), THE Landing_Page SHALL show the Wheel_Hint, taken from the Page_Voice, announce it once in the Hero's polite live region, and hide it within 6 seconds; THE Landing_Page SHALL show it at most once per page load, and SHALL NOT show it when the device reports no fine pointer (touch-only use).
16. WHEN one finger moves over the Hero canvas, THE Hero SHALL leave the touch events to the browser so that the page scrolls vertically, SHALL NOT call `preventDefault` on any touch event of a one-finger move, SHALL NOT pan the map by it, and SHALL NOT count it as camera input for Requirement 3.8. THE Landing_Page SHALL set the canvas to allow vertical panning by the browser (CSS `touch-action: pan-y`, set again after every mount because the kit sets `none`) and SHALL stop one-finger touch events and the pointer events of a touch before the kit's own touch and pointer handlers, so that the kit does not pan the map or call `preventDefault`. A one-finger press and release that moves less than 5 pixels is a tap and sets the destination as in 3.4 and 3.5 (see 3.7).
17. WHEN two fingers move on the Hero canvas, THE Hero SHALL move the camera so that the map point under the midpoint of the two fingers stays within 2 pixels of that midpoint on every frame, SHALL zoom the camera by the change of the distance between the fingers with the map point under the midpoint within 2 pixels of it and the zoom level between the kit's limits (see 3.2 and 3.3), and SHALL call `preventDefault` on those touch events so that the page neither scrolls nor zooms during the gesture.
18. WHEN one finger moves over the Hero canvas for the first time since the page loaded, and the browser reports a coarse pointer (`any-pointer: coarse`) and no fine pointer, THE Landing_Page SHALL show the Touch_Hint, taken from the Page_Voice, announce it once in the Hero's polite live region, and hide it within 6 seconds; THE Landing_Page SHALL show it at most once per page load, at the place and with the clearance of the Wheel_Hint, and SHALL NOT show it when the device reports a fine pointer.
19. THE Hero SHALL show, while no destination has been clicked, the hint "Click a place on the map to send the vehicle there." THE hint SHALL be taken from the Page_Voice, SHALL be visible text and not only part of the canvas label, and SHALL be removed when a click or a tap on the Hero canvas sets a destination (criteria 4 and 5). It is a line of its own and does not use the slot of the Wheel_Hint and the Touch_Hint. (Owner decision 2.)

### Requirement 4: Headline, one sentence and three buttons

**User Story:** As a visitor, I want to know at once what this is and where to go next, so that I can choose my next step.

#### Acceptance Criteria

1. THE Hero SHALL show exactly one headline of 1 to 6 words, taken from the Page_Voice, in a font size of at least 32 px at a viewport width of 1280 px and at least 24 px at a viewport width of 375 px.
2. THE Hero SHALL show exactly one sentence of 1 to 25 words, taken from the Page_Voice, that states what the kit is, placed below the headline.
3. THE Hero SHALL show the Guidance_Line immediately below the headline, with no other visible element between the two, and THE Guidance_Line SHALL write every distance with the unit label "m", set on the Engine as City Run sets it (the `distanceUnitLabel` option with City Run's `DISTANCE_UNIT_LABEL`), for example "Turn right in 245 m".
4. THE Hero SHALL show exactly three buttons labelled "Play City Run", "Find a room" and "Draw your own map", in that order in the reading order of the page and in the keyboard tab order.
5. WHEN the visitor activates a button by mouse click, touch tap, or the Enter or Space key while it has keyboard focus, THE Landing_Page SHALL open City Run for "Play City Run", Room Finder for "Find a room" and the maker for "Draw your own map", in the same browser tab, through a relative link.
6. WHEN the visitor clicks the lake in the Hero, THE Landing_Page SHALL replace the text of the Guidance_Line with the lake line of the Dispatcher_Voice within 100 ms and SHALL NOT navigate away from the page.
7. WHILE the Hero_Band lies over the map, THE Landing_Page SHALL keep the contrast ratio between every text colour over the band (headline, sentence, Guidance_Line and button labels) and the Hero_Band as drawn over the map behind it, measured at the lightest map colour the band can lie over, at 4.5 to 1 or higher.
8. IF a relative link of a button cannot be opened because its target is missing, THEN THE Landing_Page SHALL leave the visitor on the landing page and SHALL show a message in the Guidance_Line stating that the destination is not available.

### Requirement 5: Reduced motion, hidden tab and off-screen Hero

**User Story:** As a visitor who is sensitive to motion or who has left the page, I want the page to stop moving and stop using my computer, so that it is comfortable and light.

#### Acceptance Criteria

1. WHERE Reduced_Motion is set, THE Hero SHALL draw one still frame of the City_Map with a keyboard-focusable Play button, SHALL NOT run the Autopilot, and SHALL draw no further frames until the Play button is activated, except frames required by criterion 7.
2. WHERE Reduced_Motion is set, WHEN the visitor activates the Play button by pointer, Enter key or Space key, THE Hero SHALL start the Autopilot and the camera follow, and SHALL draw the first animated frame within 1 second of the activation.
3. WHILE less than 1 pixel of the Hero canvas intersects the viewport (not Visible), THE Landing_Page SHALL draw 0 Hero frames and SHALL NOT advance the Vehicle for the Hero. The kit has no pause call, so the Landing_Page stops the Hero's view by destroying it and mounts a new one on the same canvas when the Hero returns (decision K2).
4. WHILE the tab is hidden, THE Landing_Page SHALL draw 0 frames and SHALL NOT advance the Vehicle. The same destroy and remount applies (decision K2).
5. WHEN the tab is shown again or the Hero becomes Visible, THE Landing_Page SHALL continue from the Vehicle position held at the moment of the pause, SHALL advance the Vehicle on the first resumed frame by no more than one normal frame step (the hidden or off-screen duration is not added to the simulation), SHALL keep the distance left from increasing by more than that one step, and SHALL NOT start a reroute caused by the pause.
6. WHEN the page has been loaded in a hidden tab and is then shown, THE Hero SHALL draw its first frame within 1 second of the tab being shown.
7. WHEN the viewport is resized or the device is turned, THE Hero SHALL resize its canvas to the new layout size within 500 milliseconds, SHALL keep drawing (a still frame under Reduced_Motion, animated frames otherwise), and SHALL NOT reset the Vehicle position or the Autopilot route.

### Requirement 6: Block the road

**User Story:** As a visitor, I want to close a street and watch the route change, so that I see the engine replan.

#### Acceptance Criteria

1. THE Block the road Section SHALL show exactly one button that closes one street of the City_Map (the road `r-n-1-2-n-1-3`), and the button label SHALL contain the name of the place beside that street ("Clock Hall"), read from the City_Map, because the streets of the City_Map carry no names (decision D2).
2. WHEN the visitor presses the button while the street is open, THE Landing_Page SHALL add one Street_Closure to the loaded City_Map and load the changed map into the Hero_Engine with `loadMap` within 100 ms of the press.
3. WHEN the Street_Closure is loaded, THE Engine SHALL leave out every road that the Street_Closure crosses.
4. WHEN the Street_Closure is loaded and a route to the destination exists, THE Hero_Engine SHALL replan the route of the Vehicle from the Vehicle's current position to the same destination within 500 ms, and the new route SHALL NOT use any road that the Street_Closure crosses.
5. WHEN the Street_Closure is loaded, THE status line SHALL say in plain words which street is closed and that the route now goes round it, as exactly one line taken from the Page_Voice, for example "The street by Clock Hall is closed. The route now goes round it." THE Landing_Page SHALL add no new sentence to the Dispatcher_Voice for it. (Owner decision 1. Before it, the line was City Run's `viewNotice` wrapper around the Engine's own notice text for the closed road, decision D3.)
6. WHEN the visitor presses the button while the street is closed, THE Landing_Page SHALL remove the Street_Closure, load the original City_Map text into the Hero_Engine with `loadMap`, and show exactly one line that says the street is open, taken from the Page_Voice.
7. IF the Street_Closure leaves no way from the Vehicle to the destination, THEN THE Landing_Page SHALL show the no-way line of the Dispatcher_Voice, SHALL NOT draw a route, and SHALL set a new destination that has a route from the Vehicle's current position.
8. IF the Street_Closure leaves no way to any place of the City_Map, THEN THE Landing_Page SHALL show the no-way line of the Dispatcher_Voice, SHALL NOT draw a route, and SHALL keep the button usable so that the visitor can open the street again.
9. THE button label SHALL state whether the next press closes or opens the street, and THE button SHALL expose its pressed or not-pressed state to a screen reader.
10. FOR ALL sequences of closing and opening the street, THE Hero_Engine SHALL hold a map equal to the City_Map after every opening (round-trip property).
11. WHEN the Street_Closure changes, THE Landing_Page SHALL announce the line shown in the Dispatcher_Voice in a polite live region that a screen reader reads.
12. WHILE the visitor operates the button by keyboard, THE Landing_Page SHALL let the Enter key and the Space key press the button, and the button SHALL show a visible focus indicator.

### Requirement 7: One map, three views

**User Story:** As a visitor, I want to see the minimap, the flat full map and the tilted map side by side, so that I understand what the kit draws.

#### Acceptance Criteria

1. THE One map three views Section SHALL show exactly three views, a minimap, a flat full map and a tilted map, each drawn on its own Live_Canvas.
2. THE three views SHALL read the same Engine instance and SHALL follow the same Vehicle, so that at every frame all three views show the same position, heading, route and destination.
3. WHEN the destination changes in one view, THE other two views SHALL show the new route in the frame that is drawn next, and no later than 1 frame (at most 34 ms at 30 frames per second or more) after the change.
4. WHILE the Section is not Visible, THE Landing_Page SHALL draw 0 frames of the three views and SHALL advance 0 simulation steps of the Vehicle.
5. WHEN the Section becomes Visible, THE Landing_Page SHALL resume drawing the three views within 1 frame, starting from the position, route and destination held when drawing stopped.
6. THE Section SHALL label each view with its name and exactly one sentence from the Page_Voice, and the label SHALL be readable by a screen reader as text, not only as part of the Live_Canvas.
7. IF the Engine finds no way to the chosen destination, THEN THE three views SHALL draw no route line, and THE Section SHALL show one plain-words message stating that no way was found, until a destination with a way is chosen.
8. AT 375 px viewport width, THE Section SHALL show the three views one under the other in the order minimap, flat full map, tilted map, with a document width equal to the viewport width (0 px of horizontal scrolling).

### Requirement 8: Two applications, one kit

OUT OF SCOPE of this spec: built by the owner afterwards as a further section.

**User Story:** As a visitor, I want to see both applications and open either one, so that I understand that one kit makes two different products.

#### Acceptance Criteria

1. THE Landing_Page SHALL show exactly two cards in the Two apps one kit Section, one for City Run and one for Room Finder, in that order.
2. WHEN a City Run card is Visible, THE Landing_Page SHALL draw a live preview of City Run's view on the card, and the preview SHALL show at least the map ground, the roads and the player marker.
3. WHEN a Room Finder card is Visible, THE Landing_Page SHALL draw a live preview of the clinic floor plan on the card, and the preview SHALL show the floor plan picture, at least one route line from a start position to a named room, and at least one room name.
4. THE Room Finder preview SHALL use the floor plan picture, the map file and the room names that Room Finder itself uses, imported from Room Finder and not copied into the Landing_Page.
5. IF the Room Finder floor plan picture or map file fails to load, THEN THE Landing_Page SHALL show the Text_Alternative of that card in place of the preview, keep the card's name, sentence and link, and show no broken-image icon.
6. EACH card SHALL contain one link to its application, and the link target SHALL be a relative path that works when the site is served from any sub-folder and when opened without a network connection.
7. WHEN a visitor activates a card link with the Enter key, a click or a tap, THE Landing_Page SHALL open the matching application, and the link SHALL be reachable with the Tab key in the order of the cards.
8. WHILE a card is not Visible, THE Landing_Page SHALL draw no frame of that card's preview.
9. THE Landing_Page SHALL give each card a name, exactly one sentence of at most 140 characters written in the Page_Voice, and a Text_Alternative of 1 to 150 characters that describes the preview.
10. WHILE the viewport width is 375 px, THE Landing_Page SHALL show both cards without horizontal scrolling, with each card's preview, name, sentence and link fully inside the viewport width.
11. A card for a City Run map (a map card) MAY carry a second line, "Drive this map", taken from the Page_Voice, below its sentence. (Owner decision 3. Limit: no other criterion of this spec covers the map cards; see "Named limits" below.)

### Requirement 9: Draw your own

OUT OF SCOPE of this spec: built by the owner afterwards as a further section.

**User Story:** As a visitor, I want to watch a map being drawn, so that I see how little work a map takes.

This Section is the first to cut if the budget runs short. If it is cut, it is a still of a small map with the button.

#### Acceptance Criteria

1. THE Draw your own Section SHALL show a Replay on a Live_Canvas that is at most 480 px wide and 320 px high at viewport widths of 640 px and above, and that fits within the viewport width without horizontal scrolling at a viewport width of 375 px.
2. WHEN the Replay runs, THE Landing_Page SHALL draw the roads of the Replay_Script one by one in script order, using the Maker_Core to add each road, snap its ends to nodes or roads within the Maker_Core's snap distance, and join crossings, with at least 300 ms and at most 1,500 ms between the start of one road and the start of the next.
3. WHEN the last road of the Replay_Script is drawn, THE Landing_Page SHALL add exactly two places whose names come from the Page_Voice and draw the route between them with the kit's view.
4. IF the route between the two places cannot be found, THEN THE Landing_Page SHALL show a plain-words message saying that no route exists, SHALL draw no route line, and SHALL keep the drawn map and both places visible.
5. WHEN the Replay has ended, THE Landing_Page SHALL show a restart button and an Open the maker button, WHERE the restart button, when activated by mouse, touch, Enter or Space, SHALL clear the Live_Canvas and run the Replay again from the first road, and the Open the maker button SHALL open the maker through a relative link.
6. FOR ALL steps of the Replay_Script, THE map after each step SHALL be a valid map file that the Engine loads without an error.
7. IF the Engine rejects the map after any step, THEN THE Landing_Page SHALL stop the Replay, SHALL show the finished map as a still with its route, and SHALL show a plain-words message that the Replay could not play.
8. THE Replay_Script SHALL be fixed: two runs of the Replay SHALL produce the same map, byte for byte when saved as a map file, at every step.
9. WHERE Reduced_Motion is set, THE Draw your own Section SHALL show the finished map with its route as a still and SHALL NOT run the Replay until the visitor activates the restart button.
10. WHILE the Section is not Visible, THE Landing_Page SHALL pause the Replay, and WHEN the Section becomes Visible again, THE Landing_Page SHALL resume the Replay from the step where it paused.
11. THE Replay SHALL end within 12 seconds from its start, not counting time spent paused.

### Requirement 10: In the box

OUT OF SCOPE of this spec (including the Counts_Script and the Counts_File): built by the owner afterwards as a further section.

**User Story:** As a developer, I want to see what is in the kit and how little code it takes, so that I can decide whether to use it.

#### Acceptance Criteria

1. THE In the box Section SHALL show exactly four blocks, in this order: engine, views, maker, and the `.kiro` folder with specs, steering and hooks, and each block SHALL consist of a title and a description of at most 30 words.
2. THE In the box Section SHALL show the Code_Sample, exactly eight lines long, that loads a map and asks for a route.
3. THE Landing_Page SHALL take the Code_Sample text from a source file that a test runs.
4. WHEN the test runs, THE test SHALL fail unless the code it runs is character-for-character identical to the Code_Sample text shown on the page, and SHALL fail unless that code returns a route on a map.
5. WHEN the Site_Build runs, THE Counts_Script SHALL read the repository and write the number of tests and the number of specs to the Counts_File, where the number of tests is the count of test cases declared in the repository's test files and the number of specs is the count of spec folders that contain requirements, design and tasks documents. THE Counts_Script SHALL count conservatively: a test case is one `it(` or `test(` call, and an `it.each(` or `test.each(` call counts the rows of its argument when that argument is a literal array and 1 otherwise, so that the page never states more test cases than exist.
6. THE Landing_Page SHALL show the numbers it reads from the Counts_File and SHALL contain no number of tests or specs typed by hand.
7. IF the number of tests or the number of specs shown in the page text differs from the value in the Counts_File, THEN THE test SHALL fail with a message naming the figure that differs.
8. IF the Counts_Script cannot read the repository, THEN THE Site_Build SHALL stop with a non-zero exit, SHALL print a plain message naming what could not be read, and SHALL NOT write a page or a Counts_File with missing or old numbers.
9. THE Code_Sample SHALL import only from the kit engine's documented public API entry point and SHALL NOT import from internal engine modules.

### Requirement 11: Footer

OUT OF SCOPE of this spec: built by the owner afterwards as a further section.

**User Story:** As a visitor, I want to find the licence, the repository and the credits, so that I know who made this and how I may use it.

#### Acceptance Criteria

1. WHEN the landing page finishes loading, THE Footer SHALL show the text "MIT" as the licence name, as a link whose target is the licence file at the repository root, and the link SHALL be reachable and activatable with the keyboard alone.
2. WHEN the landing page finishes loading, THE Footer SHALL show exactly one link to the repository, with link text that names the repository, and the link SHALL be reachable and activatable with the keyboard alone.
3. WHEN the landing page finishes loading, THE Footer SHALL show one credits line of 1 to 200 characters, written in the Page_Voice.
4. THE Footer SHALL contain no name of any game and no name of any commercial product, in its visible text, link text, link targets or alternative text.
5. IF the licence link or the repository link target cannot be opened, THEN THE Footer SHALL keep the licence name, the repository link text and the credits line visible and unchanged.
6. WHILE the viewport width is 375 px, THE Footer SHALL show the licence name, the repository link and the credits line fully, with no horizontal scrolling of the page caused by the Footer.

### Requirement 12: Reuse and public API only

**User Story:** As the maintainer, I want the page to reuse the kit and the applications by import, so that a later change shows up here with no edit.

#### Acceptance Criteria

1. THE Landing_Page SHALL import kit code only through the kit's public exports, and SHALL contain zero import statements that name a kit file by an internal path (a path below a kit package's source folder).
2. THE Landing_Page SHALL import City Run's view options, Autopilot, driving code, voice and palette from City Run's source, and SHALL contain zero copies of them (no duplicated definition of any of these in Landing_Page files). The street-closed line and the street-open line SHALL come from the Page_Voice (the street-closed line by owner decision 1; before it, it came from City Run's `viewNotice` around the Engine's notice text).
3. IF a kit defect blocks the Landing_Page, THEN THE Landing_Page work SHALL fix it in a separate commit that contains the fix and its tests, and SHALL list that commit in the checkpoint report.
4. WHERE the Landing_Page needs an export that an application or the maker does not yet provide, THE change SHALL consist of the export line only, SHALL be in its own commit, and SHALL be listed in the checkpoint report. The one planned export is `HERO_VIEW_OPTIONS` in City Run's views module (decision K1).
5. WHEN the default test suite and the browser checks of the Engine, the views, City Run, Room Finder and the maker are run after the Landing_Page is added, THE Landing_Page SHALL leave every one of those tests passing, with no test changed, skipped or loosened, and SHALL change no source file of those parts except export lines allowed by criterion 4.
6. THE Landing_Page SHALL create and drive the Engine only through the kit's mount functions, and SHALL read route, guidance and position only through the Engine's documented methods, without reading or writing its internal state.

### Requirement 13: One voice file and an own look

**User Story:** As the maintainer, I want all page text in one file and a distinct look, so that the page can be edited and restyled in one place.

#### Acceptance Criteria

1. THE Page_Voice SHALL be one file in `site/` that holds every visible sentence, button or link label, form label, `aria-label`, `title` text and image alternative text of the Landing_Page, except text taken from the Dispatcher_Voice, the Engine or the Counts_File.
2. IF a source file in `site/` other than the Page_Voice file and the test files contains a string identical to an entry held in the Page_Voice, THEN THE page-voice test SHALL fail and name the file and the entry.
3. THE Landing_Page SHALL define every colour value used by `site/` source files in one palette file in `site/`.
4. IF a `site/` source file other than the palette file contains a colour literal, THEN THE palette test SHALL fail and name the file.
5. THE palette file SHALL hold, for every non-neutral colour, a hue within 20 degrees of a hue in at least one application palette file, so that the Landing_Page is in the same colour family as the applications.
6. THE Landing_Page SHALL show the Hero_Band as a dark gradient over the live map, whose colour at its lightest point over the map has a relative luminance of at most 0.1, with text contrast against that colour of at least 4.5:1.
7. THE Landing_Page SHALL set body text to at least 18 px, headings to at least 32 px on viewports 768 px wide or more, and vertical padding of each section to at least 48 px, with no horizontal scrolling at 375 px width.
8. THE Landing_Page SHALL name no existing game or commercial product in its text, code, tests or documents.
9. THE page SHALL load no font from another host. It MAY use font files shipped in the repository under an open licence (SIL OFL or similar), each named with its licence and source in THIRD_PARTY.md. (Owner decision 7. Before: "THE Landing_Page SHALL use only system fonts, with no `@font-face` rule and no font file request, and IF a font file is requested, THE font test SHALL fail.")

### Requirement 14: Small screen, keyboard and screen reader

**User Story:** As a visitor with a phone, a keyboard or a screen reader, I want to use every part of the page, so that nothing needs a pointer.

#### Acceptance Criteria

1. THE Landing_Page SHALL work at a viewport width of 375 px, with the width of the page content no greater than the viewport width, so that no horizontal scrolling is possible.
2. THE Landing_Page SHALL give every button and link, including the two Zoom_Buttons, a touch target of at least 44 px by 44 px.
3. THE Landing_Page SHALL make every action reachable and operable with the keyboard alone, and SHALL keep a tab order that follows the Section order from top to bottom.
4. WHEN an element receives keyboard focus, THE Landing_Page SHALL show a visible focus mark on it that is at least 2 px thick and has a contrast of at least 3 to 1 against its background.
5. THE Landing_Page SHALL give every Live_Canvas a Text_Alternative that names what the canvas shows and states where its controls are on the page and which keys operate them. The Text_Alternative of the Hero canvas SHALL name the two Zoom_Buttons and the keys (Ctrl with the wheel, `+` and `-`, the arrow keys, `]` and `[`, Enter), SHALL say that one finger scrolls the page, two fingers move the map and a pinch zooms, and SHALL NOT say that the plain wheel zooms or that one finger drags the map.
6. WHEN the text of the Guidance_Line changes, THE Landing_Page SHALL announce the new text once in the Hero live region (the throttled live region is the only announcement; the Guidance_Line element itself is not a live region), and SHALL NOT announce more than one change per 2 seconds or any change that leaves the text the same.
7. THE Landing_Page SHALL keep every text and background pair at a contrast of at least 4.5 to 1, and every line and focus mark against its background at a contrast of at least 3 to 1.
8. THE Landing_Page SHALL provide, as the first focusable element on the page, a skip link that, when activated, moves the keyboard focus past the Hero canvas to the Block the road Section.
9. WHILE a Live_Canvas has the keyboard focus, THE Landing_Page SHALL let the Tab key and Shift+Tab move the focus to the next and previous focusable element in a single key press, so that the focus is never trapped.
10. WHERE Reduced_Motion is set, THE Landing_Page SHALL run no CSS animation or transition in the page chrome, meaning everything outside the Live_Canvas elements.

### Requirement 15: Speed

The dedicated frame-time and input-handling measurement tasks and the final measurements are OUT OF SCOPE of this spec (the owner adds them afterwards); the criteria stay as the targets of that later work. One exception for the last hero round: the Hero Frame_Time of criteria 1 to 3 and 7 is measured in task 13.4 and reported at the end of that round; the input-handling criteria 4, 6 and 8 stay out of scope.

**User Story:** As a visitor, I want the page to run smoothly, so that it looks finished and feels alive.

#### Acceptance Criteria

1. WHEN the speed check is run, THE Landing_Page SHALL measure the Hero Frame_Time in a real browser at 1280 px width and at 375 px width, using at least 300 consecutive frames per width after a warm-up of at least 60 frames, and SHALL report the median for each width in milliseconds.
2. THE Landing_Page SHALL have a median Hero Frame_Time of at most 17 ms at 1280 px width.
3. THE Landing_Page SHALL have a median Hero Frame_Time of at most 17 ms at 375 px width.
4. WHILE three Live_Canvases are Visible at the same time, THE Landing_Page SHALL handle each key press and each click within 100 ms, measured from the input event to the next completed frame that shows its effect.
5. WHEN a Live_Canvas is not Visible, THE Landing_Page SHALL stop running that Live_Canvas, so that it draws 0 frames and runs no animation loop while it is not Visible.
6. WHEN the Checkpoint report is written, THE Landing_Page SHALL include the measured median Hero Frame_Time for 1280 px width, the measured median for 375 px width, the number of frames measured, and the longest input-handling time measured under criterion 4, and SHALL NOT include estimated numbers.
7. IF a measured median Hero Frame_Time is above 17 ms, THEN THE Checkpoint report SHALL state plainly which width failed and the measured value, and the 17 ms limit SHALL NOT be raised.
8. IF an input-handling time measured under criterion 4 is above 100 ms, THEN THE Checkpoint report SHALL state plainly the measured value, and the 100 ms limit SHALL NOT be raised.

### Requirement 16: Static, offline, no AI

**User Story:** As the host, I want the page to be static files that need nothing after load, so that any simple web host can serve it.

#### Acceptance Criteria

1. THE Landing_Page SHALL build to static files only (pages, styles, scripts, data files and images), with no server code, no account or sign-in step, and no AI model called at run time.
2. THE Landing_Page SHALL use relative paths for every link, script, style and asset, with none beginning with a slash or a scheme, except the one repository link of Requirement 11.2, whose target is the absolute address https://github.com/BilalWalker/cartomancer, so that the page, its links to the maker and both applications, and its assets all work when served from a sub-path at least 2 folder levels deep on a host.
3. WHILE the Landing_Page is open after its load event has fired, THE Landing_Page SHALL make 0 network requests, including after any click, key press, scroll or resize, and the maps, the floor plan picture and the Counts_File SHALL be part of the build. Following a link to the maker or an application is a navigation by the user and is not counted.
4. THE Landing_Page SHALL make 0 requests, during and after load, to any origin other than the one that served the page, and SHALL load no web font, no script and no style from another origin.
5. THE Landing_Page SHALL contain no real-world map data, meaning no geographic coordinates, no map tiles and no data taken from a real place, and SHALL make no request to a map service.

### Requirement 17: Site build and hosting

**User Story:** As the author, I want one command that builds everything, so that the whole site can be uploaded in one step.

#### Acceptance Criteria

1. THE Site_Build SHALL be runnable as one command, with no arguments, from the repository root.
2. WHEN the Site_Build runs and all four builds succeed, THE Site_Build SHALL write the Landing_Page at the root of the Site_Folder, City Run under `city-run/`, Room Finder under `room-finder/` and the maker under `maker/`, each folder containing an entry page that loads.
3. THE Site_Build SHALL build the Landing_Page, City Run, Room Finder and the maker with relative asset paths (Vite `base: "./"`), so that each of the four builds works from any sub-path. The Counts_Script is out of scope.
4. WHEN the Site_Build runs, THE Site_Build SHALL build the four parts in the order City Run, Room Finder, maker, Landing_Page.
5. THE links in the Landing_Page to the three tools SHALL be relative paths, with no leading slash and no scheme or host, that resolve to an existing entry page inside the Site_Folder.
6. IF one of the four builds (Landing_Page, City Run, Room Finder, maker) fails, THEN THE Site_Build SHALL stop, SHALL show the plain message of the failed build naming which build failed, and SHALL exit with a non-zero exit code.
7. IF a build fails, THEN THE Site_Build SHALL NOT report success and SHALL NOT leave the Site_Folder looking like a complete site, so that a partial Site_Folder is never mistaken for a finished one.
8. WHEN the Site_Build finishes, THE Site_Build SHALL have changed no file in the source folders of the applications and the maker, apart from their own build output folders.
9. THE Site_Folder SHALL be ignored by git, and the `.kiro` folder SHALL NOT be ignored by git.
10. WHEN the Site_Folder is served from a sub-path, THE browser check SHALL open the Landing_Page, City Run, Room Finder and the maker, and SHALL find, for each page, that it loaded with zero failed requests (any request that returns an error status or does not complete) and zero uncaught page errors.
11. WHEN the Site_Build runs a second time without source changes, THE Site_Build SHALL produce a Site_Folder with the same set of files as the first run and SHALL exit with a zero exit code.

### Requirement 18: Tests

**User Story:** As the reviewer, I want checks that I can rerun, so that I can trust the page.

#### Acceptance Criteria

1. THE Landing_Page logic SHALL be pure code that runs in Node without a browser, covering: choosing the next place, building the Street_Closure, removing the Street_Closure, the Replay_Script steps, the counts, and the text checks.
2. THE Landing_Page SHALL have one property test for each of the following properties, each run with at least 100 generated cases: (a) the next destination differs from the one just reached and has a route from the current position; (b) closing a street and then opening it again gives a map equal to the original map. Properties (c) every step of the Replay_Script gives a valid map and (d) two Replay_Script runs give the same map belong to the out-of-scope Draw your own Section.
3. WHEN a property test runs alone, THE Landing_Page property test SHALL finish in under 1 second.
4. WHILE three test suites run at the same time, THE Landing_Page property test SHALL finish in under 1 second.
5. THE Landing_Page SHALL have browser checks that use a real mouse, real key presses and real touch input, covering: mouse drag, zoom (Ctrl+wheel, the Zoom_Buttons and the keys), the plain wheel that scrolls the page and does not zoom the map, at 375 px with real touch input one finger moving up or down over the Hero that scrolls the page and does not move the map, two fingers that move and zoom the map without scrolling the page, a one-finger tap on a place that sets the destination, click on a place, the Block the road button, the Play button while Reduced_Motion is on, each of the three buttons of the Hero, and the Opening_Frame after load and after a hidden tab is shown (Requirement 1.13).
6. WHEN the page is loaded while hidden and then shown, THE Landing_Page browser check SHALL find that the first frame is drawn within 1 second of the page becoming visible.
7. THE default test suite SHALL finish in under 60 seconds and SHALL NOT include the browser checks, which run as a separate command.
8. THE Landing_Page tests SHALL contain no skipped test, no raised time limit and no loosened threshold.
9. IF a check cannot be made to pass, THEN THE checkpoint report SHALL name the failing check and state in plain words that it fails.

### Requirement 19: Order of work, early look and reports

**User Story:** As the reviewer, I want stops at fixed points and a real look early, so that problems are found before the rest is built.

#### Acceptance Criteria

1. WHEN the Hero first draws in a real browser, THE work SHALL stop for an Early_Look at viewport widths of 1280 px and 375 px, and SHALL NOT start building any other Section until the reviewer has replied to the Early_Look.
2. WHEN the Hero and the Site_Build are both complete and the default test suite passes, THE work SHALL stop for a Checkpoint and a report, and SHALL NOT start the next Section until the reviewer has replied.
3. WHEN all in-scope Sections are done and the default test suite passes, or the budget of 120 credits counted from the start of the amended plan is used, THE work SHALL stop for a final short report listing the commits, the test results with run time, the real `git status` output and what is not verified, with the tree clean and every commit passing its tests.
4. THE report SHALL contain the real `git status` output, the commit list, the test results (passed, failed and skipped counts, and the run time in seconds), the measured speeds (route time and view frame time on the generated 5,000-road map, in milliseconds), the list of changes inside the kit, the applications and the maker, and a list of everything not done or not verified, each marked as "not done" or "not verified".
5. THE report SHALL name the one Section that would be cut first, with a reason of at most one sentence.
6. THE work SHALL put each logical change in its own commit on the branch `wip/build`, with code and its tests in the same commit, a subject of the form `Area: what changed` of at most 72 characters, a body wrapped at 72 characters that says why and how it was verified, and no attribution lines.
7. IF the budget runs short, THEN THE work SHALL reduce the Draw your own Section to a still of a small map with the button before it cuts any other Section, and THE report SHALL state that this reduction was made.
8. IF a check fails at the Early_Look or at a Checkpoint, THEN THE report SHALL state the failure in plain words, and THE work SHALL NOT weaken, skip or loosen any test or threshold to hide it.

## Owner decisions

Rule changes that the owner approved in the owner's own words. Each entry quotes the question and the reply exactly. Numbers only go up.

1. **Closed-street line in plain words (2026-12-04).** Drafted wording shown to the owner: "WHEN the street is closed, THE status line SHALL say in plain words which street is closed and that the route now goes round it", with the example "The street by Clock Hall is closed. The route now goes round it." in place of the Engine's notice line with the road id.
2. **A hint that the map can be clicked (2026-12-04).** Drafted wording shown to the owner: "THE Hero SHALL show, while no destination has been clicked, the hint 'Click a place on the map to send the vehicle there.'"
3. **A second line on map cards (2026-12-04).** Drafted wording shown to the owner: "Map cards may carry a second line, "Drive this map"".

The three were asked in one question, as three rows of one table. Asked "Approve all three rule changes above, then start the UI work on its own branch?", the owner said: "Approve all three".

**Honesty note on the criterion numbers.** The question named the rules "Landing page Req 5.5", "Landing page Req 3 (hints)" and "Landing page Req 6.9". Two of these numbers were wrong. The criteria actually changed are:

- Decision 1: criterion 6.5 (not 5.5), and the second sentence of criterion 12.2, which repeated the same rule about where the street-closed line comes from. Decision D3 in `design.md` is replaced for the closed line.
- Decision 2: a new criterion 3.19 in Requirement 3, beside the Wheel_Hint (3.15) and the Touch_Hint (3.18). No existing criterion was changed.
- Decision 3: a new criterion 8.11 (not 6.9; Requirement 6 is Block the road and has no criterion about cards). Criterion 8.9 ("a name, exactly one sentence") covers the two application cards and is not changed. No criterion covered the map cards before.

The owner saw the wording and the effect of each change, not these criterion numbers.

4. **One absolute link, to the repository (2026-12-04).** Asked "The landing page rule 16.2 says every link must be relative, which forbids the GitHub link in the footer (rule 11.2 already asks for 'exactly one link to the repository'). May the footer carry one absolute link to https://github.com/BilalWalker/cartomancer, as the only exception to the relative-links rule (Req 16.2)?", the owner said: "Yes, approve 16.2". Criterion 16.2 now names this one exception. Criteria 16.3 and 16.4 are not changed: the link is followed only when the visitor activates it, which is a navigation by the visitor, and the page itself still makes no request to another origin.
5. **Criterion 12.2 changed together with 6.5 (2026-12-04).** Asked "Rule 12.2 repeats the old closed-street rule ('the street-closed line SHALL come from City Run's viewNotice around the Engine's notice text'). The chat wants to change 12.2 together with 6.5, so the plain-words line you approved isn't contradicted. Approve changing 12.2 as part of the same decision?", the owner said: "Yes, amend 12.2 too". The second sentence of 12.2 was already changed in the commit that recorded decision 1, on the reading that decision 1 covered it; this reply confirms that reading. No further text changes.
6. **Criterion 8.11 for the map cards (2026-12-04).** Asked "No rule covers the landing page's 'Five maps, one engine' section at all. To record the approved 'Drive this map' line, the chat would add a new rule 8.11 for those five map cards and record the missing section rule as a named limit. Approve adding rule 8.11?", the owner said: "Yes, add 8.11". Criterion 8.11 and the named limit were already written in the commit that recorded decision 3; this reply confirms them. No further text changes.

Decisions 4 to 6 were asked in one question card with three questions, after the first three.

7. **Font files shipped in the repository (2026-12-04).** Asked "Landing rule 13.9 says system fonts only. Approve rewording it to: \"THE page SHALL load no font from another host. It MAY use font files shipped in the repository under an open licence (SIL OFL or similar), each named with its licence and source in THIRD_PARTY.md.\" — so the chosen fonts can be shipped in the repo?", the owner said: "Yes, approve 13.9". The option the owner chose read: "Fonts for the chosen direction get downloaded from their official source, stored in the repo, licence noted in THIRD_PARTY.md." Criterion 13.9 now has the approved wording, word for word. Criterion 16.4 is not changed: the page still makes no request to another origin and loads no web font from one; the font files are served by the origin that serves the page.

8. **A light Hero_Band: declined (2026-12-04).** Asked "Landing rule 13.6 says the band under the headline (over the live map at the top of the landing page) must be a dark gradient; the light look you picked makes it light. Approve rewording 13.6 (with 6.7 and the glossary line) so the band is a gradient in the page colour, with text contrast checked at 4.5:1 over both the lightest and darkest map colour?", the owner said: "No, keep band dark". The option the owner chose read: "Only that band under the headline stays dark; the rest of the landing page goes light." Criteria 13.6 and 6.7 and the glossary line of the Hero_Band are not changed.

Not a rule change, and recorded here because it decides what the fonts are for: the owner saw the first look of the redesign round (task 15.1) running and did not accept it, was shown three new directions as pictures, and chose the one named "Night dispatch" (the owner's reply: "Night dispatch"). Design decision D18 records that look. Later the same day the owner saw that look running, asked for its black background to go, was shown two replacements as pictures and chose the light one (the owner's reply: "A, light cool white"). Design decision D19 records it.

## Named limits

- **The "Five maps, one engine" Section has no requirement.** The page shows five map cards that open City Run on a chosen map. The Section was built outside this spec. Criterion 8.11 is the only rule about it. Its names, sentences, pictures and links are checked by `site/tests/shell.test.ts` and `site/tests/page-voice.test.ts` only.
- **The target of the repository link holds the name of its host.** Criteria 11.4 and 13.8 say the page names no commercial product, in link targets and in code too. The address of owner decision 4 holds such a name. The owner approved that exact address; the link text ("The Cartomancer repository") holds none. Nothing else on the page does.
- **The hint of criterion 3.19 says "Click" on a touch device too.** The approved wording has one sentence; a touch wording was not asked for.

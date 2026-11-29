# Requirements: <FILL IN: application name>

## Introduction

<FILL IN: two sentences on what the application is and who uses it.>

The application is built on the kit's engine and does not change the engine. If the application needs an engine feature that is missing, the kit user reports it to the kit maintainer and does not patch the engine inside the application.

## Glossary

- **Engine**: the kit's map engine; it finds routes and guidance and knows nothing about the application.
- **Map file**: the JSON file that holds one whole map.
- **Place**: a named point on the map, such as a shop or a room.
- **Route**: the chain of usable roads from the player to the destination.
- **Destination**: the place or point the player wants to reach.
- **Goal**: what the player has to do to finish, for example reach a place.
- **Timer**: the time the player has used or has left, counted from time values passed in.
- **Score**: the number the application gives for how well the goal was met.
- **Result**: the final outcome shown to the player when the goal ends.
- **Palette file**: the one file that holds the application's colours.
- <FILL IN: words that are specific to this application.>

## Requirements

### Requirement 1: Map

**User Story:** As <FILL IN: user>, I want <FILL IN: the map the application uses>, so that <FILL IN: reason>.

1. THE application SHALL load the map file `<FILL IN: path of the map file>` with `loadMap` and show the plain error message when the load fails.
2. THE map style SHALL live inside the map file. THE palette file SHALL feed a map builder, a script or function that writes the palette colours into the style of the map file; the application does not pass a style to the views at run time.
3. <FILL IN: places, categories and blocked areas the map must have.>

### Requirement 2: Player movement

**User Story:** As <FILL IN: user>, I want to move <FILL IN: how: keys, taps, drag>, so that <FILL IN: reason>.

1. WHEN the player moves, THE application SHALL call `feedPosition` with the new position and heading.
2. <FILL IN: speed, keys, touch controls, limits of movement.>

### Requirement 3: Destination choice

**User Story:** As <FILL IN: user>, I want to choose where to go, so that <FILL IN: reason>.

1. THE application SHALL set the destination with `setDestination` from <FILL IN: a search box, a click on the map, a mission list>.
2. WHEN there is no way to the destination, THE application SHALL tell the player in plain words.
3. <FILL IN: what happens on arrival.>

### Requirement 4: Guidance display

**User Story:** As <FILL IN: user>, I want to see the next step, so that <FILL IN: reason>.

1. THE application SHALL show the guidance from `getGuidance` or `getGuidanceSentence`: <FILL IN: where on the page and in which form.>
2. <FILL IN: how guidance is announced to a screen reader.>

### Requirement 5: Views

**User Story:** As <FILL IN: user>, I want to see the map, so that <FILL IN: reason>.

1. THE application SHALL show <FILL IN: minimap, full map, tilted view> on a canvas.
2. THE application SHALL work at 375 px width and with the keyboard (see Requirement 10).
3. THE application SHALL keep its colours in one palette file: <FILL IN: path of the palette file.>

### Requirement 6: Checks

**User Story:** As the author, I want automatic checks, so that the application keeps working.

1. THE application SHALL have tests that run with `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, and its own tests: <FILL IN: the application's test command.>
2. THE application SHALL NOT change any file under the kit's engine folder.
3. <FILL IN: browser checks, contrast or other checks the application needs.>

`<ENGINE_DIR>` is the path from the folder where you run the command to the kit's engine folder, for example kit/engine.

### Requirement 7: Goal and result

**User Story:** As <FILL IN: user>, I want a clear goal, a timer and a score, so that I know how I am doing and when I am done.

1. THE application SHALL state the goal to the player: <FILL IN: what the player must do.>
2. THE application SHALL show the timer: <FILL IN: counting up or down, and the limit if any.>
3. THE application SHALL compute the score from <FILL IN: time used, steps, or other values.>
4. WHEN the goal is met or the time is out, THE application SHALL show the result in plain words: <FILL IN: result texts and the score shown.>
5. THE application logic SHALL NOT read the system clock; time is passed in as a value by the one place that owns the frame loop.

### Requirement 8: Build and hosting

**User Story:** As the author, I want the application to be static files, so that any simple web host can serve it.

1. THE application SHALL build to static files only, with no server code and no account.
2. THE built files SHALL use relative paths, so the application works from any folder of a host.
3. WHEN the page has loaded, THE application SHALL make no network request; the map file and all pictures are part of the build.
4. <FILL IN: the build command and the folder it writes.>

### Requirement 9: Error handling

**User Story:** As <FILL IN: user>, I want to be told in plain words when something goes wrong, so that I know what to do next.

1. WHEN the map file cannot be loaded, THE application SHALL show the plain error message and SHALL NOT show a half-loaded map.
2. WHEN a view cannot be mounted, THE application SHALL show a plain message and keep the other views working.
3. WHEN there is no way to the destination, THE application SHALL say so and SHALL NOT draw a route.
4. <FILL IN: other failures specific to this application and the words shown.>

### Requirement 10: Small screen and keyboard use

**User Story:** As <FILL IN: user>, I want to use the application on a phone and with the keyboard only, so that it works for me wherever I am.

1. THE application SHALL work at 375 px width with no horizontal scrolling.
2. WHERE the input is touch, THE application SHALL give controls at least 44 px in size.
3. THE application SHALL offer every action with the keyboard, show a visible focus mark and keep a sensible tab order.
4. <FILL IN: the keys used and how they are explained to the player.>

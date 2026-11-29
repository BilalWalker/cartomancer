# Requirements: <FILL IN: application name>

## Introduction

<FILL IN: two sentences on what the application is and who uses it.>

The application is built on the kit's engine and does not change the engine. If the application needs an engine feature that is missing, the kit user reports it to the kit maintainer and does not patch the engine inside the application.

## Requirements

### Requirement 1: Map

**User Story:** As <FILL IN: user>, I want <FILL IN: the map the application uses>, so that <FILL IN: reason>.

1. THE application SHALL load the map file `<FILL IN: path of the map file>` with `loadMap` and show the plain error message when the load fails.
2. <FILL IN: places, categories and blocked areas the map must have.>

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
2. THE application SHALL work at 375 px width and with the keyboard.
3. THE application SHALL keep its colours in one palette file: <FILL IN: path of the palette file.>

### Requirement 6: Checks

**User Story:** As the author, I want automatic checks, so that the application keeps working.

1. THE application SHALL have tests that run with `npm --prefix engine run test` and `npm run test:kit`, and its own tests: <FILL IN: the application's test command.>
2. THE application SHALL NOT change any file under the kit's engine folder.
3. <FILL IN: browser checks, contrast or other checks the application needs.>

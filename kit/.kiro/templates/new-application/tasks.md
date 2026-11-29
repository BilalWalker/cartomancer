# Implementation Plan: <FILL IN: application name>

## Working rules

- Each task ends with its own commit that holds the code and its tests.
- Before each commit run `npm --prefix engine run test` and `npm run test:kit`, each as its own command.
- Do not change the engine. Report a missing engine feature to the kit maintainer.

## Tasks

- [ ] 1. Map
  - <FILL IN: make or write the map file and load it with `loadMap`.>
  - Run `npm --prefix engine run test` and `npm run test:kit`, then commit.

- [ ] 2. Player movement
  - <FILL IN: input handling and `feedPosition` each frame.>
  - Run `npm --prefix engine run test` and `npm run test:kit`, then commit.

- [ ] 3. Destination choice
  - <FILL IN: choosing a destination, `setDestination`, no-way message, arrival.>
  - Run `npm --prefix engine run test` and `npm run test:kit`, then commit.

- [ ] 4. Guidance display
  - <FILL IN: show `getGuidance` or `getGuidanceSentence`.>
  - Run `npm --prefix engine run test` and `npm run test:kit`, then commit.

- [ ] 5. Views
  - <FILL IN: mount the views and the palette file.>
  - Run `npm --prefix engine run test` and `npm run test:kit`, then commit.

- [ ] 6. Checks
  - <FILL IN: application tests, browser checks, keyboard, 375 px width.>
  - Run `npm --prefix engine run test` and `npm run test:kit`, then commit.

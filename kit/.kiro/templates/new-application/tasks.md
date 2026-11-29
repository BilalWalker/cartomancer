# Implementation Plan: <FILL IN: application name>

## Glossary

- **Engine**: the kit's map engine, used through its public API only.
- **Goal**: what the player has to do to finish.
- **Timer**: time used or left, computed from time values passed in.
- **Score**: the number computed from the goal and the timer.
- **Result**: the final outcome shown when the goal ends.
- **Sub-task**: a step inside a task; each task ends with one commit.
- <FILL IN: words that are specific to this application.>

## Working rules

- Each task ends with its own commit that holds the code and its tests.
- Before each commit run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, each as its own command.
- `<ENGINE_DIR>` is the path from the folder where you run the command to the kit's engine folder, for example kit/engine.
- Do not change the engine. Report a missing engine feature to the kit maintainer.
- Logic reads no system clock. Time is passed in.

## Tasks

- [ ] 1. Map
  - <FILL IN: make or write the map file and load it with `loadMap`.>
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 2. Player movement
  - <FILL IN: input handling and `feedPosition` each frame.>
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 3. Destination choice
  - 3.1 <FILL IN: choosing a destination, `setDestination`, no-way message, arrival.>
  - 3.2 Goal and result, goal: <FILL IN: represent the goal and check when it is met.>
  - 3.3 Goal and result, timer: <FILL IN: the timer, driven by time values passed in.>
  - 3.4 Goal and result, score and result: <FILL IN: the score formula and the result texts.>
  - 3.5 Time test: a test that reads every logic file and fails when one uses the system clock (time is passed in), plus tests that pass fixed time values.
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 4. Guidance display
  - <FILL IN: show `getGuidance` or `getGuidanceSentence`.>
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 5. Views
  - <FILL IN: mount the views and the palette file.>
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 6. Checks
  - <FILL IN: application tests, browser checks, keyboard, 375 px width.>
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

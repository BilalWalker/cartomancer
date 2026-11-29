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
  - The map style lives inside the map file; the palette file feeds a map builder that writes it there.
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 2. Player movement
  - <FILL IN: input handling and `feedPosition` each frame.>
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 3. Destination choice
  - 3.1 <FILL IN: choosing a destination, `setDestination`, no-way message, arrival.> Commit it with its tests.
  - 3.2 Goal and result, goal: <FILL IN: represent the goal and check when it is met.> Commit it with its tests.
  - 3.3 Goal and result, timer: <FILL IN: the timer, driven by time values passed in.> Commit it with its tests.
  - 3.4 Goal and result, score and result: <FILL IN: the score formula and the result texts.> Commit it with its tests.
  - 3.5 Time test: a test that reads every logic file and fails when one uses the system clock (time is passed in), plus tests that pass fixed time values. Commit it with its tests.
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 4. Guidance display
  - <FILL IN: show `getGuidance` or `getGuidanceSentence`.>
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 5. Views
  - 5.1 Views: <FILL IN: mount the views.> Add its tests, run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit this sub-task with its code and tests together.
  - 5.2 Palette: <FILL IN: the palette file and the map builder that writes it into the map style.> Add its tests, run both test commands, then commit.
  - 5.3 Error handling: <FILL IN: map load failure, view failure and no-way messages in plain words.> Add its tests, run both test commands, then commit.
  - 5.4 Small screen and keyboard use: <FILL IN: layout at 375 px, touch controls of 44 px or more, keyboard way for every action, focus mark.> Add its tests, run both test commands, then commit.
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

- [ ] 6. Checks
  - 6.1 Application tests: <FILL IN: unit and property tests not yet written.> Run both test commands, then commit.
  - 6.2 Build and hosting: <FILL IN: build to static files with relative paths, and a check that no network request is made after load.> Add its tests, run both test commands, then commit.
  - 6.3 Browser checks: <FILL IN: keyboard, 375 px width, contrast.> Add its tests, run both test commands, then commit.
  - 6.4 Hook check: save the map file in the editor and finish one spec task, then record for each kit hook whether it fired, the working folder and the output in a hook log; if a hook did not fire, run its command by hand and record that as manual. Add a test that the log has an entry for each hook, run both test commands, then commit.
  - Run `npm --prefix <ENGINE_DIR> run test` and `npm run test:kit`, then commit.

# Implementation Plan: Kit Kiro Folder

## Overview

Block C of `docs/brief.md`: the kit's own `.kiro` folder, a spec template, two hooks with their scripts and tests, and a README. Each task is small and ends with its own commit that holds the code and its tests. No engine source changes.

## Working rules for every task

- Spec documents (requirements, design, tasks) are committed as ONE commit before any task is executed (task 1).
- One task, one commit. Never push. Commit only on branch `wip/build`; never switch branches, never touch `main`, never use `git reset`.
- One command per tool call. No chains, no pipes, no multi-line scripts. Create and edit files with file tools.
- Before committing, run the checks named in the task, each as its own call. Stage by path, one call per path.
- Commit subject `Area: what changed`, at most 72 characters; body wrapped at 72 characters says why and how it was verified. No attribution lines.
- Task status files (`tasks.md` marks) are committed only at the checkpoint (task 8).
- No skipped tests, no raised time limits, no loosened thresholds. Name no existing game or product anywhere.
- Steering facts must match `kit/engine/docs` and `kit/engine/src`.

## Tasks

- [ ] 1. Commit the spec documents
  - Stage `.kiro/specs/kit-kiro-folder/.config.kiro`, `requirements.md`, `design.md` and `tasks.md` and commit them as one commit before any other task.
  - Commit subject: `Spec: add kit-kiro-folder requirements, design and tasks`
  - _Requirements: all_

- [ ] 2. Kit scripts folder and the Steering_Facts_Test logic
  - [ ] 2.1 Create `kit/package.json` with the script `test:kit` (`node --test scripts/`) and `kit/scripts/steering-facts.ts` with `inlineCodeTokens`, `checkSteering` and `readKnownFacts`.
  - [ ] 2.2 Create `kit/scripts/steering-facts.test.ts` with the broken-text cases (invented name, style key, path, missing key). The test of the real steering files is added in task 3.
  - Run `npm run test:kit` in `kit`.
  - Commit subject: `Kit: add steering facts check with broken-text tests`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 6.1_

- [ ] 3. Steering files
  - [ ] 3.1 Create `kit/.kiro/steering/map-file-format.md`, `engine-api.md` and `application-rules.md`, as in the design, with `inclusion: always`.
  - [ ] 3.2 Add to `steering-facts.test.ts` the test that the real steering files pass against the real engine, and that each required topic of Requirement 1 is present.
  - Run `npm run test:kit` in `kit`.
  - Commit subject: `Kit: add steering files for the engine and views`
  - _Requirements: 1.1 to 1.7, 2.1 to 2.4_

- [ ] 4. Spec template
  - Create the three skeletons in `kit/.kiro/templates/new-application/` and add the template test (files exist, six parts, `<FILL IN:`, engine-unchanged statement, tasks end with a commit).
  - Run `npm run test:kit` in `kit`.
  - Commit subject: `Kit: add spec template for a new map application`
  - _Requirements: 3.1 to 3.6_

- [ ] 5. Map file hook
  - Create `kit/scripts/hooks/lib.ts` (`mapPathFromInput`, `describeMapLoad`), `check-map.ts`, `kit/.kiro/hooks/check-map-file.json`, `lib.test.ts` (map parts), `check-map.test.ts` and the map-hook part of `hook-files.test.ts`.
  - Run `npm run test:kit` in `kit`.
  - Commit subject: `Kit: add hook that checks a map file on save`
  - _Requirements: 4.1 to 4.5, 6.1, 6.2, 6.4_

- [ ] 6. Task hook
  - Add `TestGroup` and `summariseRun` to `lib.ts`; create `after-task.ts`, `kit/.kiro/hooks/kit-tests-after-task.json`, the `after-task` tests and the task-hook part of `hook-files.test.ts`.
  - Run `npm run test:kit` in `kit`.
  - Commit subject: `Kit: add hook that runs the kit tests after a task`
  - _Requirements: 5.1 to 5.4, 6.1, 6.3, 6.4_

- [ ] 7. Kit README
  - Create `kit/README.md` and check every command and path in it by running the commands once (`npm run test:kit`; the demo build).
  - Commit subject: `Kit: add README with start steps and file locations`
  - _Requirements: 7.1 to 7.4_

- [ ] 8. Checkpoint
  - Run `npm run test` in `kit/engine`, `npm run test:kit` in `kit`, `npm run test:hooks` at the repository root; time each.
  - Mark tasks done in `tasks.md` and commit it as `Spec: mark kit-kiro-folder tasks done`.
  - Stop and report: real `git status`, the commit list, test results with time, and anything not done or not verified (the hooks are not run inside Kiro). Do not report credit figures.

## Notes

- Each parent task is one commit; sub-tasks of one parent go in that one commit.
- Waves hold one task each because every task is its own commit on the same branch and later tasks edit files earlier tasks created.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["4"] },
    { "id": 6, "tasks": ["5"] },
    { "id": 7, "tasks": ["6"] },
    { "id": 8, "tasks": ["7"] },
    { "id": 9, "tasks": ["8"] }
  ]
}
```

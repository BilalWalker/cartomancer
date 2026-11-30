# Kit hook log

Task 3.6 of the Room Finder spec. Date of the check: 2026-11-27. Two
hooks ship in `kit/.kiro/hooks/`. This log says what was observed,
nothing more.

Hooks active in this repository (`.kiro/hooks/` at the repository root,
the folder Kiro reads for this workspace): the root hooks only
(`git-guard`, `task-commit-hygiene`). Neither kit hook is in that folder.

The Kit_Hooks fire when `kit/` is the workspace folder. Room Finder was
built with the repository root as the workspace folder, so they do not
fire here and are run by hand, with the commands from the Hooks section
of `kit/README.md`.

## check-map-file

- Trigger and matcher: `PostFileSave`, `\.map\.json$`.
- Fired automatically: no. The map file `apps/room-finder/maps/clinic.map.json`
  was written by `npm run make-map` (task 3.4), not saved through an
  editor event in this task, and no hook output appeared in this task.
  The hook is not loaded for this workspace, so no firing was expected.
- Run by hand, from `kit/`, with the path file
  `{"file":"../apps/room-finder/maps/clinic.map.json"}` on stdin (the file
  was kept outside `kit/`, in `.work/`):

  ```
  cmd /c "npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts < ../.work/room-finder-hook-input.json"
  ```

  Output:

  ```
  Map file ../apps/room-finder/maps/clinic.map.json loads: 13 roads, 1 road left out because it crosses a blocked area.
  ```

  Exit code 0. The left-out road is the corridor crossed by the wall.
- Failures: none.

## kit-tests-after-task

- Trigger: `PostTaskExec`.
- Fired automatically: no. The kit hook is not loaded here. The only
  `PostTaskExec` hook of this workspace is `task-commit-hygiene`.
- Run by hand, from `kit/`:

  ```
  node scripts/hooks/after-task.ts
  ```

  Output:

  ```
  Kit tests passed: 2 checks ran (engine, kit).
  ```

  Exit code 0. It tests the kit, not Room Finder; Room Finder's own tests
  run with `npm test` in `apps/room-finder/`.
- Failures: none.

## Re-check at the checkpoint (task 8.3)

Date: 2026-11-27. Same situation as above: the root hooks are the ones
Kiro loads for this workspace, so neither kit hook fired, and both were
run by hand with the commands from the Hooks section of `kit/README.md`,
from `kit/`.

- `check-map-file`, by hand, with the path file
  `.work/room-finder-hook-input.json` on stdin:

  ```
  cmd /c "npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts < ../.work/room-finder-hook-input.json"
  ```

  Output: `Map file ../apps/room-finder/maps/clinic.map.json loads: 13 roads, 1 road left out because it crosses a blocked area.`
  Exit code 0.
- `kit-tests-after-task`, by hand:

  ```
  node scripts/hooks/after-task.ts
  ```

  Output: `Kit tests passed: 2 checks ran (engine, kit).` Exit code 0.
- Failures: none. The result equals the one of task 3.6.

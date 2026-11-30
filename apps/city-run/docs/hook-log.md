# Kit hook log

Task 6.1 of the City Run spec. Two hooks ship in `kit/.kiro/hooks/`. This
log says what was observed, nothing more.

Hooks active in this repository (`.kiro/hooks/` at the root, the folder
Kiro reads for this workspace): `git-guard` (PreToolUse, shell) and
`task-commit-hygiene` (PostTaskExec, runs `node scripts/hooks/after-task.ts`
from the repository root). Neither kit hook is in that folder.

## check-map-file

- Trigger and matcher: `PostFileSave`, `\.map\.json$`. Command:
  `npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts`.
  The saved file path arrives as JSON on stdin; the script takes the first
  string in it that ends in `.map.json`.
- Fired automatically: no hook output appeared. I saved
  `apps/city-run/maps/city.map.json` with the file-writing tool (same
  content, so the builder-output test stays green). The tool result held
  no hook output. The file is not listed in `.kiro/hooks/` of this
  workspace, so no firing was expected, and none was seen.
- Working folder: the hook is written for `kit/`. For this app the
  working folder would be `apps/city-run/`.
- Output (manual, run from `kit/` with stdin
  `{"file":"../apps/city-run/maps/city.map.json"}`):

  ```
  Map file ../apps/city-run/maps/city.map.json loads: 212 roads, 5 roads left out because they cross a blocked area.
  ```

  Exit code 0.
- Output (manual, same command run from `apps/city-run/`):
  `Error: Cannot find module '/@fs/D:/cartomancer/apps/city-run/scripts/hooks/check-map.ts'`,
  exit code 1. `apps/city-run/scripts/hooks/` does not exist, and
  `apps/city-run/engine` does not exist either (`--prefix engine` points
  there; npm ran the vite-node of the app's own `node_modules` instead).
- Failures: none from the kit folder. From `apps/city-run/` the command
  fails as above.
- Finding: the hook is not loaded for this app and its command only works
  from `kit/`. The map file itself passes the check (212 roads, 5 left out
  by the lake and ridge). Making it fire for this app would need a hook
  file in this workspace's `.kiro/hooks/` or a kit change; neither is part
  of this task.

## kit-tests-after-task

- Trigger: `PostTaskExec`. Command: `node scripts/hooks/after-task.ts`.
  It runs `npm --prefix engine run test` and `npm run test:kit` in `kit/`.
- Fired automatically: not observed. This workspace's own `PostTaskExec`
  hook is `task-commit-hygiene`, which runs the repository root script of
  the same file name. I saw no output from the kit hook, and no sign that
  it was loaded.
- Working folder: written for `kit/`.
- Output (manual, run from `kit/`):

  ```
  Kit tests passed: 2 checks ran (engine, kit).
  ```

  Exit code 0.
- Output (manual, run from `apps/city-run/`):
  `Error: Cannot find module 'D:\cartomancer\apps\city-run\scripts\hooks\after-task.ts'`,
  exit code 1.
- Failures: none from `kit/`. From `apps/city-run/` the script does not
  exist.
- Finding: the kit hook is not active here and cannot run from the app
  folder. From `kit/` it passes. It tests the kit, not the app, so the
  app's own tests are run by hand with `npm test`.

## Checkpoint re-check

The hook check of Task 6, done again at the checkpoint.

- Save of `apps/city-run/maps/city.map.json` through the file-edit tool
  (identical content, so `git status` shows the file unchanged and the
  builder-output test stays green): the tool result held no hook output.
  No hook ran on that save.
- Map check by hand, from `kit/`, with the path file
  `{"file":"../apps/city-run/maps/city.map.json"}` on stdin, using
  `cmd /c "npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts < input.json"`
  (the path file was kept outside `kit/`):

  ```
  Map file ../apps/city-run/maps/city.map.json loads: 212 roads, 5 roads left out because they cross a blocked area.
  ```

  Exit code 0.
- After-task script by hand, from `kit/`, with `node scripts/hooks/after-task.ts`:

  ```
  Kit tests passed: 2 checks ran (engine, kit).
  ```

  Exit code 0.
- Finding: the kit hooks fire when `kit/` is the workspace folder. This
  app was built with the repository root as the workspace folder, where
  only the root hooks (`git-guard`, `task-commit-hygiene`) fire, so
  neither kit hook ran during the build. Both pass when run by hand. The
  by-hand commands are in the Hooks section of `kit/README.md`.

# Hook log (manual)

This log covers the two hooks in `kit/.kiro/hooks/`. It does not claim that either hook fired during the work on the map maker, because a task cannot observe that honestly.

## Workspace folder

The kit hooks fire when `kit/` is the workspace folder. The workspace folder of this repository is the repository root, so the kit hooks do not fire here (`kit/README.md`, section "Hooks"). Both were therefore run by hand, as `kit/README.md` says, and are recorded as manual.

## check-map-file.json

- Hook definition: trigger `PostFileSave`, matcher `\.map\.json$`, command `npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts`.
- Fired: not observed. Did not fire by the workspace folder rule.
- Manual run, from `kit/`, on a map written by the maker's own `newDocument` and `documentToText` (a throwaway script, `.work/make-hook-map.ts`, and its output are not committed; 3 nodes, 2 roads, 1 place):

```
cmd /c "npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts < ..\.work\hook-input.json"
```

Output, exit code 0:

```
Map file ../.work/hook-map.map.json loads: 2 roads, no road left out.
```

## kit-tests-after-task.json

- Hook definition: trigger `PostTaskExec`, command `node scripts/hooks/after-task.ts`.
- Fired: not observed. Did not fire by the workspace folder rule.
- Manual run, from `kit/`:

```
node scripts/hooks/after-task.ts
```

Output, exit code 0:

```
Kit tests passed: 2 checks ran (engine, kit).
```

It tests the kit, not the map maker. The maker's own tests run with `npm test` in `kit/maker`.

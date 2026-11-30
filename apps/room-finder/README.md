# Room Finder

Room Finder is an indoor guide for one floor of an invented clinic. It is built on the Cartomancer kit. You pick where you are and which room you want. The page shows the route on the floor plan and lists the steps in words. It works with a keyboard and at 375 px width.

The page is static files. It needs no server code, no account and no network after load.

## Limits

- **One floor only.** The map is one floor of one invented building. There are no stairs or lifts.
- **No location.** A browser cannot locate a person indoors. The visitor says where they are: choose a room as the start, tap "move me here" on the plan, or move with the arrow keys. The page says this in its own text.

## Run, build and test

Run each command inside `apps/room-finder/`. Run `npm install` once first.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the Vite dev server. |
| `npm run build` | Writes static files to `dist/` with relative paths. The folder can be hosted anywhere. |
| `npm test` | Runs the default suite (Vitest and fast-check). |
| `npm run test:e2e` | Runs the Playwright checks in Chromium against the build, served by `vite preview` on port 4175. Run `npx playwright install chromium` once first. |
| `npm run typecheck` | Runs `tsc --noEmit`. |
| `npm run make-map` | Writes `maps/clinic.map.json` and `assets/clinic-floor-plan.svg` from the layout. |
| `npm run route-time` | Measures route time on the clinic map and writes JSON under `test-results/`. |

The browser checks also write frame time numbers under `test-results/`. No threshold is set on them.

## How the map was made

The map was not made in the maker. `scripts/make-map.ts` writes it from hand-written layout data in `src/map/clinic-layout.ts`. The floor plan picture is drawn from the same data by `scripts/draw-floor-plan.ts`. The corridors are traced over that picture. A test fails when either generated file differs from what the script would write.

Colours and line styles are in one file, `src/palette.ts`, so art can be swapped in later.

## Route link

A link that opens the same route on another device ends in a fragment with two place ids:

```
https://example.org/room-finder/#from=entrance&to=exam-7
```

`from` is the start room and `to` is the destination. Ids are URL-escaped. A fragment that is incomplete or names an unknown place shows a plain message and draws no route.

## Known open findings

These are from the early browser look (`docs/early-look.md`) and are not fixed.

- **F5:** labels of neighbouring rooms overlap in the top and bottom rows. At 375 px some labels are dropped. The fix is more space in the layout.
- **F6:** some rooms sit on the corridor line in the layout data. Fixing it moves rooms, picture and map together.
- **F9:** the start heading is fixed, so the first guidance line can say "Turn left" while the arrow points along a straight corridor.
- **The test probe has no camera.** The kit's full map handle has no camera getter, so the probe does not report one. The touch check works out the tap point by itself.

## Logs and screenshots

All are in `docs/`:

- `kit-defects.md`: kit defects found (none so far) and the decision.
- `hook-log.md`: results of the kit hook checks.
- `engine-support.md`: which engine features were confirmed, and how.
- `early-look.md`: the early browser look, with its findings.
- `early-look/`: the screenshots for that look.

# Map Maker

A browser page for drawing a map file for the kit's engine. You draw roads,
name places, mark blocked areas and add block props, see the result at once
in a flat and a tilted view, and save the map file. Everything runs in the
page: no server, no account, no map data from outside.

The page is built from `.kiro/specs/map-maker/`.

## Commands

Run these in this folder.

- `npm run dev` starts the page.
- `npm run build` builds static files into `dist/`.
- `npm test` runs the default suite.
- `npm run test:timing` runs the timing harness: the slow property tests, three suites at once.
- `npm run test:e2e` runs the browser checks (Playwright, Chromium).
- `npm run measure` prints speed measurements on a map of 5,000 roads.
- `npm run typecheck` checks the types.

## What is built

- **New map:** a dialog that starts an empty map.
- **Roads with junctions:** click to add points, Enter finishes, Escape cancels. Ends snap to nearby points and roads, and roads that cross are joined at the crossing.
- **Select, move and delete** for points, roads, places, blocked areas and props, with undo and redo.
- **Places:** a name and a category, placed on the map.
- **Blocked areas:** polygons with a kind. A road that crosses one is drawn red and is left out of routes.
- **Block props:** raised blocks with a height, shown in the tilted view.
- **Try it:** the map in a flat and a tilted view, side by side on wide screens. Choose a start and a destination to see the route.
- **Autosave and start over:** the work is kept in the browser between visits. Start over clears it.
- **Help:** `?` or the Help button opens a panel with the keys and the limits.
- **Small-screen mode:** below the editing width the page shows a plain note, the Draw view and Try it as two tabs, the check list, and Save and Open.
- **Check panel:** places that cannot be reached, roads through blocked areas and loose ends, in plain words, with a mark on the canvas.
- **Save and open** a map file.
- **Test probe:** `window.__mapMaker`, there only when the page opens with `?test`.

The building tool and the background picture are built elsewhere, not in
this folder.

## Limits

The maker does not do these things.

- It does not edit the colours and line styles of `style`. An imported `style` is kept as it is, and a new map has the empty style.
- It does not create picture props (`picture:` and `upload:`). Such props in an opened file are kept as they are.
- It does not place a background picture anywhere but the top left corner, because the format has no position field.
- It does not store picture bytes in the map file.
- It does not draw curved roads, because the format holds straight roads only.
- It has no select-many, no copy and paste, no group rotation, and keeps no undo history between visits.
- It does not let you walk or drive in Try it. You choose the start and the destination, and a new start shows how the route changes.
- It does not keep fields that the format does not list.
- It does not offer a link that carries the map in the address.
- It does not check whether a blocked area crosses itself.

## The shipped maps

Both maps of the applications open in the maker with Open (the Open
button, then choose the file):

- `apps/city-run/maps/city.map.json`
- `apps/room-finder/maps/clinic.map.json`

## Logs and screenshots

All are in `docs/`:

- `docs/kit-support.md`: what the maker relies on from the kit and how each point was checked.
- `docs/early-look.md` and `docs/early-look/`: the first look in a real browser, with screenshots and raw numbers.
- `docs/stage-notes.md`: findings of the Try it browser checks.
- `docs/hook-log.md`: the check of the kit's hooks.
- `docs/speed.md`: measured speeds on 5,000 roads.
- `docs/template-notes.md` and `docs/kit-defects.md`: notes on the kit's template and defects.

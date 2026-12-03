# Map Maker

A browser page for drawing a map file for the kit's engine. You draw roads,
name places, mark blocked areas, lay ground shapes and put down buildings,
see the result at once in a flat and a tilted view, and save the map file.
Everything runs in the page: no server, no account, no map data from
outside.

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

- **A dark editor layout:** the tools in a rail on the left, the map as a sheet in the middle, and the panels (Try it, Details, Check, Building designer) docked on the right from 1100 px width on. Each panel folds by its header.
- **New map:** a dialog that starts an empty map.
- **Roads with junctions:** click to add points; Enter, a double click or a click on the last point finishes, Escape cancels. Ends snap to nearby points and roads, and Join crossings joins roads that cross.
- **Curved roads:** with "Curved road" on, the road runs smoothly through the clicked points. It is saved as short straight pieces, because the format holds straight roads.
- **Streets:** a street takes a name, a speed (slow, plain, main, highway), a centre line in a colour, and a height as a bridge that passes over the roads it crosses.
- **Select, move and delete** for points, roads, places, blocked areas, ground shapes and props, with undo and redo.
- **Places:** a name, a category and an icon, placed on the map.
- **Blocked areas:** polygons with a kind. A road that crosses one is drawn red and is left out of routes.
- **Ground shapes:** grass, park lawn, wood, sand, water, paving and rock, drawn under everything else. They block nothing. A shape can carry what lies on it when it is moved.
- **Blocks and landmarks:** the Block tool drops one raised block, or a ready-made landmark (a stadium, a park with a pond, a car park, a container yard, a tower on a square) made of ground shapes and blocks.
- **Fill streets with buildings:** buildings on the free lots along the streets, in five styles (plain, centre, town, suburb, village), on the whole map or inside a selected ground shape. Remove filled buildings takes them away again.
- **Building tool (G):** puts down one building, turned to the nearest road: one in the style of the Buildings list, one of seven ready-made designs (cube, cuboid, house, terrace, tower with a spire, stepped skyscraper, tower on a podium), or one of your own.
- **Picture tool (I):** choose a picture (a floor plan, a sketch, a screenshot) to trace over. It lies under the map from the top left corner, fitted to the work area at half strength; set its width on the map and its strength, or remove it. The map file keeps its name, scale and strength; a map opened later asks for the picture again.
- **Building designer:** shape a building from a base, tiers that step in, and a flat, pitched or spire roof, with roof and wall colours. A 3D preview turns left and right. Save to My buildings keeps the design in the browser.
- **Try it:** the map in a flat and a tilted view, with the look of the example maps when tilted. Choose a start and a destination to see the route. Where the graphics card can be used the raised buildings, also the shaped ones, are drawn with WebGL; elsewhere they are drawn in 2D, a shaped building as its base block.
- **Autosave and start over:** the work is kept in the browser between visits. Start over clears it.
- **Help:** `?` or the Help button opens a panel with the keys and the limits.
- **Small-screen mode:** below the editing width the page shows a plain note, the Draw view and Try it as two tabs, the check list, and Save and Open.
- **Check panel:** places that cannot be reached, roads through blocked areas and loose ends, in plain words, with a mark on the canvas.
- **Save and open** a map file, and Copy snippet for the lines that load it.
- **Test probe:** `window.__mapMaker`, there only when the page opens with `?test`.

## Limits

The maker does not do these things.

- It does not edit the colours and line styles of `style`. An imported `style` is kept as it is, and a new map has the empty style.
- It does not create picture props (`picture:` and `upload:`). Such props in an opened file are kept as they are.
- It does not place a background picture anywhere but the top left corner, because the format has no position field.
- It does not store picture bytes in the map file.
- It does not keep a chosen picture between visits: the picture stays in the open page only.
- It does not save a curve as a curve: the format holds straight roads only, so a curved road is saved as short straight pieces.
- It has no select-many, no copy and paste, no group rotation, and keeps no undo history between visits.
- It does not let you walk or drive in Try it. You choose the start and the destination, and a new start shows how the route changes.
- It does not keep fields that the format does not list.
- It does not offer a link that carries the map in the address.
- It does not check whether a blocked area crosses itself.
- It does not open a map with an item more than 100000 units from the top left corner, or a file larger than 20 MB. It says so and keeps the map on the page.
- It does not take a block wider, deeper or higher than 100000 units, or turned by more than 360 degrees either way. A typed value beyond that is refused, a file with such a size is not opened, and a turn beyond a full circle in a file is read as the same turn within one circle.
- It does not take a picture width on the map below 0.1 or above 100000.
- It is not quick on a very large map. A map of more than 50000 points, roads, places, blocks and corners opens with a note that the maker will be slow with it.
- It does not keep a map between visits when the browser has no room for it. It then says that the map is too large to keep and that you should save a file.
- It does not use non-Latin letters in a picture's name: the name kept in the map file has only the letters A to Z, digits, dots, dashes and underscores of the file name.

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

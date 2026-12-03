# Cartomancer kit

A map engine for the browser. Give it a map file and it finds routes, follows a moving player, finds a new route when the player leaves the old one, and gives guidance as data and as plain words. It also draws three views on a canvas: a minimap that turns with the player, a full map with pan, zoom and click to set a destination, and a tilted view where buildings are raised blocks. Where the graphics card can be used the raised blocks can be drawn with WebGL, for maps with thousands of buildings; elsewhere the same view draws them in 2D. Generators make whole districts of streets and the buildings along them from a few numbers.

Everything is static files. The kit needs no server, no account, no AI model at run time and no real-world map data. The engine has no runtime dependency, and its logic runs in Node, so it is tested without a browser.

This folder holds the engine, a demo page and the map maker (`maker/`). The two example applications are in the apps folder at the repository root.

## Install

Run once in each folder you use (Node 22.6 or newer):

```
npm install
```

The folders are `engine/`, `demo/` and `maker/`.

## Run the tests

In `engine/`, the engine tests:

```
npm test
```

In the kit folder itself, the tests of the hook scripts, the steering files, the spec template and this README:

```
npm run test:kit
```

## Start the demo

In `demo/`:

```
npm run dev
```

Vite prints the address to open. Click a place to get a route, leave the route and a new one is found.

## Where things are

- Steering files for an agent: `.kiro/steering/` (`map-file-format.md`, `engine-api.md`, `application-rules.md`). They are always included.
- Spec template for a new application: `.kiro/templates/new-application/`.
- Hooks: `.kiro/hooks/`. One checks a `*.map.json` file when it is saved, the other runs the kit's tests after a spec task. Both run the scripts in `scripts/hooks/`.
- Documentation of the engine: `engine/docs/api.md`, `engine/docs/map-file-format.md`, `engine/docs/views-api.md` and `engine/docs/generate-api.md` (the generators).

The task hook runs its scripts directly with Node, which needs Node 22.6 or newer.

## Hooks

The kit has two hooks: `check-map-file` (runs when a `*.map.json` file is saved) and `kit-tests-after-task` (runs the kit's tests after a spec task).

They fire when the kit folder is the workspace folder, that is, when you open the kit folder itself in Kiro as the workspace root. They live in `.kiro/hooks` of the kit and use paths relative to the kit folder.

When the workspace folder is another folder, for example the repository root that holds the City Run application, Kiro loads the hooks of that folder's own `.kiro/hooks`. The kit hooks do not fire there. You can still run both by hand. From any other folder, first go to the kit folder (`cd kit`), or give `--prefix kit` to npm, or set the working directory (`cwd`) to the kit folder.

### Check a map file by hand

The script reads the file path as JSON on stdin. Make a file `input.json` that holds the path, relative to the kit folder. For the map of City Run:

```
{"file":"../apps/city-run/maps/city.map.json"}
```

Then run, in the kit folder, on Windows:

```
cmd /c "npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts < input.json"
```

In a Unix shell:

```
npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts < input.json
```

For the City Run map it prints `Map file ../apps/city-run/maps/city.map.json loads: 848 roads, 19 roads left out because they cross a blocked area.` and exits with 0. A file that does not fit the format gives a message that names the problem and exit code 1.

### Run the kit's tests by hand

In the kit folder:

```
node scripts/hooks/after-task.ts
```

It runs the engine tests and `npm run test:kit`, and prints `Kit tests passed: 2 checks ran (engine, kit).` when both pass. It tests the kit, not the application. Run an application's own tests in that application's folder, for example `npm test` in the City Run folder.

## Start a new application from the template

1. Copy the folder `.kiro/templates/new-application/` to `.kiro/specs/<your-application>/`.
2. Open the three files `requirements.md`, `design.md` and `tasks.md` and replace every `<FILL IN: ...>` with your own text.
3. Work through `tasks.md` in Kiro, one task at a time. Each task ends with a commit and a run of the kit's tests.

An application does not change the engine. If it needs something the engine lacks, report it to the kit maintainer.

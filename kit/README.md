# Cartomancer kit

A map engine for the browser. Give it a map file and it finds routes, follows a moving player, finds a new route when the player leaves the old one, and gives guidance as data and as plain words. It also draws three views on a canvas: a minimap that turns with the player, a full map with pan, zoom and click to set a destination, and a tilted view where buildings are raised blocks.

Everything is static files. The kit needs no server, no account, no AI model at run time and no real-world map data. The engine has no runtime dependency, and its logic runs in Node, so it is tested without a browser.

This folder holds the engine and a demo page. A map maker and example applications are not part of the kit yet.

## Install

Run once in each of the two folders (Node 22.6 or newer):

```
npm install
```

The folders are `engine/` and `demo/`.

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
- Documentation of the engine: `engine/docs/api.md`, `engine/docs/map-file-format.md` and `engine/docs/views-api.md`.

The task hook runs its scripts directly with Node, which needs Node 22.6 or newer.

## Start a new application from the template

1. Copy the folder `.kiro/templates/new-application/` to `.kiro/specs/<your-application>/`.
2. Open the three files `requirements.md`, `design.md` and `tasks.md` and replace every `<FILL IN: ...>` with your own text.
3. Work through `tasks.md` in Kiro, one task at a time. Each task ends with a commit and a run of the kit's tests.

An application does not change the engine. If it needs something the engine lacks, report it to the kit maintainer.

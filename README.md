# Cartomancer

A starter kit for maps with navigation in the browser. You get a map engine, a map maker, and two finished applications built on them: a driving game and an indoor room finder.

Everything is static files. No server, no account, no real-world map data, no AI model at run time, and no runtime dependency.

## What is in the box

| Folder | What it is |
| --- | --- |
| `kit/engine/` | The engine. Loads a map file, finds the quickest way (roads may have a speed, turns may cost), follows a moving player, reroutes, gives guidance as data and as plain words, and draws three views on a canvas: a minimap, a full map and a tilted view with buildings lit by the sun, pitched roofs, raised bridges and flyovers, and street names written along the streets. The full map glides after a drag and eases its zoom. Where the graphics card can be used the raised buildings are drawn with WebGL, with shaped towers, standing trees and hills; elsewhere the same views draw in 2D. Generators make whole districts of streets, and a building on every lot, from a few numbers. |
| `kit/maker/` | The map maker. Draw roads (straight or curved), places, blocked areas, ground shapes, blocks and ready-made landmarks; fill streets with buildings in five styles; put down single buildings, ready-made or shaped in the building designer with its 3D preview; give a street a name, a speed, a centre line or a bridge height; trace over a picture you choose; try the map with a route; save a map file. |
| `kit/demo/` | The smallest page that uses the engine. |
| `apps/city-run/` | City Run: a driving game on five maps (an island town, a harbour city with a coast highway, a valley with villages, twin shores with a long bridge and an interchange where one highway passes over another, and Kingsmere, a dense city of more than 5,700 buildings made of grid quarters and a round district). The map opens tilted or from straight above, where the shadows of the buildings tell their heights. |
| `apps/room-finder/` | Room Finder: a guide through a clinic floor plan, with step-by-step directions. |
| `site/` | The landing page, and the build that puts the page and the three tools into one folder. |
| `.kiro/` | Specs, steering files and hooks used to build the project. `kit/.kiro/` holds the steering files, hooks and spec template for building a new application on the kit. |

The two applications share the engine and nothing else. The engine knows nothing about cars, missions or rooms.

## Start in five minutes

You need Node 22.6 or newer.

Run an application:

```
cd apps/city-run
npm install
npm run dev
```

Vite prints the address to open. The same three lines work in `apps/room-finder`, `kit/maker`, `kit/demo` and `site`.

Use the engine in your own page:

```ts
import { Engine } from "./kit/engine/src/index.js";

const engine = new Engine();
const loaded = engine.loadMap(mapText); // the text of a *.map.json file
if ("errors" in loaded) throw new Error(loaded.errors[0].message);

engine.feedPosition({ x: 40, y: 60, headingDegrees: 0 }, performance.now());
engine.setDestination({ placeId: "bank" });
console.log(engine.getGuidanceSentence()); // "Turn right in 92"
```

Make your own map: start the maker (`cd kit/maker`, `npm install`, `npm run dev`), draw, press "Save map file", and load that file with `engine.loadMap`.

## Build your own application on the kit

1. Copy `kit/` into your project (or open it as a workspace).
2. Draw a map in the maker and save it as `yourapp.map.json`.
3. Start from the spec template in `kit/.kiro/templates/new-application/`. The steering files in `kit/.kiro/steering/` tell an agent the map file format, the engine API and the rules for applications.
4. Read `kit/engine/docs/api.md` (engine), `views-api.md` (the three views), `map-file-format.md` (the file) and `generate-api.md` (curved roads and street-front buildings from code).

`apps/city-run` and `apps/room-finder` are two worked examples of exactly these steps.

## Tests

Each folder has its own tests. In a folder, after `npm install`:

```
npm test            # unit and property tests
npm run test:e2e    # browser checks (needs `npx playwright install chromium` once)
```

| Folder | Unit and property tests | Browser checks |
| --- | --- | --- |
| `kit` | 72 (`npm run test:kit`: hooks, steering, template and readme of the kit) | none |
| `kit/engine` | 1666 | none (the engine runs in Node) |
| `kit/maker` | 763 | 52 |
| `kit/demo` | 96 | `npm run gate` and `npm run bench` (frame time checks, not counted here) |
| `apps/city-run` | 638 | 30 |
| `apps/room-finder` | 421 | 68 |
| `site` | 276 | 51 |

Two property tests of the engine are known to fail now and then (about one run in six, and one in 25): `full-map-tilted-properties` Property 12 and `input-drag-from` Property 25. Both ask that the ground under the pointer stays under it while the pan limit, which keeps part of the map in view, moves the camera. They are left as they are until that is decided.

## Build the whole site

From the repository root:

```
npm run build:site
```

This writes `dist-site/`: the landing page at the root and the tools under `city-run/`, `room-finder/` and `maker/`. All paths are relative, so the folder works at any address, also under a sub-path. Put the folder on any static host.

## The map file

One JSON file holds a map: nodes, roads, places, blocked areas, props (buildings and blocks), optional ground shapes and a style. `kit/engine/docs/map-file-format.md` lists every field. Beyond the basics a node may stand above the ground (`elevation`, for bridges), a road may have a `name`, a `speed` and a `centerLine`, a place an `icon`, and a building its own colours and a `shape` (tiers and a flat, pitched or spire roof). A file that does not fit the format is refused with a plain message that names the problem; a map is never half loaded.

## Licence

MIT, see `LICENSE`. The tools used for building and testing are listed in `THIRD_PARTY.md`. All maps, layouts and drawings are original; no real-world map data is used.

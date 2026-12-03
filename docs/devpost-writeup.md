# Cartomancer: write-up for the Kiroween entry (draft)

Category: Skeleton Crew.

Things marked [fill in] are for the team to complete before sending.

- Repository: https://github.com/BilalWalker/cartomancer
- Live page: [fill in]
- Video: [fill in]

## What it is

Cartomancer is a skeleton for anything that needs a map you can find your way on, in the browser. It has three parts:

- An engine. It loads a map file, finds a route, follows a moving player, finds a new route when the player leaves the old one, and says what to do next, as data and as a plain sentence. It draws three views on a canvas: a minimap that turns with the player, a full map with pan, zoom and click to choose where to go, and a tilted view where buildings stand up.
- A map maker. You draw roads, places, blocked areas, ground and buildings, shape buildings of your own in a designer with a 3D preview, try a route on what you drew, and save one JSON file.
- A folder for an agent: steering files that teach the map file format, the engine's API and the rules for applications, hooks that check a map file when it is saved, and a spec template for a new application.

Everything is static files. There is no server, no account, no real-world map data and no runtime dependency.

## Two applications from one skeleton

The category asks for two distinct applications from one foundation. Ours are deliberately far apart:

- City Run (`apps/city-run`) is a driving game. You drive a car through a town; the game gives you places to reach, shows the way, and finds a new way when you turn off it or when a road is closed. It has five maps: an island town, a harbour city with a highway and a marina, a river valley with villages, hills and woods, two shores joined by a long raised bridge, with an interchange where one highway passes over the other, and Kingsmere, a dense city of more than 5,700 buildings whose streets and lots come from the kit's generators (grid quarters at different angles, a round district of rings and spokes, every block cut into lots). On a machine with a graphics card the buildings are drawn with WebGL and everything else stays on the 2D canvas; without one the same views draw in 2D. The map can be seen tilted or from straight above, where the shadows of the buildings tell their heights. Every street has a name, and a route takes the highway when that is quicker.
- Room Finder (`apps/room-finder`) is an indoor guide. You pick where you are and which room you want in a clinic, and it draws the way on the floor plan and lists the steps in metres. It works with a keyboard alone, at phone width, and meets WCAG AA contrast.

They share the engine and nothing else. The engine has no word for car, mission, hospital or room; a test scans its sources for those words. What one application needed and the engine lacked went into the engine for both.

## How we used Kiro

### Specs

The project was built spec first. `.kiro/specs/` holds eight specs, each with requirements, a design and a task list: `engine-core`, `map-views`, `kit-kiro-folder`, `city-run`, `room-finder`, `city-buildings`, `map-maker`, `landing-page`.

The requirements are written as numbered acceptance rules, and the designs turn them into numbered correctness properties ("a drag keeps the grabbed ground point under the pointer", "no route is better than a wrong route"). Kiro then wrote each property as a property test with generated inputs, next to the code. That is why the engine alone has more than 1600 tests (most of them from the specs, the rest added with the later work), and why a change in one corner that breaks a promise somewhere else shows up at once. For a map engine this mattered more than anything else: most of its faults are corner cases of geometry that nobody thinks of by hand.

Compared with plain chat, the spec gave us three things: the order of work (engine before views before applications), a place where a decision is written down once, and task lists small enough that each task ended in a commit that built and passed.

### Steering

`.kiro/steering/project-rules.md` is always included. It holds the rules that must survive every session: the stack, "never weaken a test to make it pass", "no silent wrong output", "the engine knows nothing about cars or rooms", and "everything is original, name no existing game or product". `commit-rules.md` holds how commits are cut and worded.

The kit has its own steering in `kit/.kiro/steering/` (`map-file-format.md`, `engine-api.md`, `application-rules.md`). These are part of the product: a person who copies the kit and opens it in Kiro gets an agent that already knows the file format and the API. Both applications were built from the kit's own spec template, with those files as their only knowledge of the engine. That was our test that the skeleton really carries a second application.

### Hooks

- `git-guard` runs before every shell command and blocks git commands that break the commit rules (push, `add -A`, `commit -a`, amend, rebase, reset, clean), with the reason given back to the agent.
- `task-hygiene` runs after each spec task and checks the last ten commits (subject form and length, a body, no attribution lines) and that nothing from `node_modules/` or `dist/` is committed or staged.
- In the kit: `check-map-file` runs the engine's loader on a `*.map.json` file when it is saved and prints the engine's own plain message when the file is wrong; `kit-tests-after-task` runs the kit's tests after a spec task.

The hooks are small Node scripts in `scripts/hooks/` and `kit/scripts/hooks/` with their own tests, so they can also be run by hand.

### Vibe coding

Free conversation was used for looking at a running page and saying what is wrong with it: the hero of the landing page opening too far out, the wheel zooming the map so the page could not be scrolled, room names drawn twice. Those turned into small fix rounds with a credit limit and a commit limit stated up front.

### What was built with Kiro and what was not

We want to be exact about this.

Built with Kiro, from the specs above: the engine core and its three views, the kit's `.kiro` folder, City Run with its first town, Room Finder, the raised buildings of the tilted view, the map maker up to its first complete version (roads, places, blocked areas, blocks, Try it, problems list, autosave, help), and the hero of the landing page with its build.

Then the Kiro credits of the team were used up. The work after that point was done outside Kiro, by hand with another coding assistant, on top of Kiro's code and inside the same rules and tests: the four newer City Run maps and the plan system that builds them, the generators for districts and lots, the drawing of buildings, trees and hills with WebGL, shaped buildings, the view from straight above, ground shapes, raised roads and bridges, place icons and road centre lines in the engine, the orbit camera, the speed work on the tilted view, street names, walls lit by the sun and pitched roofs, flyovers, road speeds and a cost for turns in the route finder, the glide and eased zoom of the full map, the later tools of the maker (curved roads, filling streets with buildings, ground shapes, landmarks, block colours, bridges, street names and speeds, the Building tool and the building designer, the dark editor layout), and the lower parts of the landing page. The commit history shows which is which by date.

[fill in: the team's own words on what worked best with Kiro and what they would do differently]

## What we learned

- A property with generated inputs finds what a hand-written example does not. Two of the engine's properties still fail about one run in six and one in 25: they ask that the ground under the pointer stays under it, and the pan limit that keeps the map in view breaks that for a pointer far off the map. We left both tests as they are and wrote the conflict down in the README instead of hiding it.
- "The engine knows nothing about the applications" is easy to say and only holds when a test enforces it.
- A skeleton is proved by its second application, not by its first.

## How to try it

Open the live page, or clone the repository and run `npm install` and `npm run dev` in `apps/city-run`, `apps/room-finder` or `kit/maker`. The README has the five-minute path for building your own application on the kit.

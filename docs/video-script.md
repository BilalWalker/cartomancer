# Video script (draft, about three minutes)

One take per scene. Record the browser at 1280 by 720. Say the lines in your own words; the times are a guide. Keep the whole video under three minutes.

## 1. What it is (0:00 to 0:20)

Screen: the landing page. The car drives through the tilted town.

Say: "This is Cartomancer. It is a skeleton for anything that needs a map you can find your way on, in the browser: an engine, a map maker, and a folder that teaches Kiro how to build on them. No server, no map data from the real world, no dependency."

## 2. First application: City Run (0:20 to 1:15)

Screen: press "Play". Drive a few seconds. Turn off the shown way on purpose.

Say: "City Run is a driving game built on the kit. The engine finds the way, follows the car, and when I leave the way it finds a new one."

Screen: open the map, choose "Twin Shores" in the Area list, turn and tilt the camera over the long bridge.

Say: "Five maps, all made for this project. Every street has a name. Roads can rise, so bridges are real bridges, and here one highway passes over another."

Screen: choose "Kingsmere" in the Area list. Drive a few seconds. Open the map, press "From above", then "Show whole city".

Say: "This one is not drawn street by street. A few numbers for each district, and the kit's generators lay out the grids, the round district and every lot: five and a half thousand buildings. The buildings are drawn on the graphics card, the rest on a plain canvas."

## 3. Second application: Room Finder (1:15 to 1:40)

Screen: open Room Finder. Choose a start and a room. Show the steps list. Narrow the window to phone width.

Say: "Room Finder is the opposite kind of thing: an indoor guide for a clinic. Same engine, nothing else shared. The engine has no word for car or room, and a test checks that."

## 4. The map maker (1:40 to 2:15)

Screen: open the maker. Draw one curved road and one straight road that cross. Press "Fill streets with buildings". Choose "Landmark: park with a pond" in the Block tool and drop it. Press "Tilted" in Try it and click a destination.

Say: "The maker draws the map file the engine reads. Curved roads, buildings along the streets, ground, landmarks, street names. Try it routes on what I just drew. Save gives one JSON file."

## 5. How Kiro built it (2:15 to 2:50)

Screen: the repository in the editor. Open `.kiro/specs/engine-core/requirements.md`, then `design.md` at the correctness properties, then one property test.

Say: "We built it spec first. Requirements became numbered properties, and Kiro wrote each property as a test with generated inputs. The engine alone has more than fifteen hundred tests."

Screen: `kit/.kiro/steering/` and `kit/.kiro/templates/new-application/`.

Say: "The kit carries its own steering files, hooks and a spec template. Both applications were built from that template, with those files as their only knowledge of the engine. That is how we know the skeleton holds a second application."

## 6. Close (2:50 to 3:00)

Screen: the landing page again, the three buttons.

Say: "Cartomancer. Copy the kit, draw a map, build the third application."

## Before recording

- Use the built site (`npm run build:site`, then serve `dist-site/`), not the dev servers, so the pages load as visitors get them.
- Close other tabs; the frame time is best with nothing else running.
- Do not show any other product, game or map service on screen, also not in browser tabs or bookmarks.

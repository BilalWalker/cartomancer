# Speed on a map of 5,000 roads

Task 10.7, Requirement 22.7. These numbers are reported, not judged: there is no
limit and no test fails on them.

## The map

`generateDocument(5000, 1)` in `src/model/generate.ts`: a grid of streets with a
small seeded wobble on each corner. 5,000 roads, 2,551 nodes, 20 places, no blocked
areas, no props. The map file text is 797 KiB. Every road joins neighbouring
corners, so nothing crosses without a node, and the Check finds no problem.

## Machine

12th Gen Intel(R) Core(TM) i9-12950HX, 24 threads, 32 GiB, Windows 10.0.22631,
Node v24.18.0. Browser: Chromium of Playwright, headless, window 1280 by 800.

## Model and file (`npm run measure`, Node, 7 runs after one warm-up)

| Work | Median | Min | Max |
| --- | --- | --- | --- |
| `runCheck` (writes the text, loads it in a new Engine, routes between places, scans for crossings) | 766.3 ms | 744.3 ms | 818.7 ms |
| `documentToText` | 3.3 ms | 3.0 ms | 3.8 ms |
| `textToDocument` | 22.4 ms | 22.0 ms | 28.6 ms |

The Check is the slow part. It tests every pair of roads for a crossing, so its
time grows with the square of the road count. It runs after 250 ms of quiet
(the Debouncer) and not on each frame, but on this map it blocks the page for
about three quarters of a second each time it runs.

## Frame time in the browser (`e2e/frame-time.spec.ts`)

About two seconds of `requestAnimationFrame` deltas while one wheel event per
frame zooms the view in for eight frames and out for eight frames. The Try it
view has a route between two places. Two runs (the file alone, then the whole
e2e suite):

| View | Frames | Median | p95 | Max |
| --- | --- | --- | --- | --- |
| Editor | 22 / 22 | 100.0 / 100.0 ms | 100.0 / 100.1 ms | 100.1 / 116.6 ms |
| Try it, flat | 82 / 85 | 16.7 / 16.7 ms | 50.0 / 50.0 ms | 100.0 / 83.4 ms |
| Try it, tilted | 35 / 53 | 66.6 / 33.4 ms | 116.7 / 66.7 ms | 116.7 / 83.3 ms |

Frame deltas come in steps of 16.7 ms (the display refresh at 60 Hz), so 100 ms
is six refreshes. The editor draws about ten frames a second on this map while
zooming, which is slow for smooth use. Try it, flat, mostly keeps up with 60 Hz.
The tilted Try it varied between the two runs.

## The Check pause (`e2e/check-pause.spec.ts`)

The live Check waits for a quiet period after the last change: 250 ms on a map
of fewer than 1,000 roads, 600 ms from 1,000 roads (`checkWaitMs`). While it
runs the Problems panel says "Checking...". The page gets one frame to show
that line before the Check starts, so the Check itself still blocks the page
while it runs. The end-to-end check opens the 5,000-road map, sees "Checking..."
and then the no-problem line. It reports behaviour only; no time limit is set.

Not measured: a real mouse drag, a touch screen, a slower machine, or a headed
browser.

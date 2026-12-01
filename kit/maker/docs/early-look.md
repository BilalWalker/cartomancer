# Early look in a real browser (task 3.1)

Chromium (Playwright), the production build served by `vite preview` on port 4175. Script: `scripts/early-look.mjs` (kept; run from `kit/maker` with the preview up: `node scripts/early-look.mjs`). Screenshots and raw numbers: `docs/early-look/` (`measurements.json`). Sizes: 1280 x 800, 820 x 1180 (touch), 375 x 667 (touch).

What was done: at 1280 and 820 three roads were drawn with the mouse (a T junction, a hover near a road and near an end), then a map file was opened that holds a wall, a main road through the wall and a loose point, and one more road was drawn over it. At 820 a second map was drawn with touch taps, then the walled file was opened again. At 375 the Tools are hidden by design, so nothing was drawn there; the walled file was opened, the canvas was hidden and shown, and the tabs were used. No console error and no page error at any size. Nothing was fixed.

## What looks right

- **Drawing feel (mouse).** The dashed teal preview follows the pointer from the last point; ends and the T junction are clean; the road ends show as small square handles. Three roads, four segments, no problems, as expected. The scripted drawing took about 0.7 s for 8 clicks (script speed, not a feel measure). I did not measure pointer latency.
- **Drawing (touch at 820).** Taps and a double tap give a U shaped road of three roads and four points with no stray points. The result looks the same as the mouse result.
- **Problem marks and numbers.** A red circle with a white number sits next to each problem: 1 on the road through the wall, 2 beside the loose point. The numbers match the list order in the Problems panel at all three sizes, and the marks stay readable at 375. The blocked road itself is drawn in red (3,623 red pixels at 1280; 3,595 at 820; 412 at 375). The wall is a flat grey block, clearly different from roads.
- **K4 pixels.** Road fill pixels (`#ece6d6`) are present after mouse and touch drawing (6,848 at 1280; 5,652 after touch at 820). Red blocked-road pixels (`#b3261e`) are present when the walled map is open. K4 holds in Chromium, as `e2e/stage1.spec.ts` already checks.
- **Palette and text.** Dark ink on cream, teal active Tool, amber note at 375. All text in the screenshots is readable. Buttons have clear 2 px outlines. The focus ring on the canvas is a visible blue double line.
- **Canvas after hide and show.** `#editor` set to `display: none` and back: the canvas has the same pixel counts before and after at all three sizes (1280: 28,915 / 28,915; 820: 27,745 / 27,745; 375: 6,580 / 6,580). At 375 the Draw view and Try it tabs: switching to Try it and back leaves the same pixel counts and no error note. This is a first look; task 8.1 does the real check with a new drawing after the show.
- **Layout.** No sideways scroll at any size (scroll width equals client width). At 1280 the panels sit in a right column; at 820 and 375 they stack below the canvas.
- **Target sizes.** On touch (820, 375) buttons and tabs are 44 px high. The 375 px note ("Editing needs a wider screen...") is visible, in amber on cream, and the Tools and the Details panel are hidden as the requirement says. Tabs show only at 375.

## Findings

Status after task 3.2 (one commit per fix, checks in `tests/` and `e2e/early-fixes.spec.ts`):

| # | Status | What was done |
| --- | --- | --- |
| F1 | fixed | Rows say where the item is ("near x, y") next to the id; the kit's sentence moved to the row's tooltip. |
| F2 | not reproduced, closed | Open already clears the selection. Replaying the look's steps in Chromium showed no stale selection, and the two screenshots agree. Tests now pin the behaviour. No code change. |
| F3 | fixed | A selected road is drawn as a thin line around the road, so its red stays visible. |
| F4 | fixed | Snap marker larger (ring 15 px radius, square 18 px, dot 5 px, 3 px line). Touch still has no hover, so no marker there. |
| F5 | fixed | A leader line and a small ring tie each mark to its item. |
| F6 | fixed | The touch rule came before the field rules and lost; it now comes last and covers select and text fields. |
| F7 | open | Later tasks 7.1 to 7.5. |
| F8 | fixed | Cause was the right column (658 px), not the canvas. The column now scrolls by itself from 1100 px wide. |
| F9 | fixed | The Grid button, label and select form one group that wraps as a unit. |
| F10, F11 | open | Later tasks (10.2, 12.x, 8.1, 10.3). |
| F12, F13 | open | Need a real touch device; design choice for 12.x. |

Original findings:

| # | Finding | Handled by |
| --- | --- | --- |
| F1 | **Problem text is long and repeats itself.** Each blocked-road entry says "Road r1 runs through a blocked area, so nobody can use it. Move the road or the area." and then adds the kit's own sentence ("Road "r1" meets the blocked area "a1" (wall), so this road is left out of routing."). It also names items by id (r1, a1, n5), which a person cannot see on the canvas. | 3.2 (shorten, drop the kit sentence from the list or show it as detail; say where the item is) |
| F2 | **Selection and Details disagree after a Problem is clicked.** At 1280 the Probe reports road r1 selected, but the screenshot after the click shows "Nothing is selected." in Details and no highlight; the screenshot before the click already shows r1 selected (Details filled in, purple highlight) although no click had selected it. Looks like a selection kept from the earlier map, whose first road also had the id r1, across Open, and then toggled by the Problem click. Not confirmed; only observed. At 820 the same sequence shows "Nothing is selected" before and after. | 3.2 (find the cause first; Open should clear the selection) |
| F3 | **A selected road hides its red mark.** The selection highlight (purple over blue) covers the red blocked-road colour, so red pixels count 0 while the road is selected (see `hideShow` in the measurements at all sizes). The number mark stays. | 3.2 (draw the selection beside or over the red so both show), or open |
| F4 | **Snap marker is small.** Snapping to a point on a road shows a small hollow teal square (about 10 px) that is easy to miss next to the dashed preview. Snapping to an end is shown by the preview ending on the handle, with no separate marker I could see. No snap marker can show with touch (no hover). | 3.2 (larger marker, also on end snap), or open |
| F5 | **Loose-end mark is offset.** The red circle 2 sits up and to the right of the loose point, so it is not clear which point it belongs to when there are several points close together. The loose point itself is a small dark square. | 3.2 (leader line or bigger point), or open |
| F6 | **Grid step select is 36 px high on touch** (all other buttons 44 px), and the File name field is 36 px. The select is disabled while Grid is off, so it is not reachable now. | 3.2 (44 px minimum for select and text fields on touch) |
| F7 | **Tool buttons for Place, Blocked area, Block, Building and Picture look greyed out** next to the active Road Tool and are the same size as live ones. They do nothing yet (Stage 2). A user cannot tell "not built yet" from "off". | 7.1 to 7.5 (each wires its Tool); the greyed look is not changed before then, open |
| F8 | **At 1280 x 800 the page scrolls by 6 px** (document 806 px high). | 3.2 (canvas height formula), or open |
| F9 | **At 820 the Tool bar wraps** so the Grid step select sits alone on a second line, taking space above the canvas. | 3.2, or open |
| F10 | **The Try it tab at 375 shows no Try_It content** (Problems and Save only). Expected, Try_It is Stage 3. The Draw view tab does not show the Tools, so nothing can be drawn at 375; this is the specified note, not a defect. | 10.2 (Try_It panel); 12.x (small screen) |
| F11 | **Hide and show was only looked at.** The pixel counts match, but the check did not draw after the show, and Try_It does not exist yet. | 8.1 and 10.3 (planned) |
| F12 | **Touch feel was not measured on a real touch device.** Chromium touch emulation only. Pointer events work (taps, double tap), but multi-touch pinch and pan were not tried here. | open (needs a real device; 12.x checks pinch in the browser) |
| F13 | **The Save panel is long** and pushes the Problems list down at 1280 when there are several problems; at 820 and 375 it needs scrolling past the canvas to reach any panel. | open (design choice, revisit in 12.x small screen task) |

## Summary

The core loop works in a real browser with mouse and touch. Nothing blocks the look. Items for 3.2: F1, F2, F3, F4, F5, F6, F8, F9. Later tasks: F7 (7.x), F10 (10.2, 12.x), F11 (8.1, 10.3). Open: F12, F13, and any of the 3.2 items that are not fixed there.

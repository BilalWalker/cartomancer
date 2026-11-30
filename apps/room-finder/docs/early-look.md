# Early browser look (task 4.8)

Requirements 13.12, 15.7. This is the first build that draws the floor plan. The look was done in real
Chromium (Playwright, headless) on the built page served by `vite preview`, at 1280 by 800 and at
375 by 667 (touch, scale factor 2). Screenshots are in `docs/early-look/`.

## What was looked at, and how

Two builds were looked at.

1. **The committed build, as it is.** Screenshots `desktop-1280x800-open.png`,
   `phone-375x667-open.png`, `desktop-1280x800-after-hidden.png`, `phone-375x667-after-hidden.png`.
   I read the two `-open` images. I did not read the two `-after-hidden` images by eye; the canvas pixel
   count for them was 0 painted pixels, the same as `-open`.
2. **The same build with a temporary, uncommitted edit in `src/main.ts`** that feeds the engine the
   position of the entrance (400, 560) and, for the "route" shots, a destination of `waiting-north`.
   This was needed because build 1 draws nothing (finding F1). The edit was removed after the look;
   `git status` shows `src/main.ts` unchanged. Screenshots `*-position-set-open.png`,
   `*-route-set-open.png`, `*-after-hidden-shown.png`. I read both `-route-set-open` images and both
   `-after-hidden-shown` images. I did not read the two `-position-set-open` images.

Nothing was fixed in committed code. No blocking defect was found: the page does not crash, the
console is empty apart from a Chromium note about my own `getImageData` probing, and the canvas
draws as soon as the engine has a position.

## Findings

Each finding has the task that should handle it.

| # | Finding | Seen at | Handled by |
|---|---------|---------|-----------|
| F1 | **Blank floor plan on open.** The page opens with a white canvas box and the text "There is no route." The kit view draws only once the engine has a position (`runFrame` returns early without one), and nothing feeds a position yet. Canvas pixel count: 0 painted pixels at both sizes. Requirement 6 wants the plan shown and fitted on open, so the app needs a visible start state (for example the plan drawn with the entrance as the default position, or a position chosen first). Not a kit defect: the kit says so in its code. | both | 5.12 (position from the Chooser). The decision on a default start position is open; see "Decisions" below. |
| F2 | **Error banner that stays after the view recovered.** Hiding the canvas container (`display: none`) and showing it again made the `ResizeObserver` call `resize()` at size 0. The page showed "The floor view could not start. The size "cssWidth" must be a number from 1 to 16384 CSS pixels. The room lists still work." The banner stayed on screen although the plan was drawing again. Two problems: a size-0 resize is treated as a fatal start error, and the banner is never cleared. | both | 7.3 (hidden-canvas check, design table point 7) and 6.3 (error handling). Floor view should skip `resize()` while the container has no size, and clear its own message when the view works again. |
| F3 | **Hidden canvas, shown again: drawing returned.** After the hide and show, the plan was drawn again (painted pixel count equal to before: 460,800 at 1280, 561,600 at 375). So the canvas is not blank after being hidden; only the banner in F2 is wrong. Confirmation of design table point 7 stays "pending" until 7.3 asserts it in a spec. | both | 7.3 |
| F4 | **Room names collide.** Each room box in the picture carries its own name, clipped by the kit's place dot and place label drawn on top. Result: names such as "Exam", "Nurs", "Billin" are cut off inside the boxes while the kit label ("Exam Room 7", "Nurses Station") sits beside it. Every room name is therefore shown twice, one of them unreadable. Kit labels have a white background and read clearly at 1280 (dark text on white). | both | 6.4 for small-screen polish; the picture text itself comes from `drawFloorPlan` (3.3), so a fix is a change to the drawer, which needs its own task (see "Decisions"). |
| F5 | **Label overlaps between neighbouring rooms.** Along the top row at 1280: "Exam Room 1" is hidden, "Exam Room 2", "Exam Room 3", "Exam Room 4" and "Director Office" run into each other. At the bottom: "Exam Room 5", "Exam Room 6", "Reception" and "Entrance" overlap, and the player arrow sits on the "Entrance" box. At 375 some labels are missing (Exam Room 2, 4, 6, Director Office, Reception) and "Pharmacy" runs past the right edge of the canvas. The kit's label placement is not under app control; the layout (room positions) is. | both | 6.4 (small-screen polish). Spacing of the top and bottom rows is Layout_Data (3.1) and needs a follow-up task. |
| F6 | **Rooms drawn on the corridor.** The route line (and corridor) runs through the Nurses Station, Support and Restroom boxes. The room positions in the Layout_Data sit on the corridor line, so rooms are not off to the side of it. | 1280 | New task for the layout (3.1 data). Listed under "Decisions". |
| F7 | **Fit on open.** After `fit()` the whole plan is visible at both sizes with no cropping. At 1280 the plan fills the height and leaves wide empty bands left and right (canvas 960 by 480). At 375 the plan fills the width and leaves an empty band above and below (canvas 351 by 400 CSS pixels). The plan is small on the phone: room labels are readable only because the kit draws them in a larger size at that zoom. | both | 6.4 |
| F8 | **Distance unit.** The first line reads "Turn left in 460 m". The floor is about 800 by 600 world units and the page labels the unit "m", so the route to the north waiting area is stated as 460 metres, which is wrong for a clinic floor. Wrong numbers in plain words violate the "no silent wrong output" rule. | 1280, 375 | 6.1 (guidance display) should settle the scale; it needs a decision (see below). |
| F9 | **Guidance says "Turn left" at the start** while the player arrow points north along a straight corridor; the heading fed was 0 and the first segment goes up. This may come from my temporary heading choice, so it is not firm. | 1280 | 5.13 (moving, heading). |
| F10 | **Touch target sizes: not measurable.** The page has no buttons, inputs or links yet (my query for them returned an empty list), so there is nothing to measure. The canvas itself is 351 by 400 CSS pixels at 375. | 375 | 6.4 (48 by 48 targets), 7.3. |
| F11 | **No sideways scroll.** `scrollWidth` equals the viewport width at both sizes (1280 and 375). | both | 7.3 asserts this later |
| F12 | **Text contrast, by eye only.** Heading and body text are dark on the page background and read clearly. The muted line "A browser cannot tell where you are indoors..." is grey on the page background and reads more weakly in the screenshots. I measured no ratio here. The Palette_File tests already assert 4.5 to 1 for text pairs. | both | 7.3 (computed-style contrast) |
| F13 | **Canvas has no visible heading or label on the page**, and no controls are present (Choosers, Step_List, buttons). The page is only a header, two lines, the canvas and one status line. Expected at this stage. | both | 5.x, 6.1, 6.4 |

## Status after task 6.4

Checked again in real Chromium (1280 by 800 and 375 by 667, touch) on the built page.

| # | Status |
|---|--------|
| F1 | Fixed earlier (task 5.x): the page opens at the entrance and the plan is drawn. |
| F2 | Fixed. The floor view skips the resize and the kit notices while the canvas has no size, and clears its own resize error. After hide and show no banner is left. |
| F3 | Seen again: the plan draws after hide and show. The spec check stays with task 7.3. |
| F4 | Fixed. Room names in the picture now sit near the top wall, clear of the kit's dot and label. The names are still shown twice (picture and kit label); they no longer cover each other. |
| F5 | **Left open.** Label placement is the kit's; at 375 some labels are still dropped where rooms are close. Needs a layout change in `clinic-layout.ts` (more space in the top and bottom rows) and its own task. |
| F6 | **Left open.** Rooms sit on corridor lines in the Layout_Data. A fix moves room positions, the picture and the map together; not small. |
| F7 | Fixed. The map box has the 4 to 3 shape of the floor (800 by 600): 800 by 600 at 1280, 351 by 263 at 375, no empty bands. |
| F8 | Fixed. The engine has no scale option and its guidance sentence must stay unchanged, so the unit label is now "units" and no metre length is claimed. |
| F9 | Not touched. The start heading is a fixed 0 (facing right), so the first line can say "Turn left". Still with task 5.13 / the owner. |
| F10 | Measured: at 375 with a coarse pointer no button or field is under 48 by 48. At 1280 (fine pointer) fields are 40 high, as intended. |
| F11 | No sideways scroll at 375 or 1280 (scrollWidth equals the window width). Asserted later in 7.3. |
| F12, F13 | Contrast ratios are checked in 7.3. Choosers, Step_List, buttons and help text are now on the page. |

Found in this look and fixed in 6.4: the kit wrote its guidance sentence into the page's
Live_Region and replaced the page's own lines ("Heading to ...", "Route cleared."). The kit view now has its own
hidden live region. Not changed: with this the kit's sentence and the guidance block can both be read out.

Not changed: the two room lists have 16 buttons each in the tab order, so a keyboard user passes
many stops before the position controls. The lists now scroll inside a box of bounded height so the plan is not pushed
far down a phone.

## Things that looked right

- The route line (dark teal, thick) is clearly visible on the pale plan at both sizes.
- The blocked wall is drawn as a red dashed line with a marker, distinct from the corridors.
- The player arrow and the destination marker are visible.
- Room kit labels (dark text on white) are readable at 1280 and at 375 where they are shown.
- The picture and the map line up: room boxes and corridors match.

## Decisions for the user

- **F1:** should the page open with the entrance as the default position (the plan shows at once), or
  stay empty until the visitor picks "where I am"? The spec says the visitor says where they are, so
  I have not chosen.
- **F4, F5, F6:** these need changes to the room picture drawer or the Layout_Data (tasks 3.1 and
  3.3 are finished and committed). They need a new task or a spec amendment. I have not added one.
- **F8:** which unit and scale to show for distances on a clinic floor.

## Not verified

- Touch target sizes (no controls yet).
- Computed contrast in the browser.
- Real touch input and keyboard on the canvas.
- Any browser other than Chromium, and any real device.
- The two `-position-set-open` images and both `-after-hidden` images were not read by eye.

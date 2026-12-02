# Early look at the Hero (task 7.1)

Method: `npm run build` in `site/`, `npx vite preview --port 4177`, then
`node scripts/early-look.mjs` (Playwright, headless Chromium, real
rendering) at 1280x800 and at 375x667 (touch, device scale 2). Each size
was loaded, left for 3 s, screenshot "a", left 6 s more, screenshot "b".
Screenshots and `measurements.json` are in `site/docs/early-look/`. I
viewed the four a/b screenshots. I did not view the full-page ones.

Headless Chromium is a real browser engine but not a visible window; no
one watched the page live. Motion is judged from the a/b pairs only.

## What was seen

| Item | Seen |
| --- | --- |
| Live map drawn | Yes at both sizes: tilted town, raised buildings, roads, place labels, a lake and a grey blocked area, a blue route line, a vehicle marker. |
| Vehicle moving | Yes. Between a and b the vehicle stays at the same screen spot while the map moves under it (at 1280, "Tin Whistle Hall" moved from x=738 to x=901). The guidance text changed ("Turn right in 245" to "485" at 1280; "485" to "242" at 375). |
| Headline and sentence on the dark band | Readable. Text colour rgb(246,243,234) on band rgb(16,38,44). Headline 44 px at 1280 and 24 px at 375. Sentence 18 px. |
| Three buttons | "Play City Run", "Find a room", "Draw your own map", in that order, links `../city-run/`, `../room-finder/`, `../maker/`. At 1280 on one row. At 375 two on the first row and one on the second. Dark text on tan, readable. |
| Touch targets | All three buttons are 44 px high; widths 147, 138 and 205 px. |
| Sideways scroll at 375 | None. document scrollWidth 375, body scrollWidth 375, viewport 375. At 1280 also 1280 = 1280. |
| Console errors | None. No warnings, no page errors, no failed or 4xx requests, at both sizes. |
| Hero error area | Hidden (no map or view error). |
| Building height | Buildings look like raised blocks with shadow. I have not measured the height factor. The Hero passes `HERO_VIEW_OPTIONS` and no height option, so the kit default applies (D1). I did not read the factor from the page. |

## Findings

1. **Camera not in the central 20 percent vertically (not met).**
   The vehicle is horizontally centred (1280: x about 640 on a canvas
   spanning x 176 to 1104, centre 640; 375: x about 187, centre 187). Vertically
   it sits at about 75 percent of the canvas height in both sizes
   (1280: y about 705 on a canvas from 346 to 826; 375: y about 595 on a
   canvas from 357 to 677). The central 20 percent is 40 to 60 percent.
   The top third of the canvas is empty green ground. These positions are
   estimated from the screenshots, not read from a probe. The page has no
   test probe yet. Handler: no existing task covers it. It needs a
   reviewer decision (the kit's tilted follow places the player low on
   purpose, or the Hero needs an offset). Related: 18.1 and 10.1 do not
   cover framing.
2. **Canvas runs below the fold.** At 1280x800 the canvas ends at y 826
   and at 375x667 at y 677, so the bottom 26 px and 10 px are cut off.
   The vehicle and route are visible. Handler: 18.1 (layout review).
3. **Guidance line has no unit or place name.** It reads "Turn right in
   245". It sits between the headline and the sentence, and its meaning
   is not clear to a first-time reader. Handler: 13.3 and 18.1 for
   wording; the text comes from City Run's voice (Requirement 12.2), so
   possibly a spec question.
4. **Crowded labels at 375.** Some place dots are separated from their
   labels or overlap ("Depot Yard", "Quill Post Office" and "Dandelion
   Grocery" lie close together). Handler: 18.1; the labels belong to the
   kit's view, so a kit defect (Requirement 12.3) if it is judged wrong.
5. **Sections below the Hero are empty.** `#block-the-road` is an empty
   section; the page ends under the canvas. Expected at this stage.
   Handlers: 13.3 and later tasks.
6. **At 1280 the sentence wraps with one word ("it.") on the second
   line.** Cosmetic. Handler: 18.1.

## Not observed

- Camera glide after a drag (D4), click to set a destination, keyboard
  use, reduced motion, hidden tab behaviour, frame time. Frame time is
  task 10.1.
- The full-page screenshots were taken but not looked at.

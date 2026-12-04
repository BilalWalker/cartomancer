# The look the four pages share

The landing page, City Run, Room Finder and the map maker are four pages of
one product. Each keeps its own palette file and its own colours (Room Finder
must stay unlike City Run), so what they share is not colour. They share
type, shape, spacing and a few marks. This file is the one place that says
what those are. A page's style sheet repeats the values; nothing is imported
between pages.

The idea in one line: **an atlas at night**. The maps are the pictures. The
page round them is ink and paper: a serif for every name, small spaced
capitals for every label, a thin double line round a map, and one bar in the
route colour beside whatever is live.

## Type

System fonts only. No font file is loaded and no `@font-face` rule exists.

| Role | Stack | Used for |
|---|---|---|
| Name | `"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif` | headlines, Section headings, the name of the site, the name on a card, the next turn, a place name, the score |
| Text | `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` | sentences, buttons, fields, lists |
| Key | `ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace` | a key cap, such as the M of the map button |

Sizes, in pixels at a 16 px root (the landing page has an 18 px root for
text and gives its sizes in pixels):

| Step | Size | Weight | Used for |
|---|---|---|---|
| Label | 12 to 13 | 700, capitals, letter spacing 0.08 to 0.12 em | field labels, panel titles, links of a header, the action line of a card |
| Small | 14 | 400 | help lines, figures of the HUD |
| Text | 16 (landing 18) | 400 | sentences |
| Button | 16 (landing 18) | 600, solid buttons 700 | every button |
| Live | 20 to 28 | 700, Name stack | the next turn, the next step |
| Heading | 30 to 40 | 600, Name stack | Section headings, the place on the result card |
| Figure | 38 to 52 | 700, Name stack | the score |
| Headline | 28, 60, 76 by width | 600, Name stack | the one headline of the landing page |

Every distance, time, speed and score uses `font-variant-numeric:
tabular-nums`, so digits do not move while they count.

## Colour roles

Each page has its own values in its own palette file. The roles are the
same on every page.

| Role | Landing | City Run | Room Finder | Map maker |
|---|---|---|---|---|
| Page | ink `#12181c` | ink `#16242a` | paper `#f7f5ef` | ink `#12181c` |
| Plate (panel) | `#1b242a` | paper `#f6f1e4` | white `#ffffff` | `#1b242a` |
| Text | bone `#efe9dc` | `#1b2529` | `#161616` | bone `#efe9dc` |
| Quiet text | `#a9b2b5` | `#4a5759` | `#4a4a4a` | `#a9b2b5` |
| The thing to press | amber `#f2b655`, text `#1a1408` | amber `#f2b655`, text `#1a1408` | green `#0b5c52`, text white | amber `#f2b655`, text `#1a1408` |
| Line of an outlined button | bone | ink `#1b3a47` | green `#0b5c52` | none: buttons are filled grey-blue |
| Thread (what is live) | `#8fb6ee` | route blue `#0b4fb3` | route green `#00695c` | `#8fb6ee` |
| Focus ring | `#8fb6ee` | `#2f7fd6` | `#8a4b00` | `#8fb6ee` |
| Hairline (decoration only) | `#2f3b43` | `#d9d2bf` | `#c9c5b9` | `#2f3b43` |

Rules:

- Amber (green in Room Finder) is for one thing per region: the thing to
  press next. Nothing else is filled with it.
- The thread is the colour of the route line of that page's map. It is used
  only as a bar, never as a fill.
- Every text pair keeps 4.5 to 1 and every line that carries meaning keeps
  3 to 1. The pairs are listed in each palette file and a test checks them.
  A hairline carries no meaning and is not in the lists.
- The colours of the maps (roads, ground, buildings, route line, markers)
  are not part of this look and do not change with it.

## Spacing, radius, lines

- Spacing steps: 4, 8, 12, 16, 24, 32, 48, 72 pixels.
- Radius: 6 for buttons, fields and chips; 10 for plates, cards and the
  frame of a map; a full round only for the minimap and a pill.
- No drop shadows and no blur. There is no elevation. What lies on a map is
  told apart from it by a line, not by a shadow:
  - **A plate on a map** (the HUD, the result card, the zoom buttons, the
    minimap): its own fill and a 3 px line in the page colour round it.
  - **A map on a page** (the three views, the floor plan): a double line
    round it, one pixel, a gap of three, one pixel.

## The marks

- **The thread.** A bar, 4 to 6 px wide, in the thread colour, on the left
  of whatever is live or chosen: the next turn, the route card, the chosen
  row of a list, the line that answers a press.
- **Labels.** Small spaced capitals (see Type). A label names a thing; it is
  never a sentence.
- **Numbers from the style sheet.** The Sections of the landing page are
  numbered 01 to 05, its five map cards I to V, the steps of a route 1, 2,
  3 in a ring on a line. These numbers are drawn by CSS counters; they are
  not text of the page, and a list keeps its list role.
- **The mark of the site.** A small card, turned nine degrees, with the
  thread colour along its foot: a card that shows the way. It is drawn by
  the style sheet beside the name "Cartomancer" on every page and is the
  page icon.

## Buttons

| Level | Look | Used for |
|---|---|---|
| Solid | fill in "the thing to press", weight 700 | one per region: Play City Run, Map, Next run, Show whole city, Walk the route |
| Outlined | plate fill, 1 to 1.5 px line, text in the line colour | every other action |
| Quiet | underlined text | undoing: Clear route |

States: under the pointer a button gets a 3 px bar along its foot (inside
the button). Pressed toggles keep bold text and a bar as well as
`aria-pressed`. Focus is a 3 px ring in the focus colour, 2 px away. Off
(`aria-disabled`): quiet text on the page colour, still focusable. Targets
are 44 px high at least (48 px in Room Finder on a touch screen, 56 px for
the driving buttons).

## Fields, lists, panels, notes

- **Field.** Plate fill, 1.5 px line in the quiet text colour, radius 6, at
  least 40 px high. Its label is a Label above it.
- **List row.** Plate fill, a hairline between rows. The chosen row has the
  thread bar, a tint, bold text and a tick.
- **Plate.** Plate fill, a hairline round it (on a page) or the 3 px line
  (on a map), radius 10, padding 12 to 20. A title, if it has one, is a
  Label.
- **A line that answers a press** (the closed street, a notice of a map):
  the thread bar on its left, weight 600. An error keeps its own red pair
  and is told in words.

## Motion

Only the maps move. The pages have no transition, no animation and no
keyframes, so there is nothing to switch off for reduced motion. A change of
state is shown at once, by weight, a bar or a mark.

## Icons

There are none on the three public pages except the mark and the arrow of
the "Drive this map" line (a text character). Buttons say what they do in
words. The map maker keeps its own drawn tool icons.

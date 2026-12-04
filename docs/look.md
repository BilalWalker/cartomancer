# The look of the pages: Night dispatch

The landing page, City Run and Room Finder are three pages of one product.
Each keeps its own palette file and its own colours (Room Finder must stay
unlike City Run), so what they share is not one palette. They share shape,
depth, type rhythm and a few marks. This file is the one place that says
what those are. A page's style sheet repeats the values; nothing is imported
between pages.

The idea in one line: **a control room at night**. The maps are the
pictures. The page round them is blue-black, built of surfaces that lie one
on another, each edged by a thin line and lifted by a shadow, with one lime
for the thing to press and for whatever is live. Room Finder is the same
room with the lights on: a cool white page with an indigo accent.

History, said plainly: the redesign round first built another look ("an
atlas at night": ink and paper, an amber accent, serif names). The owner saw
it running and did not accept it, was shown three new directions, and chose
this one. The first look is in the history of the branch; this file
describes only the look that stands.

The map maker is not part of this look. Its page is as it was before the
redesign round (map-maker `requirements.md`, owner decision 1).

## Type

| Page | Names and figures | Text | Font files |
|---|---|---|---|
| Landing | Urbanist ExtraBold | Work Sans Regular and SemiBold | three, in `site/public/fonts/` (SIL OFL 1.1, see `THIRD_PARTY.md`) |
| City Run | the system stack, weight 800 | the system stack | none (City Run criterion 7.4) |
| Room Finder | the system stack, weight 800 | the system stack | none (Room Finder criterion 9.3) |

- Landing stacks: `"Urbanist", system-ui, -apple-system, "Segoe UI", Roboto,
  "Helvetica Neue", Arial, sans-serif` for names and `"Work Sans",
  system-ui, ...` for text. `font-display: swap`, so text shows at once in a
  system font and changes when the file has arrived. The three files are
  preloaded by the page.
- System stack of the two applications: `system-ui, -apple-system, "Segoe
  UI", Roboto, "Helvetica Neue", Arial, sans-serif`. Their style sheets name
  no other typeface, so the pages look the same on a computer that happens
  to have Urbanist or Work Sans and on one that has not. To read as one
  family with the landing page they use the same weights, sizes and letter
  spacing: names at weight 800 with a little negative letter spacing, labels
  as below.
- Key caps: `ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono",
  monospace`.

Sizes, in pixels at a 16 px root (the landing page has an 18 px root):

| Step | Size | Weight | Used for |
|---|---|---|---|
| Label | 12 to 13 | 700, capitals, letter spacing 0.08 to 0.12 em | field labels, panel titles, links of a header, the action line of a card |
| Small | 14 | 400 | help lines |
| Text | 16 (landing 18) | 400 | sentences |
| Button | 16 (landing 18) | 600, solid buttons 700 | every button |
| Figure | 18 to 20 | 700 to 800 | the cells of the HUD |
| Live | 20 to 30 | 800 | the next turn, the next step |
| Heading | 30 to 40 | 800 | Section headings, the place on the result card |
| Score | 28 to 52 | 800 | the score |
| Headline | 30, 60, 76 by width | 800 | the one headline of the landing page |

Every distance, time, speed and score uses `font-variant-numeric:
tabular-nums`.

## Colour roles

| Role | Landing | City Run | Room Finder |
|---|---|---|---|
| Page | `#080b10` | `#080b10` | `#f3f5f8` |
| Surface 1 (panel, card, plate) | `#0f141b` | `#0f141b` | `#ffffff` |
| Surface 2 (what lies on a surface, a plain button) | `#161d27` | `#161d27` | `#eef1f6` |
| Text | `#eef2f6` | `#eef2f6` | `#10151c` |
| Quiet text | `#9aa7b5` | `#9aa7b5` | `#4b5766` |
| The thing to press | lime `#c8f73a`, text `#0b1202` | lime `#c8f73a`, text `#0b1202` | indigo `#3730c9`, text white |
| What is live (bar, dot) | lime | lime | indigo |
| Line with meaning | `#6b7d92` | `#6b7d92` | `#5d6a7a` |
| Edge of a surface (decoration) | `#2b3746`, on a map `#40516a` | the same | `#d2d9e2` |
| Focus ring | `#9cc2ff` | `#9cc2ff` | `#8a4b00` |
| Shadow | black, mixed with transparent | the same | `#10151c`, mixed with transparent |

Rules:

- The lime (indigo in Room Finder) is for one thing per region, the thing to
  press next, and for the mark of what is live. Nothing else is filled with
  it.
- Every text pair keeps 4.5 to 1 and every line that carries meaning keeps
  3 to 1. The pairs are listed in each palette file and a test checks them.
  An edge and a shadow carry no meaning and are not in the lists.
- The colours of the maps (roads, ground, buildings, route line, markers,
  the floor plan) are not part of this look and do not change with it.

## Depth

Depth is what makes the dark page read. There are three levels:

1. **The page.** The darkest colour.
2. **A surface on the page** (a card, a panel): surface 1, a one-pixel edge,
   a soft shadow below it (`0 18px 40px`, the shadow colour at 55 percent)
   and a faint light line along its top inside.
3. **A surface on a map** (the HUD, the result card, the zoom buttons, the
   minimap, a hint): the same, with the brighter edge, because a map is
   lighter than the page.

A solid lime button has a glow of its own colour (`0 0 28px` at 40 percent).
Nothing else glows except the mark of the site and the bar or dot of what is
live. There is no blur filter, and every surface that carries text is
opaque, so the contrast of its text never depends on the map behind it. One
thing is see-through: the driving buttons of City Run, whose rule comes
word for word from the kit and sets them at 0.85 opacity.

Room Finder is lit, so its shadows are light: the text colour at 12 percent,
`0 10px 28px` under a plate and `0 14px 34px` under the plan, and its solid
button has a shadow, not a glow.

## Spacing, radius

- Spacing steps: 4, 8, 12, 16, 24, 32, 48, 72 pixels.
- Radius: 8 for buttons, fields and chips; 10 for surfaces and the frame of
  a map; a full round only for the minimap, a dot and a pill.

## The marks

- **What is live.** A bar, 4 to 6 px wide, in the live colour with a soft
  glow, on the left of the next turn, the route card, the chosen row of a
  list, the line that answers a press.
- **Labels.** Small spaced capitals (see Type). A label names a thing; it is
  never a sentence.
- **Numbers from the style sheet.** The Sections of the landing page are
  numbered 01 to 05, its five map cards I to V on a lime tile, the steps of
  a route in a ring on a line. These numbers are drawn by CSS counters; they
  are not text of the page, and a list keeps its list role.
- **The mark of the site.** A lime tile with a turn drawn on it in the dark
  of the page: a route that turns. In Room Finder the tile is indigo with a
  white turn. It is drawn by the style sheet beside the name "Cartomancer"
  and is the page icon.

## Buttons

| Level | Look | Used for |
|---|---|---|
| Solid | filled with "the thing to press", weight 700, a glow on a dark page | one per region: Play City Run, Map, Next run, Show whole city, Walk the route |
| Plain | surface 2, a one-pixel line | every other action |
| Quiet | underlined text | undoing: Clear route |

States: under the pointer a button gets a 3 px bar along its foot (inside
the button). Pressed toggles keep bold text and a bar as well as
`aria-pressed`. Focus is a 3 px ring in the focus colour, 2 px away. Off
(`aria-disabled`): quiet text, still focusable. Targets are 44 px high at
least (48 px in Room Finder on a touch screen, 56 px for the driving
buttons).

## Fields, lists, notes

- **Field.** Surface fill, 1.5 px line in the quiet text colour, radius 8,
  at least 40 px high. Its label is a Label above it.
- **List row.** Surface fill, an edge between rows. The chosen row has the
  live bar, a tint, bold text and a tick.
- **A line that answers a press** (the closed street, a notice of a map):
  the live bar on its left, weight 600. An error keeps its own red pair and
  is told in words.

## Motion

Only the maps move. The pages have no transition, no animation and no
keyframes, so there is nothing to switch off for reduced motion. A change of
state is shown at once, by weight, a bar or a mark.

## Icons

There are none except the mark and the arrow of the "Drive this map" line
(a text character). Buttons say what they do in words.

# Stage notes

## Try it findings (task 8.4)

Three findings came out of the Try it browser checks (task 8.3). All are fixed; none is open.

| Finding | Outcome | Commit | Test |
|---|---|---|---|
| A blank map gets its first content: the Try it view kept the camera of the empty map. | Fixed. The view is mounted again, which frames the whole map. | a99fbf8 `Maker: frame the Try it map when a blank map gets content` | `tests/try-panel.test.ts` (mount again on first content) |
| `#try-it[hidden]` had no effect, because `#try-it { display: flex }` overrode it. | Fixed. `[hidden]` rules with `display: none` now exist for Details, Problems, the Save panel and Try it. | e820d13 `Maker: fix hidden panels that stayed visible` | `tests/page.test.ts` (rule per panel); `e2e/try-it.spec.ts` (hidden attribute hides and shows the region) |
| A map opened (or started new) over a map that already had content kept the old Try it camera. | Fixed. The page calls `willReplace()` on the panel before the replacing commit; the next load mounts the view again and frames the new map. Plain edits keep the camera. | 1962f8e `Maker: fix Try it camera after Open or New` | `tests/try-panel.test.ts` (mount count for replace and for edit); `e2e/try-it.spec.ts` (a far-away map opened over another shows its route; the test fails with the wiring removed) |

All three changes are inside `kit/maker/`. No change to the engine was needed.

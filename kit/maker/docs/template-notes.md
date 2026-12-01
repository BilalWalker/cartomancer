# Template notes (maker)

Short notes on how the kit's spec template and public API met the maker.
The design's Template_Notes section is fed from this file.

## Test probe (task 2.6)

Each field of the probe was checked first against the kit's public API and
the maker's own state.

- `getDocumentCounts`, `getSelection`, `getTool`, `getProblems`,
  `getHistoryDepth`: filled from the maker's own state (Document, tool
  machine, Problems panel, History). Nothing from the kit was needed.
- `getAutosaveStatus`: cannot be filled yet. Autosave arrives in Stage 4.
  The probe returns `{ available: false, note }`. Not promised until then.
- `getTry`: filled since task 8.2, from the Try_It panel and its `TrySession`:
  `start`, `destination` (a Place id or a point, or null), `routeLength`
  (`getRoute().lengthWorldUnits`, or null when there is no route),
  `rerouteCount`, `mapVersion`, `noWay` (the Engine's message, or null),
  `view` (`flat` or `tilted`) and `viewShown` (a kit view is mounted).
  Every field the design lists can be filled. Nothing is left out.
  `rerouteCount` stays 0 in Try_It: the position is chosen, not walked
  (design decision 7).
- No camera field (K10): the kit gives no stable camera read-out for the
  editor view, so none is promised.

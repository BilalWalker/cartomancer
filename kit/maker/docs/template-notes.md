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
- `getTry`: cannot be filled yet. Try_It arrives in Stage 3. The probe
  returns `{ available: false, note }`. Start, destination, route length
  (`getRoute()`), reroute count and map version are not promised until then.
- No camera field (K10): the kit gives no stable camera read-out for the
  editor view, so none is promised.

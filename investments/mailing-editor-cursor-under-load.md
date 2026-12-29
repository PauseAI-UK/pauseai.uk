# The mailing editor's cursor test misreads the cursor under load

Size: S. Kind: small fix.

## Problem

`MailingEditor.browser.test.tsx`'s "quotes the line a cursor starts…" puts the cursor at the start of "Two", after a line break, by pressing keys until the selection says it's there (`cursorAfter`). Under a full `npm run gate`, it read the cursor as elsewhere on all ten tries in five seconds, though the test passes alone and four runs at once. The helper now takes a cursor in the paragraph just before "Two" as the start of "Two" (`caretIn`), which is the same place, on the reading that the browser reported it that way. That's a reading of the trace, not a cause seen.

## Fix

If it fails again, log the selection's node and offset on each try, so the failure says where the cursor was.

## Hits

- 2026-12-17: failed once in a full gate beside the storyboard, passed in five runs alone and four at once, ~20 min

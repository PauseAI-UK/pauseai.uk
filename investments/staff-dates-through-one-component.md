# Dates within a staff page's sentences are written as strings

Size: S. Kind: architecture.

## Problem

A date or a time drawn on its own on a staff page is a `When` (`app/(staff)/staff/_components/ui/When.tsx`), which finds the organisation itself. One within a sentence, such as "Added 3 Nov 2026 by Alex", is a string that `lib/staff-time.ts` writes and the sentence's copy takes, in about 80 places. So those components still need the organisation, and a change to how a date is shown, such as a time in the viewer's own zone on hover, wouldn't reach them.

## Fix

Keep the date a part of the sentence that the caller draws: `{when}` in the words, and a `When` for it (`components/ui/Marked.tsx`), as a link in a sentence is. A sentence that's also an attribute, such as a chart point's title, stays a string.

## Hits

- 2026-12-10: making dates the organisation's meant adding an `organisation` argument or prop in about 340 files
- 2026-12-11: writing a phone number the organisation's country's way meant handing the organisation, or its country, through about 15 more components and helpers, as dates were

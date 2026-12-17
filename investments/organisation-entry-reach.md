# A change to one organisation's entry reaches every flow

Size: M. Kind: tools.

## Problem

`lib/organisations.ts` holds every organisation's entry, and every request works out its organisation from it, so `scripts/storyboard-reach.mjs` counts any change to the file as reaching every flow. Giving Safe AI Alliance US one more part of the staff pages, which only its own pages show, runs all of PauseAI UK's flows too, on both viewports. Splitting the file doesn't help, as every page needs the whole list to find its organisation from the address.

## Fix

Have the reach work out what a change to an entry can touch: a change inside one organisation's entry reaches only the flows that visit that organisation (those that call `visitAs()` with it, in `tests/storyboard/organisation-steps.ts`), unless it changes a field every organisation's code reads the same way. A change outside the entries, to the types or the functions, still reaches every flow.

## Hits

- 2026-12-14: phase 5 of the organisations plan added `supporters/import-sign-ups` to Safe AI Alliance US's parts, and the review planned all 956 flows rather than the few dozen that reach Import sign-ups
- 2026-12-15: giving Safe AI Alliance US the Audit log and Errors planned all 962 flows, ~19 min for each review

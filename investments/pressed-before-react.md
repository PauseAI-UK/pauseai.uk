# A flow presses a button before React has taken the page over

Size: S. Kind: small fix.

## Problem

"Changing who a broadcast goes to" (broadcasts, phone) failed in a review with the console problem `[pressed before React took it over] a "Cancel" on /staff/supporters`. The flow pressed Cancel before the page had hydrated, so the press did nothing. It passed in CI and in a run of every flow on the same code, so it shows only on a loaded machine. Something in the flow lets it press without waiting for the page to settle.

## Fix

Find the step that presses Cancel on /staff/supporters and have it wait for the page to settle (`tests/storyboard/settle.ts`), as other steps do, or have the settle wait cover that page. Then run the flow many times at once on a loaded machine.

## Hits

- 2026-12-07: failed in a full review on a loaded machine (load 42 on 14 cores), on a branch that doesn't touch broadcasts, ~5 min

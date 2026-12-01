# A broadcast flow times out under a full review's load

Size: S. Kind: small fix.

## Problem

In `tests/storyboard/broadcasts.spec.ts`, "A conditional variant on an approved template" timed out on the phone viewport during a review of 441 flows, waiting 60 seconds for the field labelled "Search these" (`locator.fill`). It passed on desktop in the same run, and three times out of three on the phone run alone.

## Fix

Find what the flow waits on before the search field shows, on a slow machine: run it on the phone viewport with the CPU throttled, or beside a full review, and read its trace. Then wait on what the page actually shows, rather than the step before it.

## Hits

- 2026-11-30: failed in a review on a branch that didn't touch broadcasts, ~10 min
- 2026-11-30: "A broadcast by email", "A text with two variants, written, approved and sent" and "An email asking readers to write to their MP" timed out at 60 seconds in a gate whose load average reached 98; all passed in 20 to 37 seconds run alone, ~15 min
- 2026-11-30: frames 1 and 2 of "A text with a variant for some" and "A text with two variants, written, approved and sent" (desktop) differed from main's in #540's review, which changes nothing on those pages
- 2026-12-01: frames 1 and 2 of "A text with a variant for some" and "A text with two variants, written, approved and sent" (desktop), and of "A conditional variant on an approved template" (phone), differed from main's again, scrolled elsewhere, in a review of a branch that changes nothing on those pages, ~5 min
- 2026-12-01: frames 1 and 2 of "A text with two variants, written, approved and sent" (desktop) and of "A conditional variant on an approved template" (phone), scrolled elsewhere than main's, in #544's review, which changes nothing on those pages
- 2026-12-01: frames 1 and 2 of "A text with two variants, written, approved and sent" (desktop) differed from main's in #545's review, which changes nothing on that page

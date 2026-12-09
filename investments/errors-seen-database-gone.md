# Browser errors' tests fail under load: their database is gone

Size: S. Kind: small fix.

## Problem

Under heavy load, `lib/oversight/errors-seen.server.test.ts` fails its "errors from browsers" suite, not a test in it, with `database "test_…" does not exist`. It passes when run alone. Something is probably still writing after the suite's database is dropped. `keepProblem()` starts its `keep()` without awaiting it, holding it open only within a request, so a problem reported during a test, such as an email that fails to send, can outlive the test.

## Fix

Reproduce it under load (a busy machine, or several runs of the file at once), find the write that outlives the suite, and have the test wait for it.

## Hits

- 2026-12-09 (x2): failed in two `npm test` runs in a row at a load of 70 on 14 cores, alongside timeouts in other files

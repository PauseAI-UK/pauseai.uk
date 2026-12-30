# A storyboard flow stalls for minutes under load

Size: S. Kind: small fix.

## Problem

In a review on a loaded machine, a flow can stall until its whole time limit has gone, then fail on the step it had reached, while the same flow on the other viewport, and alone afterwards, takes under a minute. `gallery: staff-mailings-events` on the phone ran 4.2 minutes, its limit, and failed at its 51st frame, `MailingFor`, with "Target page, context or browser has been closed". The desktop run of it in the same review took 39 seconds, and a run of it alone took 49. The load was between 25 and 35 on 14 cores. The review then lists every frame after the stall as gone, which looks like a change.

Which step took the time isn't known: the trace of the failed run is overwritten by the next run of the same flow.

## Fix

Keep a failed flow's trace where the next run doesn't overwrite it, and read it the next time this happens, for the step that waited. Then make that step wait for what it needs, as the waits in `tests/storyboard/settle.ts` do.

## Hits

- 2026-12-15: `gallery: staff-mailings-events` stalled on the phone for 4.2 minutes in a review at a load of about 30; passed alone in 49 seconds, ~15 min
- 2026-12-30: "A template's words edited as a new one" (`broadcasts`) waited out its minute on the desktop, in a review with the unit tests running beside it. Its trace, copied by hand before another run could overwrite it, named the step: the flow began its change before the page was watching for the save. Fixed in `savedAfter()`, ~20 min

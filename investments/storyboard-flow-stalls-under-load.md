# A gallery flow stalled for minutes, once

Size: S. Kind: small fix.

## Problem

`gallery: staff-mailings-events` on the phone once ran 4.2 minutes, its limit, and failed at its 51st frame, `MailingFor`, with "Target page, context or browser has been closed". The desktop run of it in the same review took 39 seconds. The review then lists every frame after the stall as gone, which looks like a change.

Something hung, rather than ran slowly: the flow takes about 40 seconds whatever the load, and 14 more runs of it on the phone, seven at a time at a load of 40 on 14 cores, each took 38 to 46. Which step hung isn't known, as the trace had gone by the time anyone looked.

## Fix

The next time a flow stalls, the run's output names its longest steps, and its trace is kept in `test-results/storyboard-traces/`. Make the step it names wait for what it needs, as the waits in `tests/storyboard/settle.ts` do. The first places to look are the waits in `tests/storyboard/frame.ts` with no limit of their own: those for an animation frame, which Chromium can hold back in a page it takes to be in the background, and those for an image to load.

## Hits

- 2026-12-15: `gallery: staff-mailings-events` stalled on the phone for 4.2 minutes in a review at a load of about 30; passed alone in 49 seconds, ~15 min

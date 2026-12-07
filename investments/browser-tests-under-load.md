# Browser tests can't reach their server while the storyboard runs

Size: S. Kind: small fix.

## Problem

In `npm run gate`, `npm test` runs beside the storyboard. On a busy machine the browser project fails a file with `Failed to run the test …browser.test.tsx. Caused by: Error: Cannot connect to the server in 60 seconds`, though every test passes when the group is run again with `--only test`. The gate holds the storyboard back on a machine with few cores or already busy, but the load the storyboard itself makes once started isn't counted.

## Fix

Find what starts Vitest's browser server, and either give it longer to connect under load or have the gate start the storyboard only once the browser project has its server. Check by running the whole gate twice on a 14-core machine.

## Hits

- 2026-12-07: `Breadcrumb.browser.test.tsx` couldn't connect during a gate whose storyboard ran 754 flows, load about 20 on 14 cores; passed with `--only test`, ~5 min

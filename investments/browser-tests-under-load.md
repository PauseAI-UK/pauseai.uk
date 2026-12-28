# Browser tests can't reach their server while the storyboard runs

Size: M. Kind: small fix.

## Problem

In `npm run gate`, `npm test` runs beside the storyboard. Rarely, the browser project fails a file with `Failed to run the test …browser.test.tsx. Caused by: Error: Cannot connect to the server in 60 seconds`, though every test passes when the group is run again with `--only test`. The error comes from the file's frame: each opens a WebSocket to Vitest's server, and gives up if it hasn't opened in 60 seconds, fixed in Vitest's browser client (`connectTimeout` in `@vitest/browser/dist/client.js`).

It's not that load slows the connection. In 34 runs of the browser project beside every desktop flow, on a 14-core machine with the load between 10 and 45, every frame's WebSocket opened within about half a second, and Vitest's server never stalled for more than half a second. Once, a frame's never opened at all. So when it happens it's all or nothing: the frame's connection never starts, or Chromium never completes it.

## Fix

Catch it with a frame reporting when its connection starts, closes or is still connecting after ten seconds (fetching a small local collector from a patched `client.js`), and Chromium's network log (`--log-net-log` in the browser project's launch options). At about one run in 34, that's an hour or more of runs for one catch, so wait until it costs time again.

## Hits

- 2026-12-07: `Breadcrumb.browser.test.tsx` couldn't connect during a gate whose storyboard ran 754 flows, load about 20 on 14 cores; passed with `--only test`, ~5 min
- 2026-12-08: reproduced once in 34 runs of the browser project beside every desktop flow; no connection was slow in the others, ~2 hours
- 2026-12-28: in one gate run, `ShareCard.browser.test.tsx` (the app row's fade) and `FreezeWhere.browser.test.tsx` (a lozenge's blue, read partway through its change) failed, and both passed alone, ~5 min

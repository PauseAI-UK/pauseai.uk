# Browser tests can't reach their server while the storyboard runs

Size: M. Kind: small fix.

## Problem

In `npm run gate`, `npm test` runs beside the storyboard. Now and then the browser project fails a file with `Failed to run the test …browser.test.tsx. Caused by: Error: Cannot connect to the server in 60 seconds`, though every test passes when the group is run again with `--only test`. The 60 seconds is fixed in Vitest's browser client (`connectTimeout` in `@vitest/browser/dist/client.js`), so it can't be given longer.

It reproduces with `tmp/`'s kind of script: start every desktop flow against a fixture server already built, wait 20 seconds, then run `npx vitest run --project browser` beside them. In six such runs on a 14-core machine, one file failed (`DraftWriter.browser.test.tsx`), in the slowest run (88s against 63 to 71s). That run had the storyboard at `nice 10`, so the browser tests having the CPU first doesn't prevent it. Vite re-optimising its dependencies, which reloads the page, didn't happen in that run.

## Fix

Find what the file's frame waits on for its first minute. Run the reproduction with Vitest's browser logs (`DEBUG=vitest:browser*`) and Chromium's console for the failing frame, and see whether the frame loaded at all, whether its WebSocket was refused, or whether Vite was still transforming its imports. Then fix that, and check with ten runs of the reproduction. If nothing in Vitest or Vite can be changed, the gate can run the storyboard's flows only after `npm test`, letting its build run alongside: measure what that adds to the gate first.

## Hits

- 2026-12-07: `Breadcrumb.browser.test.tsx` couldn't connect during a gate whose storyboard ran 754 flows, load about 20 on 14 cores; passed with `--only test`, ~5 min
- 2026-12-08: reproduced once in six runs of the browser project beside every desktop flow, with the storyboard at `nice 10`; lowering its priority isn't the fix, ~1 hour

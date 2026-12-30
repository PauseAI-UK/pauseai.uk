# Tests that fail now and then on a loaded machine

Size: S. Kind: small fix.

## Problem

Each of these has failed once or twice, with nothing in the change to cause it, and passed when run again. The cause of none is known:

- **A browser test's frame can't reach Vitest's server**: "Cannot connect to the server in 60 seconds", in a gate with the storyboard running. In 34 runs beside every desktop flow, every other frame connected within half a second, so it isn't slowness: the connection never starts, or never completes.
- **The mailing editor's cursor test**, "quotes the line a cursor starts…" in `MailingEditor.browser.test.tsx`, read the cursor as elsewhere on all ten tries. `caretIn` now takes a second place as the start of the line, on a reading of the trace rather than a cause seen.
- **`BroadcastWriter.browser.test.tsx`** is stopped as stuck after five minutes, in gates at a load of 61 and of 103. Alone, on a busy machine, its tests take over a minute.
- **A test file's database** timed out in `useTestDatabase()`'s `beforeAll` on CI, "Hook timed out in 60000ms", and the file's next `describe` then found no database.

## Fix

Leave each until it fails again, but have it say more when it does:

- the frame: when its connection starts, closes or is still connecting after ten seconds, from a patched `client.js` (`connectTimeout` in `@vitest/browser`), with Chromium's `--log-net-log`;
- the cursor: the selection's node and offset on each try;
- the database: the time `copyDatabase()` and the first query each took, and Postgres's `pg_stat_activity` past ten seconds, as a copy waits for every other connection to the template to close.

## Hits

- 2026-12-07: `Breadcrumb.browser.test.tsx` couldn't connect during a gate whose storyboard ran 754 flows, load about 20 on 14 cores; passed with `--only test`, ~5 min
- 2026-12-08: reproduced once in 34 runs of the browser project beside every desktop flow; no connection was slow in the others, ~2 hours
- 2026-12-17: failed once in a full gate beside the storyboard, passed in five runs alone and four at once, ~20 min
- 2026-12-09: `lib/oversight/errors-seen.server.test.ts` timed out in its second `describe`'s hook on CI, on a PR changing only broadcast copy; once in the last 40 CI runs, ~10 min
- 2026-12-30: a gate with the load at 103 on 14 cores: `providers.test.ts` and `stored-filters.server.test.ts` went past their time limits, and `BroadcastWriter.browser.test.tsx` never finished; the same tests passed in the gate before it, ~15 min
- 2026-12-30: at a load of 61 on 14 cores, a gate run failed four node tests that run Oxlint or read every doc, and stopped `BroadcastWriter.browser.test.tsx` as stuck after 5 minutes. All passed on their own, so the gate had to be run again, ~10 min

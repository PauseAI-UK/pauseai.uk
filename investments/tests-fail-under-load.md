# Tests that fail now and then on a loaded machine

Size: S. Kind: small fix.

## Problem

Each of these has failed once or twice, with nothing in the change to cause it, and passed when run again.

**Too near its time limit.** A Vitest test without a database has five seconds unless it says otherwise. Some take one or two on a quiet machine, and pass their limit when several checkouts run checks at once. A test that times out also leaves the lines it covers listed as not run. These are left without a limit that fits:

- `pausecon.browser.test.tsx`, "shows the bar after a jump straight past the opening", whose poll gave up after 5s waiting for an IntersectionObserver;
- `scripts/fresh-database.test.ts`, whose test of the fake data takes about 13s beside other tests on a quiet machine, with a limit of 30s;
- `tests/checks/outside-bindings.test.ts`, "refuses reading an answer's JSON past its shape…", which takes over 6s beside the other checks and sets no limit, where the other slow checks set 60s.

**Cause not known:**

- **A browser test's frame can't reach Vitest's server**: "Cannot connect to the server in 60 seconds", in a gate with the storyboard running. In 34 runs beside every desktop flow, every other frame connected within half a second, so it isn't slowness: the connection never starts, or never completes.
- **The mailing editor's cursor test**, "quotes the line a cursor starts…" in `MailingEditor.browser.test.tsx`, read the cursor as elsewhere on all ten tries. `caretIn` now takes a second place as the start of the line, on a reading of the trace rather than a cause seen.
- **A test file's database** timed out in `useTestDatabase()`'s `beforeAll` on CI, "Hook timed out in 60000ms", and the file's next `describe` then found no database.

## Fix

Give each of the first group a limit that fits what it does, or make it quicker. `vitest --reporter=verbose` prints each test's time. A limit that scales with the machine's load would hide a test that has become slow.

Leave each of the others until it fails again, but have it say more when it does:

- the frame: when its connection starts, closes or is still connecting after ten seconds, from a patched `client.js` (`connectTimeout` in `@vitest/browser`), with Chromium's `--log-net-log`;
- the cursor: the selection's node and offset on each try;
- the database: the time `copyDatabase()` and the first query each took, and Postgres's `pg_stat_activity` past ten seconds, as a copy waits for every other connection to the template to close.

## Hits

- 2026-12-30: `outside-bindings.test.ts` timed out at 5s in a run of little but `tests/checks/`, with other checkouts at work on the machine, ~2 min
- 2026-12-15: `scripts/fresh-database.test.ts` and `tests/checks/feature-imports.test.ts` timed out in one `npm run test:changed` while another checkout worked, and passed in the next, ~5 min
- 2026-12-15: `pausecon.browser.test.tsx` failed `npm run gate -- --only test` at a load of about 44, waiting on an IntersectionObserver; passed three times alone, ~5 min
- 2026-12-07: `Breadcrumb.browser.test.tsx` couldn't connect during a gate whose storyboard ran 754 flows, load about 20 on 14 cores; passed with `--only test`, ~5 min
- 2026-12-08: reproduced once in 34 runs of the browser project beside every desktop flow; no connection was slow in the others, ~2 hours
- 2026-12-17: failed once in a full gate beside the storyboard, passed in five runs alone and four at once, ~20 min
- 2026-12-09: `lib/oversight/errors-seen.server.test.ts` timed out in its second `describe`'s hook on CI, on a PR changing only broadcast copy; once in the last 40 CI runs, ~10 min

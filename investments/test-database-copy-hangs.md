# A test file's database can take longer than its hook allows

Size: S. Kind: small fix.

## Problem

On CI, a test file's `useTestDatabase()` (`tests/database.ts`) can time out in its `beforeAll`, which copies the template database and lists its tables: "Hook timed out in 60000ms". The file's next `describe` then fails with `database "test_…" does not exist`, as its own copy never finished either. The rest of the file's tests are skipped, and the run fails, though nothing in the change touches that file. It hasn't been seen locally.

## Fix

Find which step stalls: time `copyDatabase()` and the first query separately in the hook, and log Postgres's `pg_stat_activity` when it passes ten seconds, as a copy waits for every other connection to the template to close. Then fix that, rather than raising the hook's limit.

## Hits

- 2026-12-09: `lib/oversight/errors-seen.server.test.ts` timed out in its second `describe`'s hook on CI, on a PR changing only broadcast copy; once in the last 40 CI runs, ~10 min

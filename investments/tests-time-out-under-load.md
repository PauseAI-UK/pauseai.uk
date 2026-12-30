# Tests near their time limit fail when the machine is loaded

Size: S. Kind: small fix.

## Problem

A Vitest test without a database has five seconds unless it says otherwise. A few take one or two of those on a quiet machine, and pass their limit when several checkouts run checks at once, with the load at several times the cores. They pass in the next run, so the failure says nothing of the change, and hides the coverage of the files they cover: `npm run test:changed` then lists lines of a file as not run that the timed-out test runs. (A test with its own database has a limit that fits the jobs it runs, `DATABASE_TEST` in `tests/database.ts`.)

Seen so, each once, with the load between 40 and 90 on 14 cores:

- `app/(sites)/pauseai-uk/(march)/pausecon-uk-2027/_components/pausecon.browser.test.tsx`, "shows the bar after a jump straight past the opening", whose poll gave up after 5s waiting for the bar's IntersectionObserver to say the opening had scrolled past;
- `scripts/fresh-database.test.ts` and `tests/checks/feature-imports.test.ts`, at the default 5s;
- `lib/supporters/form-entries.server.test.ts`, the test of migration 0044, at its own 30s (`MAKES_DATABASES`).

## Fix

Find which tests take over a second alone (`vitest --reporter=verbose` prints each one's time), and for each either make it quicker or give it a limit that fits what it does, as `tests/checks/caught-errors.test.ts` does for the test that parses every file. A limit for the whole run that scales with the machine's load would hide a test that has become slow.

## Hits

- 2026-12-15: `scripts/fresh-database.test.ts` and `tests/checks/feature-imports.test.ts` timed out in one `npm run test:changed` while another checkout worked, and passed in the next, ~5 min
- 2026-12-15: `pausecon.browser.test.tsx` failed `npm run gate -- --only test` at a load of about 44, waiting on an IntersectionObserver; passed three times alone, ~5 min
- 2026-12-30: at a load of 61 on 14 cores, a gate run failed four node tests that run Oxlint or read every doc, and stopped `BroadcastWriter.browser.test.tsx` as stuck after 5 minutes. All passed on their own, so the gate had to be run again, ~10 min.

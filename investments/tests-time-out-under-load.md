# Tests near their time limit fail when the machine is loaded

Size: S. Kind: small fix.

## Problem

A Vitest test has five seconds unless it says otherwise. A few take one or two of those on a quiet machine, and pass their limit when several checkouts run checks at once, with the load at several times the cores. They pass in the next run, so the failure says nothing of the change, and hides the coverage of the files they cover: `npm run test:changed` then lists lines of a file as not run that the timed-out test runs.

Seen so, each once, with the load between 40 and 90 on 14 cores (the broadcast sending tests have a file of their own, `investments/sending-tests-under-load.md`):

- `lib/supporters/form-entries.server.test.ts`, the test of migration 0044, at its own 30s;
- `app/(staff)/staff/_components/mailings/MailingEditor.browser.test.tsx`, "quotes the line a cursor starts", whose matcher gave up waiting;
- `app/(sites)/pauseai-uk/(march)/pausecon-uk-2027/_components/pausecon.browser.test.tsx`, "shows the bar after a jump straight past the opening", whose poll gave up after 5s waiting for the bar's IntersectionObserver to say the opening had scrolled past;
- `lib/supporters/records.server.test.ts`, "gives the views each supporter's name, emails, contact details, activity and opt-outs in their history", at the default 5s, after which the file's next two tests failed on what it left behind.

## Fix

Find which tests take over a second alone (`vitest --reporter=verbose` prints each one's time), and for each either make it quicker or give it a limit that fits what it does, as `tests/checks/caught-errors.test.ts` does for the test that parses every file. A limit for the whole run that scales with the machine's load would hide a test that has become slow.

## Hits

- 2026-12-15: three tests timed out across two runs of `npm run test:changed` while other checkouts ran their gates, ~10 min
- 2026-12-15: `lib/supporters/records.server.test.ts` timed out in a later `npm run test:changed` at a load of about 40, failing the run; passed alone, ~5 min
- 2026-12-15: `scripts/fresh-database.test.ts`, `lib/supporters/form-entries.server.test.ts` and `tests/checks/feature-imports.test.ts` timed out in one `npm run test:changed` while another checkout worked, and passed in the next, ~5 min
- 2026-12-15: `pausecon.browser.test.tsx` failed `npm run gate -- --only test` at a load of about 44, waiting on an IntersectionObserver; passed three times alone, ~5 min
- 2026-12-15: four database tests (broadcast pages, sending, erasure) timed out at 5s in `npm run gate -- --only test` at a load of about 38; all passed alone, ~10 min
- 2026-12-15: `MailingEditor.browser.test.tsx`'s "quotes the line a cursor starts" failed again in `npm run test:changed` on a branch that never touched the editor, while four other checkouts ran tests, ~5 min

# Fixture data: what's left of rows a job makes coming from the job

Size: M. Kind: architecture.

## Problem

A test's copy of what a job writes drifts from the job, so a flow shows staff a state production never reaches (`docs/testing.md`, "Rows a job writes"). `tests/checks/job-rows.test.ts` stops flows inserting rows into the tables it lists, and Vitest tests inserting Luma people and guests. But it doesn't cover everything a test still writes in a job's place:

- **Politicians.** Flows insert into `notable_people` and `politicians` themselves, and update `notable_people`, about 14 times. In production, the Airtable and Parliament syncs write them, working out party, seat, whether someone is in office, and matching across sources. Neither table is in `JOB_TABLES`.
- **UPDATEs and DELETEs.** The check reads only INSERTs and builders. About 10 in flows and 18 in Vitest (on Luma people and guests) still stand in for a job's work. One is "skips a copy whose consent ended" in `lib/broadcasts/sending.server.test.ts`. It clears a calendar follow by hand, skipping the opt-out the Luma import's contacts pass would record. Those that only move a time, standing for time passing a flow's fixed clock can't, are fine.
- **Staff actions copied by hand.** A helper that writes what a staff action writes can leave out what the action works out. `addMailing` in `tests/storyboard/mailings.spec.ts` left out the merge values scheduling writes, so a letter the site sent showed "Text not available, as sent from Airtable". Other helpers may do the same, such as `addDueText` in `broadcasts.spec.ts`.
- **The list is hand-made.** `JOB_TABLES` names the tables jobs write, and nothing checks it against the jobs' code, which is how the politician tables were missed.

## Fix

1. Add `notable_people` and `politicians` to `JOB_TABLES`, and give flows their politicians through the syncs' fakes, keeping as exceptions only what no sync reaches in a flow's time.
2. Have the check read UPDATE and DELETE too, allowing those that set only a job's timing columns, such as `guests_synced_at` or a mailing's `due_at`. Replace the rest with the job run on a changed fake: `importFromLumaLater` without someone's contact, for one who left the calendar. A colleague's action meanwhile can run as a second staff member, or be listed as an exception.
3. Make helpers that copy a staff action call that action's own server function instead, as each is next touched.
4. Work `JOB_TABLES` out from the jobs' code, or have each job's module declare the tables it writes, so a new one is covered as it's written.

## Hits

- 2026-12-07: after the job-rows check was added, the politician tables turned out to be missing from it, and UPDATEs out of its reach. Found by reading the flows' SQL, ~15 min

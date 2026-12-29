# A change to notification emails reaches most flows

Size: M. Kind: architecture.

## Problem

A change to how a notification's email is worded reaches most of the storyboard, though only the flows that picture an email show it. `lib/email/notify.server.ts` reaches about 348 of 500 sampled flows, and `lib/email/copy.ts` about 363.

Most of that is code the flows really run. About 150 flows call `importLuma` or `importPoliticians`, or another import's route, to set up their data, as a flow's rows come from the job that writes them (`docs/testing.md`, "Rows a job writes"). Each import can open a "job failed" or "problems" notification, and `notify()` sends its email there and then, so the import runs the sending and the email's words. Each kind's lookup is in its own module, so an import no longer brings the others' lookups.

## Fix

What's left would change how a notification's email is sent: if `notify()` only kept the row, and the email were sent by the sweep or a step of its own, an import's route would no longer run the email's code, and its words would reach only the flows that send one. That is a change to when staff are emailed, so it needs a plan first. `npm run reach -- --doors lib/email/notify.server.ts` shows each way in.

## Hits

- 2026-12-02: a one-line footer on every notification email reached 603 of 846 flows, through `lib/email/copy.ts` (303 of 422) and `lib/email/notify.server.ts` (288 of 422)
- 2026-12-07: measured with `npm run reach -- --doors`: the cron imports, not the sidebar, bring most flows in, ~20 min
- 2026-12-15: an organisation whose only frequent job is the Luma import has its notifications swept nightly, by the tidying, as sweeping from the import would bring every kind's code into the 118 flows that run its route, ~30 min to measure and choose

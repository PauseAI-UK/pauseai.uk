# A change to notification emails reaches most flows

Size: M. Kind: architecture.

## Problem

A change to how a notification's email is worded reaches most of the storyboard, though only the flows that picture an email show it. `lib/email/notify.server.ts` reaches 308 of 445 desktop flows, `lib/email/copy.ts` 323 and `lib/email/notification-lookups.server.ts` 286.

Most of that isn't the sidebar. Of the 308, only 52 reach `notify.server.ts` through staff pages alone, and of the copy's 323, only 14. The rest come in through routes that really do open notifications, and the biggest of those are the cron imports (`import-luma` 86 flows, each parliament's import 73): about 150 flows call `importLuma` or `importPoliticians` to set up their data, and each import can open a "job failed" or "import held" notification, so it imports the sending and every kind's words. Splitting the sidebar's reads from the sending, as this file once said, would take at most 52 flows off a change to the email.

## Fix

Narrow what the imports' code reaches, not whether flows run it: a flow's rows come from the job that writes them (`docs/testing.md`, "Rows a job writes"), so the imports stay in their set-up. An import opens only a few kinds of notification ("job failed", "import held"), yet importing `notify.server.ts` brings every kind's definition and words. Split it so a job imports only the kinds it opens, and the sidebar only the reading of them. `npm run reach -- --doors lib/email/notify.server.ts` shows each way in, and how many flows come by it.

## Hits

- 2026-12-02: a one-line footer on every notification email reached 603 of 846 flows, through `lib/email/copy.ts` (303 of 422) and `lib/email/notify.server.ts` (288 of 422)
- 2026-12-03: one line in the Luma event lookup reached 267 of 427 flows, through `lib/email/notification-lookups.server.ts`; the tag notification's own file reaches 121
- 2026-12-04: deciding beds reached 335 of 889 flows, through the conference notification's kind and words: `lib/conferences/copy.ts` and `lib/conferences/waiting.ts` reach 92 of 437 each, as every staff page's sidebar imports each kind's definition
- 2026-12-07: measured with `npm run reach -- --doors`: the cron imports, not the sidebar, bring most flows in, ~20 min
- 2026-12-15: an organisation whose only frequent job is the Luma import has its notifications swept nightly, by the tidying, as sweeping from the import would bring every kind's code into the 118 flows that run its route, ~30 min to measure and choose

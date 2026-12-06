# A change to notification emails reaches most flows

Size: S. Kind: architecture.

## Problem

A change to how a notification's email is worded reaches most of the storyboard, though only the flows that picture an email show it. `lib/email/notify.server.ts` holds both the email (`emailOf()`, `send()`) and what every staff page's sidebar counts (`waitingByPage()`), so it reaches every flow with a staff page. `lib/email/copy.ts` holds the words of every email the site sends, so it reaches nearly as many. `lib/email/notification-lookups.server.ts` holds every kind's lookup in one file, so a change to one kind's lookup reaches every kind's flows.

## Fix

Move the email's making and sending out of `notify.server.ts` into a module of its own, which `notify()` and `sweepNotifications()` call, so the sidebar's pages don't import it. Then see what `lib/email/copy.ts` still reaches, and split it by feature if it's the copy that pulls the rest in. Move each lookup in `notification-lookups.server.ts` into its kind's own file, as each has one kind using it.

## Hits

- 2026-12-02: a one-line footer on every notification email reached 603 of 846 flows, through `lib/email/copy.ts` (303 of 422) and `lib/email/notify.server.ts` (288 of 422)
- 2026-12-03: one line in the Luma event lookup reached 267 of 427 flows, through `lib/email/notification-lookups.server.ts`; the tag notification's own file reaches 121
- 2026-12-04: deciding beds reached 335 of 889 flows, through the conference notification's kind and words: `lib/conferences/copy.ts` and `lib/conferences/waiting.ts` reach 92 of 437 each, as every staff page's sidebar imports each kind's definition

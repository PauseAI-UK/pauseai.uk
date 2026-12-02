# A change to notification emails reaches most flows

Size: S. Kind: architecture.

## Problem

A change to how a notification's email is worded reaches most of the storyboard, though only the flows that picture an email show it. `lib/email/notify.server.ts` holds both the email (`emailOf()`, `send()`) and what every staff page's sidebar counts (`waitingByPage()`), so it reaches every flow with a staff page. `lib/email/copy.ts` holds the words of every email the site sends, so it reaches nearly as many.

## Fix

Move the email's making and sending out of `notify.server.ts` into a module of its own, which `notify()` and `sweepNotifications()` call, so the sidebar's pages don't import it. Then see what `lib/email/copy.ts` still reaches, and split it by feature if it's the copy that pulls the rest in.

## Hits

- 2026-12-02: a one-line footer on every notification email reached 603 of 846 flows, through `lib/email/copy.ts` (303 of 422) and `lib/email/notify.server.ts` (288 of 422)

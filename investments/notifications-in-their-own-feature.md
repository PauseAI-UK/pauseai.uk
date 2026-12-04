# Notifications and watching live in the email feature

Size: M. Kind: architecture.

## Problem

Notifications and watching are their own thing, but their code and words are in the email feature: `lib/email/notify.server.ts`, `lib/email/notification-kinds.ts`, `lib/email/notification-lookups.server.ts` and `lib/email/watchers.ts`, and on the staff pages `_components/email/NotificationStrips.tsx`, `Watching.tsx` and `WatcherList.tsx`. Their words are in `_components/email/copy.ts`, beside blocked addresses and Gmail: each kind's line in a part's "i" on Your account, the categories, and the reasons for watching. Someone adding a kind doesn't think to look in a file called email copy for words that aren't in an email, and someone reading it can't tell which of its words a notification uses.

## Fix

Move notifications and watching into a feature of their own, `lib/notifications/` and `_components/notifications/`, with a `copy.ts` of their words, and list it in `FEATURES` in `eslint.config.mjs` with the features that open notifications using it. The email feature keeps sending, blocked addresses and Gmail, and a notification's email calls it to send.

## Hits

- 2026-12-04: the person reviewing PauseCon's copy found a new notification kind's line in the "i" and a new reason for watching in `_components/email/copy.ts`, and asked why they were in email copy

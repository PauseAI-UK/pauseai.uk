# Adding a notification kind is easy to get half right

Size: M. Kind: architecture.

## Problem

A new kind of notification is spread over a dozen places, and nothing checks most of them, so a kind can pass every test and still not show where staff look.

- What a notification can be about is written out six times in `lib/email/notify.server.ts`: the `About` union, `columns()`, `ABOUT`, the parameters of `ended()`, `SELECT_OPEN` and `OpenNotification`, as well as the `notifications_about_one` check and the `notifications_open` index in the database. A new thing to be about means editing each by hand, with numbered SQL parameters to shift.
- The kinds the sweep runs are a list kept by hand in `lib/jobs/sending.server.ts`. A kind missing from it is never ended or sent again, and no test says so.
- A kind in no category is allowed, so it's never listed in a part's "i" on Your account, and nobody on All for that part gets it. Only the one test that lists such kinds would notice, and the fix there is to edit the test.
- The seed data (`tests/fixtures/staff-data.sql`) needn't have one of each kind open, so the served site and the storyboard's spot checks can show no count in the sidebar for a new kind.

## Fix

1. Declare each thing a notification can be about once, as a table of its key, column and type, and make `About`, `columns()`, `ABOUT`, `ended()` and `SELECT_OPEN` from it. Have a test compare the table with the database's `notifications_about_one` check and `notifications_open` index.
2. Make the sweep's kinds a `Record<NotificationKindName, OpenKind>` that each feature adds to, so a kind with no `OpenKind` is a type error, and have `sendNotifications` sweep the record rather than a list.
3. Type `categories` so that only a kind whose page is `"me"` can have none.
4. Add a check that the seed data opens at least one notification of every kind.

## Hits

- 2026-12-04: adding conference-waiting took editing all six "about" places in notify.server.ts and the sweep list by hand; it was put in no category, so it was missing from Events' "i" and Only mine, and the seed had none open, so the served site showed no sidebar count. Two rounds of fixes after the person reviewing it looked, ~1 hour

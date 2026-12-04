# Adding a notification kind is easy to get half right

Size: S. Kind: architecture.

## Problem

A new kind of notification is spread over several places. The types now hold most of them: the sweep takes every kind by its name, a kind's categories can be empty only on your own account's page, and each page names the kinds whose strips show on it. Two places are still left to the person adding a kind.

- What a notification can be about is written out six times in `lib/email/notify.server.ts`: the `About` union, `columns()`, `ABOUT`, the parameters of `ended()`, `SELECT_OPEN` and `OpenNotification`, as well as the `notifications_about_one` check and the `notifications_open` index in the database. A new thing to be about means editing each by hand, with numbered SQL parameters to shift.
- The seed data (`tests/fixtures/staff-data.sql`) needn't have one of each kind open, so the served site and the storyboard's spot checks can show no count in the sidebar for a new kind.

## Fix

1. Declare each thing a notification can be about once, as a table of its key, column and type, and make `About`, `columns()`, `ABOUT`, `ended()` and `SELECT_OPEN` from it. Have a test compare the table with the database's `notifications_about_one` check and `notifications_open` index.
2. Add a check that the seed data opens at least one notification of every kind.

## Hits

- 2026-12-04: adding conference-waiting took editing all six "about" places in notify.server.ts by hand, and the seed had none open, so the served site showed no sidebar count. Part of two rounds of fixes after the person reviewing it looked, ~1 hour

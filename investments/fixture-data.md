# Fixture data: rows a job makes come from the job

Size: L. Kind: architecture.

## Problem

Tests make most rows with the builders (`tests/build.ts`), typed by the schema. But flows, tests and the seed (`tests/fixtures/staff-data.sql`) still write by hand the rows the site's jobs and webhooks write. A copy of what a job does drifts from it, so a flow can show a state production never reaches, and its frames show staff something they'll never see. A copy also skips what the job works out on the way, such as which supporter a record is, or which letter a reply answers.

| Rows | Written in production by | Written by hand in |
| --- | --- | --- |
| `luma_people`, `luma_guests` | the Luma import | `conference-steps.ts`, `events.spec.ts`, `signup-uploads.spec.ts`, many Vitest files |
| `letter_replies`, `broadcast_replies` | reading Gmail, which matches each reply to what it answers | `broadcasts.spec.ts`, `letters.spec.ts`, `mailings.spec.ts`, `politicians.spec.ts`, `staff-campaigns.spec.ts` |
| `email_sends` | sending, through Postmark | `broadcasts.spec.ts`, `mailings.spec.ts`, `replies.spec.ts` |
| `supporters`, `form_entries` | the forms, then linking | `broadcasts.spec.ts` (supporters in bulk, with no links), `replies.spec.ts`, `staff-campaigns.spec.ts` |
| `supporter_links` | linking (`linkSupporters`) | `tests/fixtures/staff-data.sql` |

These rows are made with the builders now, so they type-check, but they're still the test's idea of what the job does. `conference-steps.ts` writes Luma rows unlinked and relies on the flow's next form sign-up to link them, so its flows must add their places before their first sign-up. The fakes are partly there: Luma, Postmark and Google, with Gmail messages in `tests/fixtures/gmail/`. But the fake Luma (`lib/server/fixtures/fakes/luma.ts`) serves the same guests for every event, so a flow can't put its own guests through the import.

## Fix

1. Let a flow give the fakes its own data, keyed by its database as other fakes are: Luma guests for its events, and Gmail messages for its mailboxes.
2. Move flows' Luma rows, replies, sends and links onto the jobs' own routes (`importLuma` in `tests/storyboard/supporter-steps.ts`, reading Gmail, sending, linking), and the seed's links onto running the linking.
3. Keep a builder or hand-written row only for state no job reaches in a flow's time, such as thousands of supporters for a count, with a comment saying why.

Frames change wherever a hand-made state was wrong, and each is looked at.

The seed stays SQL: most of its rows select the rows they belong to, which the builders can only wrap as SQL, and it fails loudly on a changed column, as every storyboard run loads it.

## Hits

- 2026-12-07: a conference flow showed someone who registered on Luma alone with no supporter, as its helper linked only form sign-ups; production's import links everyone. Found by reading a frame, ~20 min

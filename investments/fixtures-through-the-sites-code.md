# Fixtures go through the site's own code

Size: L. Kind: architecture.

## Problem

The storyboard's flows and the fixture seed write by hand the rows the site's jobs and webhooks would write. A hand-written copy of what a job does drifts from the job, so a flow can show a state production never reaches, and its frames show staff something they'll never see. A copy also skips what the job works out on the way, such as which supporter a record is, or which letter a reply answers.

Where flows and the seed do it:

| Rows | Written in production by | Written by hand in |
| --- | --- | --- |
| `luma_people`, `luma_guests` | the Luma import | `conference-steps.ts`, `events.spec.ts`, `signup-uploads.spec.ts` |
| `letter_replies`, `broadcast_replies` | reading Gmail, which matches each reply to what it answers | `broadcasts.spec.ts`, `letters.spec.ts`, `mailings.spec.ts`, `politicians.spec.ts`, `staff-campaigns.spec.ts` |
| `email_sends` | sending, through Postmark | `broadcasts.spec.ts`, `mailings.spec.ts`, `replies.spec.ts` |
| `supporters`, `form_entries` | the forms, then linking | `broadcasts.spec.ts` (supporters in bulk, with no links), `replies.spec.ts`, `staff-campaigns.spec.ts` |
| `supporter_links` | linking (`linkSupporters`) | `tests/fixtures/staff-data.sql` |

`conference-steps.ts` writes Luma rows unlinked and relies on the flow's next form sign-up to link them, so its flows must add their places before their first sign-up.

The fakes are partly there: Luma, Postmark and Google, with Gmail messages in `tests/fixtures/gmail/`. But the fake Luma (`lib/server/fixtures/fakes/luma.ts`) serves the same guests for every event, so a flow can't put its own guests through the import.

## Fix

1. Let a flow give the fakes its own data, keyed by the flow's database as other fakes are: Luma guests for its events, and Gmail messages for its mailboxes. Its rows then come in through the jobs' own routes, such as `importLuma` in `tests/storyboard/supporter-steps.ts`.
2. Move flows onto that as they're touched, starting with `conference-steps.ts`, then the replies.
3. Make a flow's sends by sending, through the fake Postmark, where it can in a flow's time.
4. Make the seed's supporters and links by running the linking over its records, rather than writing `supporter_links`.

Hand-written rows stay only for state no code path reaches in a flow's time, such as thousands of supporters for a count, or rows older than the code that writes them. A comment says why.

This sits beside "Builders for test data" (`test-data-builders.md`): builders give a row valid columns, and this makes sure the rows together are a state the site can reach.

## Hits

- 2026-12-07: a conference flow showed someone who registered on Luma alone with no supporter, as its helper linked only form sign-ups; production's import links everyone. Found by reading a frame, ~20 min

# Fixture data

Size: L. Kind: architecture.

## Problem

Tests and the storyboard make their rows by hand, which costs us two ways.

**Every copy has to change with the schema.** Rows are written out in full in:

- over 300 `INSERT INTO` statements in about 60 Vitest files;
- about 60 more in the storyboard's specs;
- `INSERT INTO letters` in about 20 files;
- some files' own helpers;
- `tests/fixtures/staff-data.sql` (about 1,300 lines, changed in 70 commits);
- the `*.examples.ts` files;
- the builders in `tests/database.ts` (`addTestPolitician`, `addTestLetter`).

So a renamed or new column means editing every one of them.

**Rows a job would write drift from the job.** Flows and the seed write by hand the rows the site's jobs and webhooks write. A copy of what a job does drifts from it, so a flow can show a state production never reaches, and its frames show staff something they'll never see. A copy also skips what the job works out on the way, such as which supporter a record is, or which letter a reply answers.

| Rows | Written in production by | Written by hand in |
| --- | --- | --- |
| `luma_people`, `luma_guests` | the Luma import | `conference-steps.ts`, `events.spec.ts`, `signup-uploads.spec.ts` |
| `letter_replies`, `broadcast_replies` | reading Gmail, which matches each reply to what it answers | `broadcasts.spec.ts`, `letters.spec.ts`, `mailings.spec.ts`, `politicians.spec.ts`, `staff-campaigns.spec.ts` |
| `email_sends` | sending, through Postmark | `broadcasts.spec.ts`, `mailings.spec.ts`, `replies.spec.ts` |
| `supporters`, `form_entries` | the forms, then linking | `broadcasts.spec.ts` (supporters in bulk, with no links), `replies.spec.ts`, `staff-campaigns.spec.ts` |
| `supporter_links` | linking (`linkSupporters`) | `tests/fixtures/staff-data.sql` |

`conference-steps.ts` writes Luma rows unlinked and relies on the flow's next form sign-up to link them, so its flows must add their places before their first sign-up. The fakes are partly there: Luma, Postmark and Google, with Gmail messages in `tests/fixtures/gmail/`. But the fake Luma (`lib/server/fixtures/fakes/luma.ts`) serves the same guests for every event, so a flow can't put its own guests through the import.

## Fix

One rule: a row a job makes comes from the job; any other row comes from a builder. In two pull requests:

1. **Builders.** A typed builder module, `tests/build.ts`, with `build.letter({...})`, `build.supporter(...)` and the rest, giving valid defaults for every column, each taking a database so the storyboard can use them too. Every hand-written row converts to them, the job-made ones too for now, and `staff-data.sql` is made from them. Nothing a page shows changes, so the storyboard's frames stay the same, which is the check that it's right.
2. **Jobs make their rows.** The fakes give each flow its own data, keyed by its database as other fakes are: Luma guests for its events, Gmail messages for its mailboxes. Flows' Luma rows, replies, sends and links then come through the jobs' own routes (`importLuma` in `tests/storyboard/supporter-steps.ts`, reading Gmail, sending, linking), and the seed's links from running the linking. The builders for those rows go, but for state no job reaches in a flow's time, such as thousands of supporters for a count, which keeps a comment saying why. Frames change wherever a hand-made state was wrong, and each is looked at.

## Hits

- 2026-10-28: renaming the letter tables (68906753) touched 27 files
- 2026-12-07: a conference flow showed someone who registered on Luma alone with no supporter, as its helper linked only form sign-ups; production's import links everyone. Found by reading a frame, ~20 min

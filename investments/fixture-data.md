# Fixture data: rows a job makes come from the job

Size: M. Kind: architecture.

## Problem

Most flows now get the rows a job writes from the job: a flow puts its own events and guests on the fake Luma calendar (`importFromLuma` in `tests/storyboard/supporter-steps.ts`), and replies arrive in the fake Gmail's mailboxes, for any account, for the hourly read to keep (`deliverReply` in `gmail-steps.ts`). But some flows and tests still write such rows by hand, as the test's idea of the job, and a copy of a job drifts from it:

| Rows | Written in production by | Still written by hand in |
| --- | --- | --- |
| `broadcast_messages` and their events, for a sent broadcast | sending | `addSent` in `broadcasts.spec.ts`: each copy's address isn't its supporter's, and a text's copies have no WhatsApp message, so a reply to one is a row too |
| `one_off_messages`, `letter_replies` to PauseAI's emails | reading Gmail | `politicians.spec.ts` (a politician's correspondence, a one-off thread), `permissions.spec.ts` |
| `luma_people`, `luma_guests` | the Luma import | many Vitest files, which can use the fake's flow calendar (`lib/server/fixtures/flow-luma.ts`) through `importLuma` |

The fake Luma doesn't keep the guests a form asks it to add, so a flow that imports after a sign-up doesn't see them as guests.

## Fix

1. Send `addSent`'s broadcasts through the sending job, and their texts' replies through WhatsApp's webhook.
2. Deliver the one-off threads' and correspondence's replies to the mailboxes they came to, and read them.
3. Have the fake Luma keep the guests it's asked to add, for the flow that asked.
4. Move Vitest's Luma rows onto the import where the test isn't about a part-migrated database (those stay written out).

A row stays hand-made only for state no job reaches in a flow's time, such as thousands of sends for a daily limit, with a comment saying why.

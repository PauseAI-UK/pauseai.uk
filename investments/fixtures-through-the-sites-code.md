# Fixtures go through the site's own code

Size: M. Kind: architecture.

## Problem

The storyboard's flows and the fixture seed write by hand the rows a job would write: Luma's users and guests, and the supporter links the imports make. A hand-written copy of what a job does drifts from the job, so a flow can show a state production never reaches, and the frames show staff something they'll never see.

- `tests/fixtures/staff-data.sql` writes its own `supporter_links`, for Luma users, CiviCRM contacts and form entries.
- `tests/storyboard/events.spec.ts` and `signup-uploads.spec.ts` insert `luma_people` and `luma_guests` themselves. `conference-steps.ts` does too, and so relies on the next form sign-up's linking to link them.
- The fake Luma (`lib/server/fixtures/fakes/luma.ts`) serves the same guests for every event, so a flow can't put its own guests through the real import.

## Fix

1. Let a flow give the fake Luma its own guests for its own events, keyed by the flow's database as other fakes are, so its registrations come through the import's own route (`importLuma` in `tests/storyboard/supporter-steps.ts`), linking included.
2. Move the flows that insert Luma rows onto that, starting with `conference-steps.ts`.
3. Make the seed's supporters and links by running the linking (`linkSupporters`) over its records, rather than writing `supporter_links`.

Hand-written rows stay only for state no code path makes, such as rows older than the code that writes them. This sits beside "Builders for test data" (`test-data-builders.md`): builders give a row valid columns, and this makes sure the rows together are a state the site can reach.

## Hits

- 2026-12-07: a conference flow showed someone who registered on Luma alone with no supporter, as its helper linked only form sign-ups; production's import links everyone. Found by reading a frame, ~20 min

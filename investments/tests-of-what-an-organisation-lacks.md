# Tests lean on what March to Freeze AI hasn't got

Size: S. Kind: small fix.

## Problem

A test of what an organisation without a part sees often names a part March to Freeze AI hasn't got today. Its tidying job's page has no link to mailings (`ImportJob.browser.test.tsx`), and `hasPlace(ALLIANCE_ORGANISATION, "supporters/campaigns")` is false (`lib/organisations.test.ts`). Each such test breaks when March to Freeze AI gains that part, though nothing it tests has changed.

Two changes made on the same day, one adding such a test and one adding the part, each pass alone and fail once merged.

## Fix

A unit test of an organisation without a part uses one made for the test, as `tests/organisations.ts` makes one without Events, never the real one's parts as they stand. A flow needs a real address, so it keeps to a part the organisations plan never gives March to Freeze AI, such as Politicians.

## Hits

- 2026-12-15: giving March to Freeze AI the Audit log and Errors broke the unit tests of whose an error is, then a unit test and a flow story merged to main the same day, which failed CI after the local run had passed, ~30 min

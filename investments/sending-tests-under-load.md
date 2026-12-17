# Broadcast sending tests time out under a loaded machine

Size: S. Kind: small fix.

## Problem

`lib/broadcasts/sending.server.test.ts`'s "counts failures in a row only" adds 12 followers and sends a broadcast to each, about a second of database work when run alone. In a full `npm test` on a machine loaded by other sessions, it can pass Vitest's 5-second limit and fail with `Test timed out in 5000ms`. Nothing in it waits on a timer, so the time is all queries.

## Fix

Find which queries each send makes and how many it could share (the followers' setup, each copy's writes), so the test does less work rather than being given longer.

## Hits

- 2026-12-15: timed out in `npm run gate -- --only test` at a load of 43 on 14 cores; took about a second alone, ~10 min
- 2026-12-15: the same file's "checks each copy just before it goes" timed out in `npm run test:changed` at a load of about 60, which left `lib/broadcasts/sending.server.ts` listed as not covered; passed alone, ~5 min
- 2026-12-15: "counts failures in a row only" timed out in `npm run test:changed` on a branch that never touched sending, while four other checkouts ran tests, ~5 min
- 2026-12-17 (x2): "counts failures in a row only" and "sends to an address CiviCRM says it hasn't checked" timed out in two checkouts' `npm test` at once, at a load of about 45, ~10 min

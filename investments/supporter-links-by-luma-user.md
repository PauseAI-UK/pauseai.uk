# Supporter links looked up by Luma user, with no index

Size: S. Kind: small fix.

## Problem

`supporter_links` has no index on `luma_user_id`, though several queries join it on that column: the events list's hosts (`SELECT_EVENTS`, `lib/events/staff-events-list.server.ts`) and a handful of views in `schema.sql` that link Luma guests, hosts and contacts to supporters. Without one, each lookup reads the whole table. Run once per event, as the events list's hosts were, Postgres priced it at up to 5 million while a table's statistics lagged its rows, over CI's limit of 100,000, so `luma-import.server.test.ts` failed in a full run and passed alone. The events list now gathers its hosts once, which keeps it far under the limit, but every other join on the column still reads the whole table.

## Fix

A migration adding `CREATE INDEX supporter_links_luma_user ON supporter_links (luma_user_id) WHERE luma_user_id IS NOT NULL`, then `npm run query-costs -- --full-size lib/supporters lib/events` to check the views that join on it read the index.

## Hits

- 2026-12-02: `luma-import.server.test.ts` failed the gate on a query priced at 5 million, passing alone; ~20 min finding why

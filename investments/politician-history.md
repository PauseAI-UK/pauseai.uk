# A politician's history in a table of its own

Size: M. Kind: architecture.

## Problem

A politician's history is read out of `audit_log`'s JSON: who added and edited them, each status set, each address added, and each block of their address (`politicianHistory` in `lib/politicians/records.server.ts`, and the queries in `lib/politicians/aliases.server.ts`, `lib/politicians/imports.server.ts` and `lib/oversight/blocks.server.ts`). The audit log is a record of what staff did, not the place a page's data lives. So:

- the politician's page depends on the shape of each audit entry's `details`, and on the log-retention job keeping those entries (`POLITICIAN_HISTORY` in `lib/jobs/log-retention.server.ts`);
- finding one politician's entries needs an index on a value inside `details`. Under row-level security Postgres doesn't use an index on an expression such as `(details->>'politicianId')::bigint`, as the functions in it aren't leakproof. So `audit_log` has two columns generated from `details` as a stopgap, `politician_id` and `email_address`, each with an index. They hold nothing the JSON doesn't, and exist only so these queries can find their rows.

## Fix

Give politicians a history table, written in the same transaction as each change: the politician, what changed, who by and when, with a foreign key to the politician. The politician's page, their past emails, the note on an added address and the import's check for a salutation staff edited read that table. A block's history reads `email_problems` and `email_blocks`, with an unblock and its note kept there too.

Then drop `audit_log.politician_id` and `audit_log.email_address` with their indexes, and retention's exception for a politician's entries.

`investments/politician-addresses.md` is the same move for one part of this, their past addresses.

## Hits

- 2026-12-10: row-level security stopped the four expression indexes on `audit_log.details` from being used, so two generated columns were added to stand in for them

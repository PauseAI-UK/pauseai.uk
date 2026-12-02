# Lists that get slower with every row the site keeps

Size: L. Kind: architecture.

## Problem

On a database filled to about a year's size (`npm run query-costs -- --full-size`), four staff pages work out every row before they show a page of them, so they take longer with each broadcast, letter or audit entry the site keeps:

- **The broadcasts list** works out the state of every copy of every broadcast, from a dozen lookups each (`COPY_STATE`, `lib/broadcasts/pages.server.ts`): 1.6 s for 26 broadcasts of 20,000 copies each.
- **The supporters list filtered by a permission** works out every address's permissions from the `contact_permissions` view before it keeps those that match: up to 0.6 s for 77,000 supporters.
- **The all-letters page** builds every letter and one-off thread, then counts and sorts them, for a page of 100 (`listAllLetters`, `lib/letters/all-letters.server.ts`): 0.4 s for 41,000 letters, its count included.
- **The audit log's filter choices** read every entry for its distinct actors and actions: 0.2 s for 600,000 entries.

Each is a few milliseconds on today's data. None can be fixed by an index or a rewrite of its query alone: the work is in the rows themselves.

## Fix

Keep the rows the pages read, as `supporters_list` keeps the supporters' (`docs/code-structure.md`, "How fast a query has to be"). Each is a change to what the tables hold, so each gets a plan first (AGENTS.md, "A new data structure gets a plan first"):

- each broadcast's counts by state, or each copy's state, kept as its events arrive;
- each supporter's permissions kept in `supporters_list`, refreshed with it;
- the all-letters page's rows kept in a view of their own, as `supporters_list` is;
- the audit log's actors and actions read by an index on each, a step at a time, rather than from every entry.

Check each with `npm run query-costs -- --full-size` on the tests that run it.

## Hits

- 2026-12-02: found all four with the full-size run, ~20 min reading plans

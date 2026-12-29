# The kept supporters list, built more simply

Size: L. Kind: architecture.

## Problem

`supporters_list_all`, the materialised view behind the Supporters page, is built from a stack of views: `supporters_summary`, over `supporter_identity`, `supporter_activity`, `supporter_contact` and `supporter_place`, each over a view for every source (Luma, forms, CiviCRM). They join a supporter to their records by outside services' ids and by typed values: a Luma user's id, a CiviCRM contact's id, a postcode, a place's name.

A materialised view is rebuilt whole by the database's owner, whom row-level security doesn't limit, so the rebuild reads every organisation's rows at once. Each of those joins therefore has to say "and the same organisation" itself (`org_id`). One that doesn't counts another organisation's records on a supporter's row, and nothing fails. A test with one person in two organisations holds the joins there are, but every new join in the stack needs the same care, and a reader has to follow several layers of views to see that each has it.

The pages don't read the materialised view itself, which can't have a policy. They read `supporters_listed`, a view of the organisation's rows (`supporters_list`) and anyone new since the rebuild (`supporters_added()`).

## Fix

Keep the list in a way that row-level security covers, so no join has to name the organisation. One way is an ordinary table with the organisation's column and policy, rebuilt for one organisation at a time by the site's own role, which sees only that organisation's rows: the views under it then need no `org_id` in their joins. Its rebuild has to leave the page readable while it runs, as `REFRESH MATERIALIZED VIEW CONCURRENTLY` does today.

While there, see whether the stack of views can lose a layer. This changes what the tables hold, so it gets a plan first (AGENTS.md, "A new data structure gets a plan first").

## Hits

- 2026-12-10: adding organisations meant adding `org_id` to every join in the stack by hand, and a test to hold them

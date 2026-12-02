# Query plans checked before CI, and on a full-size database

Size: M. Kind: tools.

## Problem

`npm run query-costs` runs the node tests with `auto_explain` in their connections and lists the queries priced over JIT's threshold, which CI's Postgres compiles first, sometimes for seconds, so a test that runs one can time out in CI and pass here (`docs/code-structure.md`, "How fast a query has to be"). It has two gaps, and a check the same docs ask for has no tool at all:

- It runs only when someone thinks to, though it takes about as long as the node tests.
- It doesn't see the queries the storyboard's pages run, though those run on fresh databases too. The fixture server is reused between runs, and each flow's requests go to the flow's own database, so it would need a server of its own started with `PGOPTIONS`.
- A new list query is to be checked on a database filled to a year's size, with `EXPLAIN (ANALYZE)` on the query as the code builds it. The fill is `generate_series` written afresh each time, table by table, to satisfy every constraint. `auto_explain`, as `query-costs` loads it, already gives the query as the code builds it.

## Fix

1. Run `npm run query-costs` in CI, failing on any query over the threshold. That's a change to `.github/workflows/`, which a maintainer pushes (AGENTS.md, "A pull request's life").
2. A `--storyboard` option that starts a fixture server of its own with `auto_explain` in its connections, runs the flows, and lists what they ran over the threshold.
3. A `--full-size` option: one shared fill of the growing tables to a set size, then the named tests, printing each statement's plan and time with `log_analyze` on.

## Hits

- 2026-11-12: wrote a scratch test in `lib/server/` to fill a database and print the politicians list's plans, ~30 min; it found a plan that took four seconds

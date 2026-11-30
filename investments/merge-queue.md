# A merge queue

Size: S. Kind: operations.

## Problem

The main branch's ruleset requires the CI checks but not an up-to-date branch. Two PRs that each pass on their own can break main together, and Netlify deploys main without waiting for CI. Two that add the same migration number are one case: `scripts/migration-order.mjs` fails the second in CI only if its checks run again after the first has merged.

## Fix

Turn on a merge queue, with a `merge_group:` trigger in `ci.yml` (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue), or at least require branches to be up to date.

## Hits

- 2026-11-07: two branches took the same migration number (CI run 42421736068)
- 2026-11-30: #524 merged migration 0166 while #521, with 0165, was open and next to merge; #521 had to be closed and remade as #525 with 0167, ~30 min

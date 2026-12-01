# A merge queue

Size: S. Kind: operations.

## Problem

The main branch's ruleset requires the CI checks but not an up-to-date branch. Two PRs that each pass on their own can break main together, and Netlify deploys main without waiting for CI. Two PRs that each add a migration can't merge that way: they conflict in `netlify/database/migrations.txt`. Nothing stops any other pair.

So `npm run build`, which Netlify runs on every deploy, runs the typecheck, the node tests and both linters again before `next build`, to catch such a pair. That costs build minutes, and it's why `describeWithDatabase` skips its tests on Netlify.

## Fix

Turn on a merge queue, with a `merge_group:` trigger in `ci.yml` (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue), or at least require branches to be up to date. Then Netlify's build runs `next build` alone, and the tests' skip on Netlify goes. The trigger is a change to `.github/workflows/`, which a maintainer pushes (AGENTS.md, "A pull request's life").

## Hits

None yet.

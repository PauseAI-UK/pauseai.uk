# A preview behind main's migrations fails to deploy

Size: S. Kind: operations.

## Problem

A deploy preview's database branch starts as a copy of production's, with every migration production has applied. When main merges a migration, a PR branch that left main before it doesn't have the file. Its next preview deploy fails with `migration "0180_…" has been removed after being applied`, even if the PR touches no migration. It stays failed until the branch is rebased. Only the Netlify log says why, and agents can't read it (`deploy-preview-logs.md`), so the failure looks like the PR's own fault until someone pastes the log. `docs/development.md`, "Deploying", doesn't mention it.

## Fix

`scripts/migration-order.mjs` already warns when main has migrations the checkout lacks, but only as a warning, and never in CI, whose checkout is the branch merged into main. A branch that falls behind after its last push gets no warning at all. Make the pre-push hook refuse such a push, saying to rebase onto `origin/main`. CI can check the PR's head commit against main as well, so a PR that main overtakes shows a red check rather than only a failed preview. Then say in `docs/development.md`, beside "Each deploy preview has a database branch", that a preview starts from production's migrations.

## Hits

- 2026-12-02: a preview of a PR with no migration failed after main merged 0180; found from a pasted Netlify log, ~10 min

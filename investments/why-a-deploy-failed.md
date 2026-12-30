# Why a deploy failed, without its log

Size: S. Kind: tools.

## Problem

When a deploy preview fails, GitHub shows only "Deploy Preview failed" and a link to Netlify's log, which needs a Netlify login. Agents have none, so they guess, or ask someone with a login to paste the log. `npm run live` says that a deploy of main failed, and not why either.

The log can't be opened up: it stays private for security, and a Netlify token can't be made read-only (`docs/operations.md`, "Deploying").

## Fix

A script that checks a commit for the causes known so far and names the one that fits, or says none does: a branch that lacks one of main's migrations, a migration changed since it was applied, no database branch left for a preview, and a failure of the checks `npm run build` runs. Each time someone reads a log for a cause it didn't name, add that cause.

## Hits

- 2026-11-14: a preview of a branch that changes only the storyboard's code and docs failed in 12 seconds, with no log to read and nothing to guess from, ~10 min
- 2026-12-01: a preview of a branch that changes only tests, scripts and docs failed in 0 seconds, up to date with main, with no log to read, ~5 min
- 2026-12-01: a preview failed in a minute with no log to read; guessed it was a unit test the build runs, which the gate had just found, ~5 min
- 2026-12-02: a preview failed on a migration main had merged since the branch left it; the cause took a pasted log, ~10 min
- 2026-12-03: a preview failed with no log to read; guessed it was the thin-pages check the build's unit tests run, which CI's tests had just found, ~5 min
- 2026-12-08: a PR's first preview failed with no log to read, and its next push's passed with nothing changed that Netlify builds, ~10 min
- 2026-12-08: a preview of a branch that changes only tests, scripts and docs failed in 0 seconds, every CI check passing, with no log to read, ~5 min
- 2026-12-08: a preview of a branch with a migration failed in about a minute on every push while other PRs' previews passed, and the gate and tests passed locally; no log to read, ~10 min
- 2026-12-10: a preview's own page answered 401 to an agent, as previews sit behind Netlify's login, and its deploy log couldn't be read either, so the person pasted both, ~10 min

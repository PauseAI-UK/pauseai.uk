# A checkout that can't run its checks says so late

Size: S. Kind: tools.

## Problem

The gate can finish its fast checks before it finds that the checkout can't run the rest: Postgres's commands or Playwright's browsers are missing, or packages in `node_modules` have been emptied. Each then fails as something else, such as a module that can't be found. `npm run worktree` and `npm run serve` don't look for them either.

`scripts/packages-installed.mjs`, one of the fast checks, compares versions with npm's own record of what it installed, so it doesn't see a package whose files have gone. That has happened once, partway through a gate in a fresh worktree: `vitest` kept only `dist/` and `node_modules/`, and `sharp` only `node_modules/`. What emptied them isn't known. `npm ci` put them back.

## Fix

One check, run by `npm run worktree` and first in the gate, that lists everything missing at once, each with how to install it: Postgres's commands, Playwright's browsers, and any installed package without its `package.json`.

If packages are emptied again, the check says when, which narrows down what did it.

## Hits

- 2026-12-03: a fresh macOS worktree passed the fast checks, then tests and the storyboard could not start without Postgres; a separate browser run also found its browser executable missing.
- 2026-12-11: `npm test` and the storyboard failed in a new worktree on packages emptied mid-run, ~10 min

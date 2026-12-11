# A worktree's packages emptied during the gate

Size: S. Kind: tools.

## Problem

During a gate run in a fresh worktree, many packages in the worktree's `node_modules` were emptied at once, partway through `npm test`. `vitest` kept only `dist/` and `node_modules/`, and `sharp` only `node_modules/`, so `npm test` failed on a missing `vitest/suppress-warnings.cjs` and the storyboard on a missing `sharp/index.js`. The backup Worker's `npm ci`, which runs in `backup/`, had finished before. `npm ci` in the worktree restored them, and the same rows then passed, so the cause isn't known.

## Fix

Find what deletes files under the checkout's `node_modules` while the gate runs. Then have `scripts/packages-installed.mjs` notice a package missing its `package.json`, so the gate names the cause rather than failing on a module it can't find.

## Hits

- 2026-12-11: `npm test` and the storyboard failed in a new worktree on packages emptied mid-run, ~10 min

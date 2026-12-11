# The browser tests' list of dependencies is kept by hand

Size: S. Kind: small fix.

## Problem

`vitest.config.mts` lists every package the browser tests load (`optimizeDeps.include`), so Vite bundles them all before the run. When code that a component imports starts using a package that isn't on the list, Vite finds it part-way through the run and bundles again, and about a dozen test files, none of them near the change, fail with `Failed to fetch dynamically imported module`. The error names the test file or `vitest-browser-react`, never the package, and which files fail changes from run to run.

## Fix

A check in `tests/checks/` that reads the packages imported by anything a `*.browser.test.tsx` file reaches, as `scripts/storyboard-reach.mjs` follows imports, and fails on one missing from the list, naming it.

## Hits

- 2026-12-11: a new package in `lib/phone.ts` failed 12 unrelated browser test files in two full runs before the cause was found, ~15 min

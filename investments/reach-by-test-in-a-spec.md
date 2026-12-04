# A changed spec file reaches only the flows it changed

Size: S. Kind: tools.

## Problem

Each flow counts its own spec file as something it reaches (`flowReach` in `scripts/storyboard-reach.mjs`). So any edit to a spec, even adding one test, reaches every flow in it, and a review pictures them all. `public-pages.spec.ts` has a flow for every public page, so adding a flow there makes a review of about 113 flows, when the change reaches the new one and the pages it touches.

## Fix

When a spec file has changed, compare its top-level statements on the branch and on main, with the TypeScript parser the script already uses:

1. If a statement that isn't a test changed (an import, a helper, a constant, `section`), every flow in the file is reached, as now.
2. Otherwise a flow is reached only if its own `test(…)` or `test.describe(…)` statement changed. Added tests are new flows, which a review runs anyway.
3. A test whose title isn't fixed text, such as the loop over `PUBLIC_ROUTES`, can't be matched to its flows' names, so if it changed, the whole file is reached.

This needs main's version of the spec where reach is worked out, which now takes only the changed files' names (`scripts/storyboard.mjs`). Test each case, then check `npm run storyboard -- --plan` on a branch that only adds a flow to `public-pages.spec.ts`.

## Hits

- 2026-12-04: adding one phone flow for /donate to `public-pages.spec.ts` made a review of 119 flows, twice, ~10 min each

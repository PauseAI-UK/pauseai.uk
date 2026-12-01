# Stale generated types fail the storyboard's build without saying so

Size: S. Kind: small fix.

## Problem

`tsconfig.json` takes in the route types that builds generate (`.next/types`, `.next-serve/types` and their `dev/` folders). A served branch's build leaves its own in `.next-serve/` after it stops, for routes this checkout may not have, and the storyboard's build then fails its type check on them. The review prints only `[WebServer] Failed to type check.`, with no file or error, so it looks like the branch's code is wrong. The gate says when every error is in such a folder (`staleTypesHint` in `scripts/gate.mjs`), but the storyboard doesn't.

## Fix

Have the storyboard's server, when its build fails, print the type errors and, when they're all in generated folders, `staleTypesHint`'s advice. Or have `npm run serve -- --stop` remove `.next-serve/`'s types once it stops.

## Hits

- 2026-12-01: a review's build failed on `.next-serve/dev/types` left by an earlier served branch, with nothing said but "Failed to type check"; found by running `tsc` by hand, ~5 min

# A served branch's build is type-checked by every other build

Size: S. Kind: small fix.

## Problem

`tsconfig.json` includes `.next-serve/types/**/*.ts` and `.next-serve/dev/types/**/*.ts`, the route types `npm run serve` writes. Those types are whatever branch was served last. Once a later commit renames or moves a route, every build in the checkout, including the storyboard's and the gate's, fails its type check on routes that no longer exist, until someone deletes `.next-serve` by hand.

## Fix

Keep `.next-serve` out of the main `tsconfig.json`, and give the served build a tsconfig of its own that includes it, or have `npm run serve` clear the folder's types when it stops.

## Hits

- 2026-12-08: a storyboard run failed before any flow ran, on `.next-serve` types for PauseCon routes renamed since the last serve, ~10 min.
